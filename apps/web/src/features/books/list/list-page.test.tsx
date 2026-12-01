import type { BookListResponse, BookSummary } from '@bookvault/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider, type InitialEntry } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError, NETWORK_ERROR, messageForApiError } from '../../../lib/api-error';
import { deleteBook, listBooks } from '../books.api';
import { ListPage } from './list-page';

vi.mock('../books.api', () => ({ listBooks: vi.fn(), deleteBook: vi.fn() }));

const mockedListBooks = vi.mocked(listBooks);
const mockedDeleteBook = vi.mocked(deleteBook);

const book: BookSummary = {
  id: '507f1f77bcf86cd799439011',
  title: 'La mano izquierda de la oscuridad',
  authors: ['Ursula K. Le Guin'],
  isbn13: '9780061473595',
  validation: { status: 'verified' },
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-02T10:00:00.000Z',
};

function listResponse(overrides: Partial<BookListResponse> = {}): BookListResponse {
  return {
    data: [book],
    meta: { page: 1, limit: 20, total: 4, totalPages: 1 },
    ...overrides,
  };
}

function emptyResponse(): BookListResponse {
  return { data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } };
}

function renderList(entry: InitialEntry = '/') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  const router = createMemoryRouter(
    [
      { path: '/', element: <ListPage /> },
      { path: '/books/new', element: <p>Alta de libro</p> },
      { path: '/books/:id', element: <p>Ficha del libro</p> },
      { path: '/books/:id/edit', element: <p>Edición del libro</p> },
    ],
    { initialEntries: [entry] },
  );

  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );

  return router;
}

beforeEach(() => {
  mockedListBooks.mockReset();
  mockedDeleteBook.mockReset();
  mockedDeleteBook.mockResolvedValue(undefined);
});

