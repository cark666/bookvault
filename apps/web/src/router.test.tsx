import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from './app';
import { getBook, listBooks } from './features/books/books.api';
import { ApiError } from './lib/api-error';
import { routes } from './router';
import type { Book } from '@bookvault/shared';

vi.mock('./features/books/books.api', () => ({
  listBooks: vi.fn(),
  deleteBook: vi.fn(),
  getBook: vi.fn(),
}));

const bookDetail: Book = {
  id: '507f1f77bcf86cd799439011',
  title: 'Dune',
  authors: ['Frank Herbert'],
  validation: { status: 'not_found', checkedAt: '2026-12-01T10:00:00.000Z' },
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-02T10:00:00.000Z',
};

beforeEach(() => {
  vi.mocked(listBooks).mockResolvedValue({
    data: [],
    meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
  });
  vi.mocked(getBook).mockRejectedValue(new ApiError('book_not_found', 404));
});

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });

  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );

  return router;
}

/** Hay dos accesos «Añadir libro» (shell y cabecera del listado); cualquiera sirve. */
function getAddBookLink(): HTMLElement {
  const [first] = screen.getAllByRole('link', { name: 'Añadir libro' });

  if (!first) {
    throw new Error('No se encontró el enlace «Añadir libro»');
  }

  return first;
}

describe('shell y rutas', () => {
  it('usa el listado como pantalla de inicio', async () => {
    renderAt('/');

    expect(await screen.findByRole('heading', { name: 'Tu biblioteca' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'BookVault' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('navigation', { name: 'Navegación principal' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Biblioteca' })).toHaveAttribute('href', '/');
    expect(screen.getAllByRole('link', { name: 'Añadir libro' }).length).toBeGreaterThan(0);
    expect(getAddBookLink()).toHaveAttribute('href', '/books/new');
  });

  it('actualiza el título del documento con la pantalla activa', async () => {
    renderAt('/');

    await waitFor(() => expect(document.title).toBe('Tu biblioteca · BookVault'));
  });

  it('coloca el foco en el título principal al abrir una pantalla', async () => {
    renderAt('/');

    const heading = await screen.findByRole('heading', { name: 'Tu biblioteca' });
    await waitFor(() => expect(heading).toHaveFocus());
  });

  it('coloca el foco en el título de la ficha cuando termina la carga', async () => {
    vi.mocked(getBook).mockResolvedValue(bookDetail);
    renderAt(`/books/${bookDetail.id}`);

    const heading = await screen.findByRole('heading', { name: bookDetail.title });
    await waitFor(() => expect(heading).toHaveFocus());
  });

  it('enfoca el campo de título al abrir la edición', async () => {
    vi.mocked(getBook).mockResolvedValue(bookDetail);
    renderAt(`/books/${bookDetail.id}/edit`);

    const title = await screen.findByLabelText('Título');
    await waitFor(() => expect(title).toHaveFocus());
  });

  it('navega del listado al alta y de vuelta con la marca', async () => {
    const user = userEvent.setup();
    renderAt('/');

    await user.click(getAddBookLink());

    expect(await screen.findByRole('heading', { name: 'Añadir libro' })).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Añadir libro · BookVault'));

    await user.click(screen.getByRole('link', { name: 'BookVault' }));

    expect(await screen.findByRole('heading', { name: 'Tu biblioteca' })).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Tu biblioteca · BookVault'));
  });

  it('renderiza la ficha de un libro', async () => {
    renderAt('/books/507f1f77bcf86cd799439011');

    expect(
      await screen.findByRole('heading', { name: 'Este libro no existe' }),
    ).toBeInTheDocument();
  });

  it('renderiza la edición de un libro', async () => {
    vi.mocked(getBook).mockResolvedValue(bookDetail);
    renderAt(`/books/${bookDetail.id}/edit`);

    expect(await screen.findByRole('heading', { name: 'Editar libro' })).toBeInTheDocument();
    expect(screen.getByLabelText('Título')).toHaveValue('Dune');
    await waitFor(() => expect(document.title).toBe('Editar libro · BookVault'));
  });

  it('muestra la página no encontrada con enlace al listado', async () => {
    const user = userEvent.setup();
    renderAt('/esta-ruta-no-existe');

    expect(
      await screen.findByRole('heading', { name: 'Esta página no existe' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Página no encontrada · BookVault'));

    await user.click(screen.getByRole('link', { name: 'Volver a la biblioteca' }));

    expect(await screen.findByRole('heading', { name: 'Tu biblioteca' })).toBeInTheDocument();
  });
});
