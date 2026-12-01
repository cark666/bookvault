import type { Book, DiscoveryResult, DiscoverySearchResponse } from '@bookvault/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider, type InitialEntry } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../../lib/api-error';
import { useCreateBook } from '../books/use-books';
import { searchDiscovery } from './discovery.api';
import { DiscoveryPage } from './discovery-page';

vi.mock('./discovery.api', () => ({ searchDiscovery: vi.fn() }));
vi.mock('../books/use-books', () => ({ useCreateBook: vi.fn() }));

const mockedSearch = vi.mocked(searchDiscovery);
const mockedUseCreateBook = vi.mocked(useCreateBook);
const mutateAsync = vi.fn();

const result: DiscoveryResult = {
  providers: ['open_library', 'google_books'],
  title: 'El nombre de la rosa',
  authors: ['Umberto Eco'],
  isbn13: '9788426418197',
  publishedYear: 2010,
  publisher: 'LUMEN',
  alreadyInLibrary: false,
};

const createdBook: Book = {
  id: '507f1f77bcf86cd799439011',
  title: result.title,
  authors: result.authors,
  isbn13: result.isbn13,
  publishedYear: 2010,
  publisher: 'LUMEN',
  validation: {
    status: 'verified',
    checkedAt: '2026-12-01T10:00:00.000Z',
    registryTitle: result.title,
    registryAuthors: result.authors,
    differences: [],
  },
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};

function response(overrides: Partial<DiscoverySearchResponse> = {}): DiscoverySearchResponse {
  return {
    data: [result],
    meta: {
      page: 1,
      limit: 10,
      total: 1,
      totalPages: 1,
      truncated: false,
      degraded: false,
    },
    ...overrides,
  };
}

function renderPage(entry: InitialEntry = '/discover') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  const router = createMemoryRouter(
    [
      { path: '/discover', element: <DiscoveryPage /> },
      { path: '/', element: <p>Biblioteca</p> },
      { path: '/books/new', element: <p>Alta de libro</p> },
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
  mockedSearch.mockReset();
  mutateAsync.mockReset();
  mockedUseCreateBook.mockReturnValue({
    mutateAsync,
  } as unknown as ReturnType<typeof useCreateBook>);
});

describe('DiscoveryPage: estados', () => {
  it('muestra el estado inicial y no consulta hasta que hay búsqueda', () => {
    renderPage();

    expect(screen.getByRole('heading', { name: 'Buscar libros' })).toBeVisible();
    expect(screen.getByText('Busca por título, autoría o ISBN para empezar.')).toBeVisible();
    expect(mockedSearch).not.toHaveBeenCalled();
    expect(document.title).toBe('Buscar libros · BookVault');
  });

  it('exige texto antes de enviar y no llama a la API', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Buscar' }));

    expect(screen.getByText('Escribe un título, una autoría o un ISBN.')).toBeVisible();
    expect(mockedSearch).not.toHaveBeenCalled();
  });

  it('muestra esqueletos mientras carga', () => {
    mockedSearch.mockReturnValue(new Promise<DiscoverySearchResponse>(() => {}));
    renderPage('/discover?q=eco');

    expect(screen.getByText('Buscando libros…')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Buscar libros' }).closest('section')).toHaveAttribute(
      'aria-busy',
      'true',
    );
  });

  it('muestra el vacío de resultados', async () => {
    mockedSearch.mockResolvedValue({
      data: [],
      meta: { page: 1, limit: 10, total: 0, totalPages: 0, truncated: false, degraded: false },
    });
    renderPage('/discover?q=nada');

    expect(await screen.findByRole('heading', { name: 'No hay resultados' })).toBeVisible();
    expect(screen.getByText('Prueba con otro título, otra autoría u otro ISBN.')).toBeVisible();
  });

  it('muestra el error de fuentes y reintenta la búsqueda', async () => {
    const user = userEvent.setup();
    mockedSearch
      .mockRejectedValueOnce(new ApiError('providers_unavailable', 503))
      .mockResolvedValueOnce(response());
    renderPage('/discover?q=eco');

    expect(await screen.findByText('No se pudo completar la búsqueda.')).toBeVisible();
    expect(
      screen.getByText(/No se pudo completar la búsqueda porque las fuentes/),
    ).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText(result.title)).toBeVisible();
    expect(mockedSearch).toHaveBeenCalledTimes(2);
  });
});

