import type { Book } from '@bookvault/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError, NETWORK_ERROR } from '../../../lib/api-error';
import { bookKeys } from '../../../lib/query-keys';
import { createBook, getBook, updateBook } from '../books.api';
import { FormPage } from './form-page';

vi.mock('../books.api', () => ({
  listBooks: vi.fn(),
  getBook: vi.fn(),
  deleteBook: vi.fn(),
  createBook: vi.fn(),
  updateBook: vi.fn(),
}));

const mockedGetBook = vi.mocked(getBook);
const mockedCreateBook = vi.mocked(createBook);
const mockedUpdateBook = vi.mocked(updateBook);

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
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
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

  return { queryClient, router };
}

beforeEach(() => {
  mockedGetBook.mockReset();
  mockedCreateBook.mockReset();
  mockedUpdateBook.mockReset();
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

describe('FormPage: cambios sin guardar', () => {
  it('no bloquea la salida si el formulario está limpio', async () => {
    const user = userEvent.setup();
    renderPage('/books/new');

    await user.click(await screen.findByRole('link', { name: 'Cancelar' }));

    expect(await screen.findByText('Listado de libros')).toBeVisible();
  });

  it('pide confirmación al salir con cambios y permite seguir editando', async () => {
    const user = userEvent.setup();
    const { router } = renderPage('/books/new');

    await user.type(screen.getByLabelText('Título'), 'Dune');
    await user.click(screen.getByRole('link', { name: 'Cancelar' }));

    expect(await screen.findByText('Tienes cambios sin guardar')).toBeVisible();
    expect(router.state.location.pathname).toBe('/books/new');

    const stay = screen.getByRole('button', { name: 'Seguir editando' });
    await waitFor(() => expect(stay).toHaveFocus());
    await user.click(stay);

    expect(screen.queryByText('Tienes cambios sin guardar')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Título')).toHaveValue('Dune');
    expect(router.state.location.pathname).toBe('/books/new');
  });

  it('permite salir sin guardar tras confirmar', async () => {
    const user = userEvent.setup();
    renderPage('/books/new');

    await user.type(screen.getByLabelText('Título'), 'Dune');
    await user.click(screen.getByRole('link', { name: 'Cancelar' }));
    await user.click(await screen.findByRole('button', { name: 'Salir sin guardar' }));

    expect(await screen.findByText('Listado de libros')).toBeVisible();
  });

  it('considera el interruptor sin ISBN un cambio sin guardar', async () => {
    const user = userEvent.setup();
    renderPage('/books/new');

    await user.click(screen.getByRole('switch', { name: 'Este libro no tiene ISBN' }));
    await user.click(screen.getByRole('link', { name: 'Cancelar' }));

    expect(await screen.findByText('Tienes cambios sin guardar')).toBeVisible();
  });

  it('avisa antes de recargar o cerrar la pestaña con cambios', async () => {
    const user = userEvent.setup();
    renderPage('/books/new');

    await user.type(screen.getByLabelText('Título'), 'Dune');

    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
  });

  it('no bloquea la recarga cuando el formulario está limpio', async () => {
    renderPage('/books/new');
    await screen.findByRole('heading', { name: 'Añadir libro' });

    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
  });
});

describe('FormPage: guardado del alta', () => {
  const created: Book = { ...book, id: '507f1f77bcf86cd799439012' };

  async function fillCreate(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByLabelText('Título'), 'Dune');
    await user.type(screen.getByLabelText('ISBN'), '9780441172719');
  }

  it('crea el libro, guarda la ficha, invalida el listado y navega con aviso', async () => {
    const user = userEvent.setup();
    mockedCreateBook.mockResolvedValue(created);
    const { queryClient, router } = renderPage('/books/new');
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    const setData = vi.spyOn(queryClient, 'setQueryData');

    await fillCreate(user);
    await user.click(screen.getByRole('button', { name: 'Guardar libro' }));

    expect(await screen.findByText('Ficha del libro')).toBeVisible();
    expect(mockedCreateBook).toHaveBeenCalledTimes(1);
    expect(mockedCreateBook.mock.calls[0]?.[0]).toMatchObject({
      title: 'Dune',
      isbn: '9780441172719',
    });
    expect(setData).toHaveBeenCalledWith(bookKeys.detail(created.id), created);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: bookKeys.lists() });
    expect(router.state.location.pathname).toBe(`/books/${created.id}`);
    expect(router.state.location.state).toEqual({ flash: 'Libro creado' });
  });

  it('deshabilita el botón y no duplica envíos mientras guarda', async () => {
    const user = userEvent.setup();
    mockedCreateBook.mockReturnValue(new Promise<Book>(() => {}));
    renderPage('/books/new');

    await fillCreate(user);
    await user.click(screen.getByRole('button', { name: 'Guardar libro' }));

    const button = await screen.findByRole('button', { name: 'Guardando…' });
    expect(button).toBeDisabled();
    await user.click(button);
    expect(mockedCreateBook).toHaveBeenCalledTimes(1);
  });

  it('muestra el ISBN duplicado junto al campo y conserva los datos', async () => {
    const user = userEvent.setup();
    mockedCreateBook.mockRejectedValue(new ApiError('isbn_exists', 409));
    renderPage('/books/new');

    await fillCreate(user);
    await user.click(screen.getByRole('button', { name: 'Guardar libro' }));

    expect(
      await screen.findByText('Ya hay un libro con este ISBN en tu biblioteca.'),
    ).toBeVisible();
    expect(screen.getByLabelText('ISBN')).toHaveValue('9780441172719');
    expect(screen.getByLabelText('Título')).toHaveValue('Dune');
    expect(screen.queryByText('Ficha del libro')).not.toBeInTheDocument();
  });

  it('mapea los issues de validación a los campos y enfoca el primero', async () => {
    const user = userEvent.setup();
    mockedCreateBook.mockRejectedValue(
      new ApiError('validation_error', 400, [
        { path: 'publisher', message: 'no puede superar 120 caracteres' },
      ]),
    );
    renderPage('/books/new');

    await fillCreate(user);
    await user.click(screen.getByRole('button', { name: 'Guardar libro' }));

    expect(await screen.findByText('no puede superar 120 caracteres')).toBeVisible();
    await waitFor(() => expect(screen.getByLabelText('Editorial')).toHaveFocus());
  });

  it('conserva el formulario y ofrece reintentar cuando el servicio no está disponible', async () => {
    const user = userEvent.setup();
    mockedCreateBook
      .mockRejectedValueOnce(new ApiError('providers_unavailable', 503))
      .mockResolvedValueOnce(created);
    renderPage('/books/new');

    await fillCreate(user);
    await user.click(screen.getByRole('button', { name: 'Guardar libro' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/No se pudo comprobar el ISBN/);
    expect(screen.getByLabelText('Título')).toHaveValue('Dune');

    await user.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText('Ficha del libro')).toBeVisible();
    expect(mockedCreateBook).toHaveBeenCalledTimes(2);
  });
});

describe('FormPage: guardado de la edición', () => {
  it('envía solo los campos modificados', async () => {
    const user = userEvent.setup();
    mockedGetBook.mockResolvedValue(book);
    mockedUpdateBook.mockResolvedValue({ ...book, title: 'Dune Messiah' });
    const { router } = renderPage(`/books/${bookId}/edit`);

    const title = await screen.findByLabelText('Título');
    await user.clear(title);
    await user.type(title, 'Dune Messiah');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(await screen.findByText('Ficha del libro')).toBeVisible();
    expect(mockedUpdateBook).toHaveBeenCalledWith(bookId, { title: 'Dune Messiah' });
    expect(router.state.location.pathname).toBe(`/books/${bookId}`);
    expect(router.state.location.state).toEqual({ flash: 'Cambios guardados' });
  });

  it('avisa y no envía nada si no hay cambios', async () => {
    const user = userEvent.setup();
    mockedGetBook.mockResolvedValue(book);
    renderPage(`/books/${bookId}/edit`);

    await user.click(await screen.findByRole('button', { name: 'Guardar cambios' }));

    expect(await screen.findByText('No hay cambios que guardar.')).toBeVisible();
    expect(mockedUpdateBook).not.toHaveBeenCalled();
  });

  it('avisa de que cambiar el ISBN descarta los datos del registro', async () => {
    const user = userEvent.setup();
    mockedGetBook.mockResolvedValue(book);
    renderPage(`/books/${bookId}/edit`);

    const isbn = await screen.findByLabelText('ISBN');
    await user.clear(isbn);
    await user.type(isbn, '9780306406157');

    expect(await screen.findByText(/se descartarán los datos del registro/)).toBeVisible();
  });
});
