import type { Book } from '@bookvault/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError, NETWORK_ERROR, messageForApiError } from '../../../lib/api-error';
import { formatCheckedAt, formatDate } from '../../../lib/format';
import { deleteBook, getBook } from '../books.api';
import { DetailPage } from './detail-page';

vi.mock('../books.api', () => ({
  listBooks: vi.fn(),
  getBook: vi.fn(),
  deleteBook: vi.fn(),
}));

const mockedGetBook = vi.mocked(getBook);
const mockedDeleteBook = vi.mocked(deleteBook);

const bookId = '507f1f77bcf86cd799439011';

const baseBook: Book = {
  id: bookId,
  title: 'La mano izquierda de la oscuridad',
  authors: ['Ursula K. Le Guin'],
  synopsis: 'Un primer párrafo con la premisa.\n\nUn segundo párrafo con el desarrollo.',
  isbn13: '9780061473595',
  publishedYear: 1969,
  publisher: 'Harper & Row',
  coverUrl: 'https://covers.example/mano.jpg',
  validation: {
    status: 'verified',
    checkedAt: '2026-12-01T10:30:00.000Z',
    registryTitle: 'La mano izquierda de la oscuridad',
    registryAuthors: ['Ursula K. Le Guin'],
    differences: [],
  },
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-02T10:00:00.000Z',
};

function withValidation(validation: Book['validation'], extra: Partial<Book> = {}): Book {
  return { ...baseBook, validation, ...extra };
}

function renderDetail(path = `/books/${bookId}`) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  const router = createMemoryRouter(
    [
      { path: '/', element: <p>Listado de libros</p> },
      { path: '/books/:id', element: <DetailPage /> },
      { path: '/books/:id/edit', element: <p>Edición del libro</p> },
    ],
    { initialEntries: [path] },
  );

  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );

  return router;
}

beforeEach(() => {
  mockedGetBook.mockReset();
  mockedDeleteBook.mockReset();
  mockedDeleteBook.mockResolvedValue(undefined);
});

describe('DetailPage: contenido', () => {
  it('muestra portada, datos, sinopsis, fechas y acciones', async () => {
    mockedGetBook.mockResolvedValue(baseBook);
    renderDetail();

    expect(
      await screen.findByRole('heading', { level: 1, name: baseBook.title }),
    ).toBeInTheDocument();
    expect(screen.getByRole('img', { name: `Portada de ${baseBook.title}` })).toBeVisible();
    expect(screen.getByText('Ursula K. Le Guin')).toBeVisible();
    expect(screen.getByText('ISBN 9780061473595')).toBeVisible();
    expect(screen.getByText('1969')).toBeVisible();
    expect(screen.getByText('Harper & Row')).toBeVisible();
    expect(screen.getByText('Un primer párrafo con la premisa.')).toBeVisible();
    expect(screen.getByText('Un segundo párrafo con el desarrollo.')).toBeVisible();
    expect(screen.getByText(formatDate(baseBook.createdAt))).toBeVisible();
    expect(screen.getByText(formatDate(baseBook.updatedAt))).toBeVisible();
    expect(screen.getByRole('link', { name: 'Editar' })).toHaveAttribute(
      'href',
      `/books/${bookId}/edit`,
    );
    expect(screen.getByRole('button', { name: 'Eliminar' })).toBeVisible();
    await waitFor(() => expect(document.title).toBe(`${baseBook.title} · BookVault`));
  });

  it('usa el sustituto de portada cuando no hay imagen', async () => {
    mockedGetBook.mockResolvedValue({ ...baseBook, coverUrl: undefined });
    renderDetail();

    await screen.findByRole('heading', { level: 1, name: baseBook.title });
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByText('L')).toBeInTheDocument();
  });
});