describe('DiscoveryPage: búsqueda y resultados', () => {
  it('envía una sola búsqueda explícita y pinta la fila completa', async () => {
    const user = userEvent.setup();
    mockedSearch.mockResolvedValue(response());
    renderPage();

    await user.type(screen.getByLabelText('Título'), 'umberto eco');
    await user.click(screen.getByRole('button', { name: 'Buscar' }));

    expect(await screen.findByText(result.title)).toBeVisible();
    expect(mockedSearch).toHaveBeenCalledWith(
      { q: 'umberto eco', by: 'title', page: 1, limit: 10 },
      expect.objectContaining({ signal: expect.anything() }),
    );
    expect(screen.getAllByText('1–1 de 1').length).toBeGreaterThan(0);
    expect(screen.getByText('Open Library · Google Books')).toBeVisible();
    expect(screen.getByText('2010 · LUMEN')).toBeVisible();
    expect(screen.getByText('9788426418197')).toBeVisible();
  });

  it('usa el modo y la página de la URL', async () => {
    mockedSearch.mockResolvedValue(response());
    renderPage('/discover?q=eco&by=author&page=2');

    expect(await screen.findByText(result.title)).toBeVisible();
    expect(mockedSearch).toHaveBeenCalledWith(
      { q: 'eco', by: 'author', page: 2, limit: 10 },
      expect.objectContaining({ signal: expect.anything() }),
    );
  });

  it('cambia de modo y vuelve a la primera página', async () => {
    const user = userEvent.setup();
    mockedSearch.mockResolvedValue(response());
    renderPage('/discover?q=eco');

    await screen.findByText(result.title);
    await user.selectOptions(screen.getByLabelText('Buscar por'), 'author');

    await waitFor(() => {
      expect(mockedSearch).toHaveBeenLastCalledWith(
        { q: 'eco', by: 'author', page: 1, limit: 10 },
        expect.objectContaining({ signal: expect.anything() }),
      );
    });
  });

  it('muestra el badge de duplicado', async () => {
    mockedSearch.mockResolvedValue(
      response({ data: [{ ...result, alreadyInLibrary: true }] }),
    );
    renderPage('/discover?q=eco');

    expect(await screen.findByText('Ya en tu biblioteca')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Añadir' })).not.toBeInTheDocument();
  });

  it('añade un resultado con ISBN y muestra el estado devuelto', async () => {
    const user = userEvent.setup();
    mockedSearch.mockResolvedValue(response());
    mutateAsync.mockResolvedValue(createdBook);
    renderPage('/discover?q=eco');

    await screen.findByText(result.title);
    await user.click(screen.getByRole('button', { name: 'Añadir' }));

    expect(mutateAsync).toHaveBeenCalledWith({
      title: result.title,
      authors: result.authors,
      isbn: result.isbn13,
      publishedYear: 2010,
      publisher: 'LUMEN',
    });
    expect(await screen.findByText('Añadido y verificado.')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ver ficha' })).toHaveAttribute(
      'href',
      `/books/${createdBook.id}`,
    );
  });

  it('marca el resultado como duplicado si la API responde 409', async () => {
    const user = userEvent.setup();
    mockedSearch.mockResolvedValue(response());
    mutateAsync.mockRejectedValue(new ApiError('isbn_exists', 409));
    renderPage('/discover?q=eco');

    await screen.findByText(result.title);
    await user.click(screen.getByRole('button', { name: 'Añadir' }));

    expect(await screen.findByText('Ya en tu biblioteca')).toBeVisible();
  });

  it('conserva el resultado y reintenta si las fuentes no responden', async () => {
    const user = userEvent.setup();
    mockedSearch.mockResolvedValue(response());
    mutateAsync
      .mockRejectedValueOnce(new ApiError('providers_unavailable', 503))
      .mockResolvedValueOnce(createdBook);
    renderPage('/discover?q=eco');

    await screen.findByText(result.title);
    await user.click(screen.getByRole('button', { name: 'Añadir' }));

    expect(
      await screen.findByText(/No se pudo añadir porque las fuentes no responden/),
    ).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText('Añadido y verificado.')).toBeVisible();
    expect(mutateAsync).toHaveBeenCalledTimes(2);
  });

  it('pide motivo antes de añadir un resultado sin ISBN', async () => {
    const user = userEvent.setup();
    const withoutIsbn = { ...result, title: 'Libro sin ISBN', isbn13: undefined };
    const noIsbnBook: Book = {
      id: createdBook.id,
      title: withoutIsbn.title,
      authors: createdBook.authors,
      publishedYear: createdBook.publishedYear,
      publisher: createdBook.publisher,
      validation: { status: 'no_isbn', checkedAt: createdBook.createdAt },
      createdAt: createdBook.createdAt,
      updatedAt: createdBook.updatedAt,
    };
    mockedSearch.mockResolvedValue(response({ data: [withoutIsbn] }));
    mutateAsync.mockResolvedValue(noIsbnBook);
    renderPage('/discover?q=eco');

    await screen.findByText(withoutIsbn.title);
    await user.click(screen.getByRole('button', { name: 'Añadir sin ISBN' }));

    const confirm = screen.getByRole('button', { name: 'Añadir sin ISBN' });

    expect(confirm).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: 'Antiguo' }));
    await user.click(confirm);

    expect(mutateAsync).toHaveBeenCalledWith({
      title: withoutIsbn.title,
      authors: withoutIsbn.authors,
      publishedYear: 2010,
      publisher: 'LUMEN',
      noIsbnReason: 'old',
    });
    expect(await screen.findByText('Añadido sin ISBN.')).toBeVisible();
  });

  it('deshabilita el resto de altas mientras una está en curso', async () => {
    const user = userEvent.setup();
    const second = { ...result, title: 'Otro libro', isbn13: '9780306406119' };
    let resolve: ((book: Book) => void) | undefined;
    const pending = new Promise<Book>((resolveBook) => {
      resolve = resolveBook;
    });
    mockedSearch.mockResolvedValue(
      response({
        data: [result, second],
        meta: { page: 1, limit: 10, total: 2, totalPages: 1, truncated: false, degraded: false },
      }),
    );
    mutateAsync.mockReturnValue(pending);
    renderPage('/discover?q=eco');

    await screen.findByText(result.title);
    const buttons = screen.getAllByRole('button', { name: 'Añadir' });
    const firstButton = buttons[0];
    const secondButton = buttons[1];

    if (!firstButton || !secondButton) {
      throw new Error('Se esperaban dos acciones de alta');
    }

    await user.click(firstButton);

    expect(await screen.findByRole('button', { name: 'Añadiendo…' })).toBeDisabled();
    expect(secondButton).toBeDisabled();

    resolve?.(createdBook);
    expect(await screen.findByText('Añadido y verificado.')).toBeVisible();
  });

  it('avisa de truncado y de fuente degradada', async () => {
    mockedSearch.mockResolvedValue(
      response({
        meta: {
          page: 1,
          limit: 10,
          total: 25,
          totalPages: 3,
          truncated: true,
          degraded: true,
        },
      }),
    );
    renderPage('/discover?q=eco');

    expect(
      await screen.findByText('Hay más resultados en las fuentes; afina la búsqueda.'),
    ).toBeVisible();
    expect(
      screen.getByText('Una fuente no respondió; los resultados pueden estar incompletos.'),
    ).toBeVisible();
  });

  it('pagina con la URL y pide la siguiente página', async () => {
    const user = userEvent.setup();
    const first = response({
      meta: { page: 1, limit: 10, total: 25, totalPages: 3, truncated: false, degraded: false },
    });
    const second = response({
      data: [{ ...result, title: 'Segunda página', isbn13: '9780306406157' }],
      meta: { page: 2, limit: 10, total: 25, totalPages: 3, truncated: false, degraded: false },
    });
    mockedSearch.mockResolvedValueOnce(first).mockResolvedValueOnce(second);
    renderPage('/discover?q=eco');

    await screen.findByText(result.title);
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));

    expect(await screen.findByText('Segunda página')).toBeVisible();
    expect(mockedSearch).toHaveBeenLastCalledWith(
      { q: 'eco', by: 'title', page: 2, limit: 10 },
      expect.objectContaining({ signal: expect.anything() }),
    );
  });

  it('normaliza los parámetros inválidos de la URL', async () => {
    mockedSearch.mockResolvedValue(response());
    const router = renderPage('/discover?q=eco&by=publisher&page=0');

    await waitFor(() => expect(router.state.location.search).toBe('?q=eco'));
  });
});