describe('ListPage: consulta y estados', () => {
  it('pide la primera página con el tamaño y el orden por defecto', async () => {
    mockedListBooks.mockResolvedValue(listResponse());
    renderList();

    expect(await screen.findByText(book.title)).toBeInTheDocument();
    expect(mockedListBooks).toHaveBeenCalledWith(
      { page: 1, limit: 20, sort: 'created_desc' },
      expect.objectContaining({ signal: expect.anything() }),
    );
  });

  it('enlaza a la búsqueda en fuentes desde la cabecera', async () => {
    mockedListBooks.mockResolvedValue(listResponse());
    renderList();

    expect(await screen.findByRole('link', { name: 'Buscar en fuentes' })).toHaveAttribute(
      'href',
      '/discover',
    );
  });

  it('muestra esqueletos y anuncia la carga', () => {
    mockedListBooks.mockReturnValue(new Promise<BookListResponse>(() => {}));
    renderList();

    const heading = screen.getByRole('heading', { name: 'Tu biblioteca' });
    expect(heading.closest('section')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('Cargando biblioteca…')).toBeInTheDocument();
  });

  it('muestra el estado vacío con su acción', async () => {
    mockedListBooks.mockResolvedValue(emptyResponse());
    renderList();

    expect(await screen.findByRole('heading', { name: 'Tu biblioteca está vacía' })).toBeVisible();
    expect(screen.getByText('Añade el primer libro para empezar a comprobar ISBN.')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Añadir el primer libro' })).toHaveAttribute(
      'href',
      '/books/new',
    );
  });

  it('muestra el error y reintenta la misma consulta', async () => {
    const user = userEvent.setup();
    mockedListBooks
      .mockRejectedValueOnce(new ApiError(NETWORK_ERROR, 0))
      .mockResolvedValueOnce(listResponse());
    renderList();

    expect(await screen.findByText('No se pudo cargar la biblioteca.')).toBeVisible();
    expect(screen.getByText(messageForApiError(new ApiError(NETWORK_ERROR, 0)))).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText(book.title)).toBeVisible();
    expect(mockedListBooks).toHaveBeenCalledTimes(2);
  });

  it('muestra la fila completa, las acciones y el contador', async () => {
    mockedListBooks.mockResolvedValue(
      listResponse({ meta: { page: 1, limit: 20, total: 1, totalPages: 1 } }),
    );
    renderList();

    expect(await screen.findByRole('link', { name: book.title })).toHaveAttribute(
      'href',
      '/books/507f1f77bcf86cd799439011',
    );
    expect(screen.getByText('Ursula K. Le Guin')).toBeVisible();
    expect(screen.getByText('9780061473595')).toBeVisible();
    expect(within(screen.getByRole('list')).getByText('Verificado')).toBeVisible();
    expect(screen.getByText('1–1 de 1')).toBeVisible();
    expect(screen.getByRole('link', { name: `Editar ${book.title}` })).toHaveAttribute(
      'href',
      '/books/507f1f77bcf86cd799439011/edit',
    );
    expect(screen.getByRole('button', { name: `Eliminar ${book.title}` })).toBeVisible();
  });

  it('abre la ficha al pulsar la fila', async () => {
    const user = userEvent.setup();
    mockedListBooks.mockResolvedValue(listResponse());
    renderList();

    await user.click(await screen.findByText('Ursula K. Le Guin'));

    expect(await screen.findByText('Ficha del libro')).toBeVisible();
  });

  it('las acciones de la fila no abren la ficha', async () => {
    const user = userEvent.setup();
    mockedListBooks.mockResolvedValue(listResponse());
    renderList();

    await user.click(await screen.findByRole('link', { name: `Editar ${book.title}` }));

    expect(await screen.findByText('Edición del libro')).toBeVisible();
  });

  it('pagina con anterior y siguiente según los metadatos', async () => {
    const user = userEvent.setup();
    mockedListBooks
      .mockResolvedValueOnce(
        listResponse({ meta: { page: 1, limit: 20, total: 45, totalPages: 3 } }),
      )
      .mockResolvedValueOnce(
        listResponse({ meta: { page: 2, limit: 20, total: 45, totalPages: 3 } }),
      );
    renderList();

    expect(await screen.findByText('1–20 de 45')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Siguiente' }));

    await waitFor(() =>
      expect(mockedListBooks).toHaveBeenLastCalledWith(
        { page: 2, limit: 20, sort: 'created_desc' },
        expect.anything(),
      ),
    );
    expect(await screen.findByText('21–40 de 45')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeEnabled();
  });

  it('deshabilita siguiente en la última página', async () => {
    mockedListBooks.mockResolvedValue(
      listResponse({ meta: { page: 3, limit: 20, total: 45, totalPages: 3 } }),
    );
    renderList('/?page=3');

    expect(await screen.findByText('41–45 de 45')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled();
  });
});

describe('ListPage: URL y filtros', () => {
  it('lee búsqueda, estado, orden y página de la URL', async () => {
    mockedListBooks.mockResolvedValue(
      listResponse({ meta: { page: 2, limit: 20, total: 45, totalPages: 3 } }),
    );
    renderList('/?q=dune&status=verified&sort=title_asc&page=2');

    expect(await screen.findByText(book.title)).toBeVisible();
    expect(mockedListBooks).toHaveBeenCalledWith(
      { page: 2, limit: 20, sort: 'title_asc', q: 'dune', status: 'verified' },
      expect.anything(),
    );
    expect(screen.getByRole('searchbox', { name: 'Buscar' })).toHaveValue('dune');
    expect(screen.getByLabelText('Estado')).toHaveValue('verified');
    expect(screen.getByLabelText('Orden')).toHaveValue('title_asc');
  });

  it('normaliza los parámetros inválidos con replace', async () => {
    mockedListBooks.mockResolvedValue(listResponse());
    const router = renderList('/?page=abc&status=otro&sort=inventado&limit=5&q=');

    expect(await screen.findByText(book.title)).toBeVisible();
    expect(mockedListBooks).toHaveBeenCalledWith(
      { page: 1, limit: 20, sort: 'created_desc' },
      expect.anything(),
    );
    await waitFor(() => expect(router.state.location.search).toBe(''));
  });

  it('envía la búsqueda con Enter y no en cada pulsación', async () => {
    const user = userEvent.setup();
    mockedListBooks.mockResolvedValue(emptyResponse());
    const router = renderList();

    await screen.findByRole('heading', { name: 'Tu biblioteca está vacía' });
    const input = screen.getByRole('searchbox', { name: 'Buscar' });

    await user.type(input, 'dune');
    expect(mockedListBooks).toHaveBeenCalledTimes(1);

    await user.keyboard('{Enter}');

    await waitFor(() =>
      expect(mockedListBooks).toHaveBeenLastCalledWith(
        { page: 1, limit: 20, sort: 'created_desc', q: 'dune' },
        expect.anything(),
      ),
    );
    expect(router.state.location.search).toBe('?q=dune');
  });

  it('vuelve a la primera página al cambiar el estado', async () => {
    const user = userEvent.setup();
    mockedListBooks.mockResolvedValue(
      listResponse({ meta: { page: 2, limit: 20, total: 45, totalPages: 3 } }),
    );
    renderList('/?page=2&status=verified');

    await screen.findByText('21–40 de 45');
    await user.selectOptions(screen.getByLabelText('Estado'), 'mismatch');

    await waitFor(() =>
      expect(mockedListBooks).toHaveBeenLastCalledWith(
        { page: 1, limit: 20, sort: 'created_desc', status: 'mismatch' },
        expect.anything(),
      ),
    );
  });

  it('vuelve a la primera página al cambiar el orden', async () => {
    const user = userEvent.setup();
    mockedListBooks.mockResolvedValue(
      listResponse({ meta: { page: 3, limit: 20, total: 45, totalPages: 3 } }),
    );
    const router = renderList('/?page=3');

    await screen.findByText('41–45 de 45');
    await user.selectOptions(screen.getByLabelText('Orden'), 'title_asc');

    await waitFor(() =>
      expect(mockedListBooks).toHaveBeenLastCalledWith(
        { page: 1, limit: 20, sort: 'title_asc' },
        expect.anything(),
      ),
    );
    expect(router.state.location.search).toBe('?sort=title_asc');
  });

  it('distingue «sin resultados» del catálogo vacío y permite limpiar', async () => {
    const user = userEvent.setup();
    mockedListBooks.mockResolvedValue(emptyResponse());
    const router = renderList('/?q=zzz&status=no_isbn');

    expect(
      await screen.findByRole('heading', { name: 'No hay libros que coincidan' }),
    ).toBeVisible();
    expect(screen.queryByText('Tu biblioteca está vacía')).not.toBeInTheDocument();
    expect(screen.getByText('Prueba con otra búsqueda o quita los filtros.')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Limpiar búsqueda' }));

    await waitFor(() =>
      expect(mockedListBooks).toHaveBeenLastCalledWith(
        { page: 1, limit: 20, sort: 'created_desc' },
        expect.anything(),
      ),
    );
    expect(router.state.location.search).toBe('');
    expect(await screen.findByRole('heading', { name: 'Tu biblioteca está vacía' })).toBeVisible();
  });

  it('corrige una página fuera de rango a la última disponible', async () => {
    mockedListBooks
      .mockResolvedValueOnce(
        listResponse({ data: [], meta: { page: 5, limit: 20, total: 45, totalPages: 3 } }),
      )
      .mockResolvedValueOnce(
        listResponse({ meta: { page: 3, limit: 20, total: 45, totalPages: 3 } }),
      );
    const router = renderList('/?page=5');

    await waitFor(() =>
      expect(mockedListBooks).toHaveBeenCalledWith(
        { page: 3, limit: 20, sort: 'created_desc' },
        expect.anything(),
      ),
    );
    await waitFor(() => expect(router.state.location.search).toBe('?page=3'));
  });
});

describe('ListPage: borrado', () => {
  it('pide confirmación y permite cancelar sin borrar', async () => {
    const user = userEvent.setup();
    mockedListBooks.mockResolvedValue(
      listResponse({ meta: { page: 1, limit: 20, total: 1, totalPages: 1 } }),
    );
    renderList();

    await user.click(await screen.findByRole('button', { name: `Eliminar ${book.title}` }));
    expect(
      screen.getByRole('group', { name: `Confirmar eliminación de ${book.title}` }),
    ).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(mockedDeleteBook).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: `Eliminar ${book.title}` })).toBeVisible();
  });

  it('lleva el foco a la confirmación y lo devuelve al cancelar', async () => {
    const user = userEvent.setup();
    mockedListBooks.mockResolvedValue(
      listResponse({ meta: { page: 1, limit: 20, total: 1, totalPages: 1 } }),
    );
    renderList();

    await user.click(await screen.findByRole('button', { name: `Eliminar ${book.title}` }));

    expect(screen.getByRole('button', { name: 'Confirmar eliminación' })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: `Eliminar ${book.title}` })).toHaveFocus(),
    );
  });

  it('coloca el foco en el título al confirmar el borrado', async () => {
    const user = userEvent.setup();
    mockedListBooks
      .mockResolvedValueOnce(
        listResponse({ meta: { page: 1, limit: 20, total: 1, totalPages: 1 } }),
      )
      .mockResolvedValue(emptyResponse());
    renderList();

    await user.click(await screen.findByRole('button', { name: `Eliminar ${book.title}` }));
    await user.click(screen.getByRole('button', { name: 'Confirmar eliminación' }));

    const heading = screen.getByRole('heading', { name: 'Tu biblioteca' });
    await waitFor(() => expect(heading).toHaveFocus());
  });

  it('borra, invalida el listado y anuncia el resultado', async () => {
    const user = userEvent.setup();
    mockedListBooks
      .mockResolvedValueOnce(
        listResponse({ meta: { page: 1, limit: 20, total: 1, totalPages: 1 } }),
      )
      .mockResolvedValue(emptyResponse());
    renderList();

    await user.click(await screen.findByRole('button', { name: `Eliminar ${book.title}` }));
    await user.click(screen.getByRole('button', { name: 'Confirmar eliminación' }));

    await waitFor(() => expect(mockedDeleteBook).toHaveBeenCalledWith(book.id));
    expect(await screen.findByText(`Libro eliminado: ${book.title}`)).toBeVisible();
    await waitFor(() => expect(mockedListBooks).toHaveBeenCalledTimes(2));
  });

  it('retrocede de página al borrar el último libro de una página', async () => {
    const user = userEvent.setup();
    mockedListBooks
      .mockResolvedValueOnce(
        listResponse({
          data: [book],
          meta: { page: 2, limit: 20, total: 21, totalPages: 2 },
        }),
      )
      .mockResolvedValue(
        listResponse({
          data: [{ ...book, id: '507f1f77bcf86cd799439012' }],
          meta: { page: 1, limit: 20, total: 20, totalPages: 1 },
        }),
      );
    const router = renderList('/?page=2');

    await user.click(await screen.findByRole('button', { name: `Eliminar ${book.title}` }));
    await user.click(screen.getByRole('button', { name: 'Confirmar eliminación' }));

    await waitFor(() =>
      expect(mockedListBooks).toHaveBeenCalledWith(
        { page: 1, limit: 20, sort: 'created_desc' },
        expect.anything(),
      ),
    );
    expect(router.state.location.search).toBe('');
  });

  it('anuncia un borrado llegado desde la ficha y limpia el estado', async () => {
    mockedListBooks.mockResolvedValue(emptyResponse());
    const router = renderList({ pathname: '/', state: { flash: 'Libro eliminado: Dune' } });

    expect(await screen.findByText('Libro eliminado: Dune')).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.state).toBeNull());
  });
});
