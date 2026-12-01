import type { Book } from '@bookvault/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError, NETWORK_ERROR } from '../../../lib/api-error';
import { getBook } from '../books.api';
import { FormPage } from './form-page';

vi.mock('../books.api', () => ({
  listBooks: vi.fn(),
  getBook: vi.fn(),
  deleteBook: vi.fn(),
}));

const mockedGetBook = vi.mocked(getBook);

const bookId = '507f1f77bcf86cd799439011';

const book: Book = {
  id: bookId,
  title: 'Dune',
  authors: ['Frank Herbert'],
  synopsis: 'Una sinopsis',
  isbn13: '9780441172719',
  publishedYear: 1965,
  publisher: 'Chilton',
  validation: {
    status: 'verified',
    checkedAt: '2026-12-01T10:00:00.000Z',
    registryTitle: 'Dune',
    registryAuthors: ['Frank Herbert'],
    differences: [],
  },
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-02T10:00:00.000Z',
};

function renderPage(path: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  const router = createMemoryRouter(
    [
      { path: '/', element: <p>Listado de libros</p> },
      { path: '/books/new', element: <FormPage mode="create" /> },
      { path: '/books/:id/edit', element: <FormPage mode="edit" /> },
      { path: '/books/:id', element: <p>Ficha del libro</p> },
    ],
    { initialEntries: [path] },
  );

  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  mockedGetBook.mockReset();
});

describe('FormPage: alta', () => {
  it('parte vacío y no pide ningún libro', async () => {
    renderPage('/books/new');

    expect(await screen.findByRole('heading', { name: 'Añadir libro' })).toBeVisible();
    expect(screen.getByLabelText('Título')).toHaveValue('');
    expect(screen.getByText('Sin autoría.')).toBeVisible();
    expect(mockedGetBook).not.toHaveBeenCalled();
    await waitFor(() => expect(document.title).toBe('Añadir libro · BookVault'));
  });
});

describe('FormPage: edición', () => {
  it('precarga los datos del libro', async () => {
    mockedGetBook.mockResolvedValue(book);
    renderPage(`/books/${bookId}/edit`);

    expect(await screen.findByRole('heading', { name: 'Editar libro' })).toBeVisible();
    expect(screen.getByLabelText('Título')).toHaveValue('Dune');
    expect(screen.getByLabelText('ISBN')).toHaveValue('9780441172719');
    expect(screen.getByLabelText('Editorial')).toHaveValue('Chilton');
    await waitFor(() => expect(document.title).toBe('Editar libro · BookVault'));
  });

  it('no pide nada y muestra no encontrado con un id inválido', () => {
    renderPage('/books/no-es-un-id/edit');

    expect(screen.getByRole('heading', { name: 'Este libro no existe' })).toBeVisible();
    expect(mockedGetBook).not.toHaveBeenCalled();
  });

  it('trata el 404 como libro inexistente', async () => {
    mockedGetBook.mockRejectedValue(new ApiError('book_not_found', 404));
    renderPage(`/books/${bookId}/edit`);

    expect(await screen.findByRole('heading', { name: 'Este libro no existe' })).toBeVisible();
  });

  it('muestra esqueletos mientras carga el libro', () => {
    mockedGetBook.mockReturnValue(new Promise<Book>(() => {}));
    renderPage(`/books/${bookId}/edit`);

    expect(screen.getByText('Cargando libro…')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
  });

  it('muestra el error y reintenta', async () => {
    const user = userEvent.setup();
    mockedGetBook.mockRejectedValueOnce(new ApiError(NETWORK_ERROR, 0)).mockResolvedValueOnce(book);
    renderPage(`/books/${bookId}/edit`);

    expect(await screen.findByText('No se pudo cargar el libro.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByRole('heading', { name: 'Editar libro' })).toBeVisible();
    expect(mockedGetBook).toHaveBeenCalledTimes(2);
  });
});