describe('DetailPage: validación', () => {
  it('presenta verified con badge, fecha y diferencias', async () => {
    mockedGetBook.mockResolvedValue(
      withValidation({
        status: 'verified',
        checkedAt: '2026-12-01T10:30:00.000Z',
        registryTitle: 'La mano izquierda de la oscuridad',
        registryAuthors: ['Ursula K. Le Guin'],
        differences: [
          {
            field: 'title',
            submitted: 'La mano izquierda',
            registry: 'La mano izquierda de la oscuridad',
          },
        ],
      }),
    );
    renderDetail();

    expect(await screen.findByText('Verificado')).toBeVisible();
    expect(
      screen.getByText(`Comprobado el ${formatCheckedAt('2026-12-01T10:30:00.000Z')}`),
    ).toBeVisible();
    expect(screen.getByText('El registro coincide con los datos guardados.')).toBeVisible();
    expect(screen.getByText('Enviado')).toBeVisible();
    expect(screen.getByText('Registro')).toBeVisible();
    expect(screen.getByText('La mano izquierda')).toBeVisible();
    expect(screen.getAllByText('La mano izquierda de la oscuridad').length).toBeGreaterThan(0);
  });

  it('presenta mismatch con sus diferencias', async () => {
    const validation: Book['validation'] = {
      status: 'mismatch',
      checkedAt: '2026-12-01T10:30:00.000Z',
      registryTitle: 'La mano izquierda de la oscuridad',
      registryAuthors: ['Ursula K. Le Guin'],
      differences: [
        { field: 'year', submitted: '1968', registry: '1969' },
        { field: 'publisher', submitted: 'Otro', registry: 'Harper & Row' },
      ],
    };
    mockedGetBook.mockResolvedValue(withValidation(validation));
    renderDetail();

    expect(await screen.findByText('Discrepancia')).toBeVisible();
    expect(
      screen.getByText('Hay diferencias entre el registro y los datos guardados.'),
    ).toBeVisible();
    expect(screen.getByText('Año')).toBeVisible();
    expect(screen.getByText('Editorial')).toBeVisible();
    expect(screen.getByText('1968')).toBeVisible();
    expect(screen.getAllByText('1969').length).toBeGreaterThan(0);
  });

  it('presenta not_found con fecha y sin diferencias', async () => {
    mockedGetBook.mockResolvedValue(
      withValidation({ status: 'not_found', checkedAt: '2026-12-01T10:30:00.000Z' }),
    );
    renderDetail();

    expect(await screen.findByText('No encontrado')).toBeVisible();
    expect(
      screen.getByText(
        'No se encontró en las fuentes consultadas. Los datos guardados se conservan.',
      ),
    ).toBeVisible();
    expect(
      screen.getByText(`Comprobado el ${formatCheckedAt('2026-12-01T10:30:00.000Z')}`),
    ).toBeVisible();
    expect(screen.queryByText('Enviado')).not.toBeInTheDocument();
  });

  it('presenta no_isbn con el motivo declarado', async () => {
    mockedGetBook.mockResolvedValue({
      ...baseBook,
      isbn13: undefined,
      validation: { status: 'no_isbn', checkedAt: '2026-12-01T10:30:00.000Z' },
      noIsbnReason: 'self_published',
      isSelfPublished: true,
    });
    renderDetail();

    await screen.findByRole('heading', { level: 1, name: baseBook.title });
    expect(screen.getByText('Sin ISBN')).toBeVisible();
    expect(screen.getByText(/Sin ISBN: Autoeditado\./)).toBeVisible();
    expect(screen.getByText(/Los datos se guardaron tal cual\./)).toBeVisible();
  });
});

describe('DetailPage: estados', () => {
  it('no pide nada y muestra no encontrado con un id inválido', () => {
    renderDetail('/books/no-es-un-id');

    expect(screen.getByRole('heading', { name: 'Este libro no existe' })).toBeVisible();
    expect(screen.getByText('Puede que se haya eliminado.')).toBeVisible();
    expect(mockedGetBook).not.toHaveBeenCalled();
  });

  it('trata el 404 como libro inexistente', async () => {
    mockedGetBook.mockRejectedValue(new ApiError('book_not_found', 404));
    renderDetail();

    expect(await screen.findByRole('heading', { name: 'Este libro no existe' })).toBeVisible();
    expect(mockedGetBook).toHaveBeenCalledTimes(1);
  });

  it('muestra el error y reintenta la carga', async () => {
    const user = userEvent.setup();
    mockedGetBook
      .mockRejectedValueOnce(new ApiError(NETWORK_ERROR, 0))
      .mockResolvedValueOnce(baseBook);
    renderDetail();

    expect(await screen.findByText('No se pudo cargar el libro.')).toBeVisible();
    expect(screen.getByText(messageForApiError(new ApiError(NETWORK_ERROR, 0)))).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByRole('heading', { level: 1, name: baseBook.title })).toBeVisible();
    expect(mockedGetBook).toHaveBeenCalledTimes(2);
  });

  it('muestra esqueletos mientras carga', () => {
    mockedGetBook.mockReturnValue(new Promise<Book>(() => {}));
    renderDetail();

    expect(screen.getByText('Cargando libro…')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
  });
});

describe('DetailPage: borrado', () => {
  it('confirma, borra y vuelve al listado con aviso', async () => {
    const user = userEvent.setup();
    mockedGetBook.mockResolvedValue(baseBook);
    const router = renderDetail();

    await user.click(await screen.findByRole('button', { name: 'Eliminar' }));
    expect(screen.getByRole('group', { name: `¿Eliminar «${baseBook.title}»?` })).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Confirmar eliminación' }));

    await waitFor(() => expect(mockedDeleteBook).toHaveBeenCalledWith(bookId));
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(router.state.location.state).toEqual({
      flash: `Libro eliminado: ${baseBook.title}`,
    });
  });

  it('permite cancelar sin borrar', async () => {
    const user = userEvent.setup();
    mockedGetBook.mockResolvedValue(baseBook);
    renderDetail();

    await user.click(await screen.findByRole('button', { name: 'Eliminar' }));
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(mockedDeleteBook).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Eliminar' })).toBeVisible();
  });

  it('lleva el foco a la confirmación y lo devuelve al cancelar', async () => {
    const user = userEvent.setup();
    mockedGetBook.mockResolvedValue(baseBook);
    renderDetail();

    await user.click(await screen.findByRole('button', { name: 'Eliminar' }));

    expect(screen.getByRole('button', { name: 'Confirmar eliminación' })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => expect(screen.getByRole('button', { name: 'Eliminar' })).toHaveFocus());
  });
});
