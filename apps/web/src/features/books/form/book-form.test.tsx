import type { Book, IsbnCandidate, IsbnValidateResponse } from '@bookvault/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError, NETWORK_ERROR } from '../../../lib/api-error';
import { validateIsbn } from '../books.api';
import { BookForm, type BookFormProps } from './book-form';

vi.mock('../books.api', () => ({
  validateIsbn: vi.fn(),
}));

const mockedValidateIsbn = vi.mocked(validateIsbn);

const book: Book = {
  id: '507f1f77bcf86cd799439011',
  title: 'Dune',
  authors: ['Frank Herbert'],
  synopsis: 'Una sinopsis',
  isbn13: '9780441172719',
  publishedYear: 1965,
  publisher: 'Chilton',
  coverUrl: 'https://covers.example/dune.jpg',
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

const verifiedResponse: IsbnValidateResponse = {
  status: 'verified',
  isbn13: '9780306406157',
  registryTitle: 'Dune',
  registryAuthors: ['Frank Herbert'],
  registrySynopsis: 'Sinopsis del registro',
  differences: [],
  candidates: [],
  checkedAt: '2026-12-01T10:00:00.000Z',
};

const mismatchResponse: IsbnValidateResponse = {
  status: 'mismatch',
  isbn13: '9780306406157',
  registryTitle: 'Dune Messiah',
  registryAuthors: ['Frank Herbert'],
  registrySynopsis: 'Sinopsis del registro',
  differences: [
    { field: 'title', submitted: 'Mi título', registry: 'Dune Messiah' },
    { field: 'year', submitted: '1965', registry: '1966' },
    { field: 'publisher', submitted: 'Chilton', registry: 'Chilton Press' },
  ],
  candidates: [],
  checkedAt: '2026-12-01T10:00:00.000Z',
};

function candidate(overrides: Partial<IsbnCandidate>): IsbnCandidate {
  return {
    provider: 'open_library',
    title: 'Candidato',
    authors: ['Autora del registro'],
    score: 0.5,
    ...overrides,
  };
}

const candidates: IsbnCandidate[] = [
  candidate({ title: 'Candidato medio', isbn13: '9780000000001', score: 0.5 }),
  candidate({
    title: 'Candidato mejor',
    isbn13: '9780000000002',
    score: 0.9,
    publishedYear: 2001,
    publisher: 'Editorial del registro',
  }),
  candidate({
    title: 'Candidato peor',
    provider: 'google_books',
    isbn13: '9780000000003',
    score: 0.3,
  }),
];

const notFoundResponse: IsbnValidateResponse = {
  status: 'not_found',
  isbn13: '9780306406157',
  candidates,
  checkedAt: '2026-12-01T10:00:00.000Z',
};

function renderForm(props: Partial<BookFormProps> = {}) {
  const onSubmit = vi.fn();
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  const router = createMemoryRouter(
    [{ path: '/', element: <BookForm mode="create" {...props} onSubmit={onSubmit} /> }],
    { initialEntries: ['/'] },
  );

  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );

  return onSubmit;
}

async function fillAndCheck(user: ReturnType<typeof userEvent.setup>, title = 'Dune') {
  await user.type(screen.getByLabelText('Título'), title);
  await user.type(screen.getByLabelText('ISBN'), '9780306406157');
  await user.click(screen.getByRole('button', { name: 'Comprobar ISBN' }));
}

beforeEach(() => {
  mockedValidateIsbn.mockReset();
});

describe('BookForm: campos', () => {
  it('muestra todos los campos y las acciones', () => {
    renderForm();

    expect(screen.getByLabelText('ISBN')).toBeVisible();
    expect(screen.getByLabelText('Título')).toBeVisible();
    expect(screen.getByRole('group', { name: 'Autoría' })).toBeVisible();
    expect(screen.getByLabelText('Año')).toBeVisible();
    expect(screen.getByLabelText('Editorial')).toBeVisible();
    expect(screen.getByLabelText('Portada')).toBeVisible();
    expect(screen.getByLabelText('Sinopsis')).toBeVisible();
    expect(screen.getByRole('switch', { name: 'Este libro no tiene ISBN' })).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Guardar libro' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Cancelar' })).toHaveAttribute('href', '/');
  });

  it('actualiza el contador de sinopsis', async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByLabelText('Sinopsis'), 'Hola');

    expect(screen.getByText('4 / 4000')).toBeVisible();
  });

  it('añade y quita autorías manteniendo sus valores', async () => {
    const user = userEvent.setup();
    const onSubmit = renderForm();

    await user.click(screen.getByRole('button', { name: 'Añadir autoría' }));
    await user.click(screen.getByRole('button', { name: 'Añadir autoría' }));
    await user.type(screen.getByLabelText('Autoría 1'), 'Frank Herbert');
    await user.type(screen.getByLabelText('Autoría 2'), 'Brian Herbert');

    await user.click(screen.getByRole('button', { name: 'Quitar autoría 1' }));

    expect(screen.getByLabelText('Autoría 1')).toHaveValue('Brian Herbert');

    await user.type(screen.getByLabelText('Título'), 'Dune');
    await user.type(screen.getByLabelText('ISBN'), '9780306406157');
    await user.click(screen.getByRole('button', { name: 'Guardar libro' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({ authors: ['Brian Herbert'] });
  });
});

describe('BookForm: validación', () => {
  it('valida al enviar, muestra errores en español y enfoca el primero', async () => {
    const user = userEvent.setup();
    const onSubmit = renderForm();

    await user.click(screen.getByRole('button', { name: 'Guardar libro' }));

    expect(await screen.findByText('es obligatorio')).toBeVisible();
    expect(screen.getByText('Indica un ISBN o marca que no tiene ISBN.')).toBeVisible();
    expect(onSubmit).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByLabelText('Título')).toHaveFocus());
  });

  it('rechaza una portada que no sea https', async () => {
    const user = userEvent.setup();
    const onSubmit = renderForm();

    await user.type(screen.getByLabelText('Título'), 'Dune');
    await user.type(screen.getByLabelText('ISBN'), '9780306406157');
    await user.type(screen.getByLabelText('Portada'), 'http://covers.example/dune.jpg');
    await user.click(screen.getByRole('button', { name: 'Guardar libro' }));

    expect(await screen.findByText('debe usar https')).toBeVisible();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('exige motivo al marcar que no hay ISBN y envía el cuerpo sin ISBN', async () => {
    const user = userEvent.setup();
    const onSubmit = renderForm();

    await user.click(screen.getByRole('switch', { name: 'Este libro no tiene ISBN' }));
    expect(screen.queryByLabelText('ISBN')).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Motivo' })).toBeVisible();

    await user.type(screen.getByLabelText('Título'), 'Dune');
    await user.click(screen.getByRole('button', { name: 'Guardar libro' }));

    expect(await screen.findByText('es obligatorio cuando no hay ISBN')).toBeVisible();
    expect(onSubmit).not.toHaveBeenCalled();

    await user.click(screen.getByRole('radio', { name: 'Antiguo' }));
    await user.click(screen.getByRole('button', { name: 'Guardar libro' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const [values, raw] = onSubmit.mock.calls[0] ?? [];
    expect(values).toMatchObject({ title: 'Dune', authors: [], noIsbnReason: 'old' });
    expect(values?.isbn).toBeUndefined();
    expect(raw).toMatchObject({ title: 'Dune', isbn: '' });
  });

  it('no permite ISBN y motivo a la vez', async () => {
    const user = userEvent.setup();
    const onSubmit = renderForm();

    await user.click(screen.getByRole('switch', { name: 'Este libro no tiene ISBN' }));
    await user.click(screen.getByRole('radio', { name: 'Antiguo' }));
    await user.click(screen.getByRole('switch', { name: 'Este libro no tiene ISBN' }));

    await user.type(screen.getByLabelText('Título'), 'Dune');
    await user.type(screen.getByLabelText('ISBN'), '9780306406157');
    await user.click(screen.getByRole('button', { name: 'Guardar libro' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const [values] = onSubmit.mock.calls[0] ?? [];
    expect(values).toMatchObject({ title: 'Dune', isbn: '9780306406157' });
    expect(values?.noIsbnReason).toBeUndefined();
  });

  it('descarta el motivo al apagar y volver a encender el interruptor', async () => {
    const user = userEvent.setup();
    renderForm();
    const switchControl = screen.getByRole('switch', { name: 'Este libro no tiene ISBN' });

    await user.click(switchControl);
    await user.click(screen.getByRole('radio', { name: 'Antiguo' }));
    await user.click(switchControl);
    await user.click(switchControl);

    expect(screen.getByRole('radio', { name: 'Antiguo' })).not.toBeChecked();
  });
});

describe('BookForm: edición', () => {
  it('precarga los datos del libro y usa las etiquetas de edición', () => {
    renderForm({ mode: 'edit', initialBook: book });

    expect(screen.getByLabelText('Título')).toHaveValue('Dune');
    expect(screen.getByLabelText('Autoría 1')).toHaveValue('Frank Herbert');
    expect(screen.getByLabelText('ISBN')).toHaveValue('9780441172719');
    expect(screen.getByLabelText('Año')).toHaveValue(1965);
    expect(screen.getByLabelText('Editorial')).toHaveValue('Chilton');
    expect(screen.getByLabelText('Portada')).toHaveValue('https://covers.example/dune.jpg');
    expect(screen.getByLabelText('Sinopsis')).toHaveValue('Una sinopsis');
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Cancelar' })).toHaveAttribute(
      'href',
      `/books/${book.id}`,
    );
  });

  it('conserva el año en los valores enviados', async () => {
    const user = userEvent.setup();
    const onSubmit = renderForm({ mode: 'edit', initialBook: book });

    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const [values, raw] = onSubmit.mock.calls[0] ?? [];
    expect(values?.publishedYear).toBe(1965);
    expect(raw?.publishedYear).toBe(1965);
  });

  it('avisa de que cambiar el ISBN descarta los datos del registro', async () => {
    const user = userEvent.setup();
    renderForm({ mode: 'edit', initialBook: book });
    const isbn = screen.getByLabelText('ISBN');

    expect(screen.queryByText(/se descartarán los datos del registro/)).not.toBeInTheDocument();

    await user.clear(isbn);
    await user.type(isbn, '9780306406157');

    expect(screen.getByText(/se descartarán los datos del registro/)).toBeVisible();

    await user.clear(isbn);
    await user.type(isbn, '9780441172719');

    expect(screen.queryByText(/se descartarán los datos del registro/)).not.toBeInTheDocument();
  });

  it('precarga el motivo y oculta el ISBN cuando el libro no lo tiene', () => {
    const noIsbnBook: Book = {
      ...book,
      isbn13: undefined,
      validation: { status: 'no_isbn', checkedAt: '2026-12-01T10:00:00.000Z' },
      noIsbnReason: 'old',
      isSelfPublished: true,
    };

    renderForm({ mode: 'edit', initialBook: noIsbnBook });

    expect(screen.queryByLabelText('ISBN')).not.toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Este libro no tiene ISBN' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Antiguo' })).toBeChecked();
  });
});

describe('BookForm: comprobación de ISBN', () => {
  it('exige título e ISBN y no llama a la API si faltan', async () => {
    const user = userEvent.setup();
    renderForm();

    await user.click(screen.getByRole('button', { name: 'Comprobar ISBN' }));

    expect(mockedValidateIsbn).not.toHaveBeenCalled();
    expect(screen.getByText('Indica un ISBN para comprobarlo.')).toBeVisible();
    expect(screen.getByText('Indica un título para comprobar el ISBN.')).toBeVisible();
    await waitFor(() => expect(screen.getByLabelText('ISBN')).toHaveFocus());
  });

  it('hace una sola petición por acción y anuncia el resultado', async () => {
    mockedValidateIsbn.mockResolvedValue(verifiedResponse);
    const user = userEvent.setup();
    renderForm();

    await fillAndCheck(user);

    await waitFor(() => expect(mockedValidateIsbn).toHaveBeenCalledTimes(1));
    expect(mockedValidateIsbn).toHaveBeenCalledWith({
      isbn: '9780306406157',
      title: 'Dune',
      authors: [],
    });
    expect(await screen.findByText('Verificado')).toBeVisible();
    expect(screen.getByText('Verificado').closest('[aria-live="polite"]')).not.toBeNull();
  });

  it('en verified completa solo los campos vacíos', async () => {
    mockedValidateIsbn.mockResolvedValue(verifiedResponse);
    const user = userEvent.setup();
    renderForm();

    await fillAndCheck(user);
    await user.click(await screen.findByRole('button', { name: 'Completar con el registro' }));

    expect(screen.getByLabelText('Título')).toHaveValue('Dune');
    expect(screen.getByLabelText('Autoría 1')).toHaveValue('Frank Herbert');
    expect(screen.getByLabelText('Sinopsis')).toHaveValue('Sinopsis del registro');
    expect(
      screen.queryByRole('button', { name: 'Completar con el registro' }),
    ).not.toBeInTheDocument();
  });

  it('marca el resultado como obsoleto al cambiar los datos comprobados', async () => {
    mockedValidateIsbn.mockResolvedValue(verifiedResponse);
    const user = userEvent.setup();
    renderForm();

    await fillAndCheck(user);
    await screen.findByText('Verificado');
    await user.type(screen.getByLabelText('Título'), ' Messiah');

    expect(screen.getByText(/Los datos han cambiado desde la comprobación/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Completar con el registro' })).toBeDisabled();
  });

  it('en mismatch muestra las diferencias y no sustituye sin confirmación', async () => {
    mockedValidateIsbn.mockResolvedValue(mismatchResponse);
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByLabelText('Título'), 'Mi título');
    await user.click(screen.getByRole('button', { name: 'Añadir autoría' }));
    await user.type(screen.getByLabelText('Autoría 1'), 'Autor mío');
    await user.type(screen.getByLabelText('Año'), '1965');
    await user.type(screen.getByLabelText('Editorial'), 'Chilton');
    await user.type(screen.getByLabelText('ISBN'), '9780306406157');
    await user.click(screen.getByRole('button', { name: 'Comprobar ISBN' }));

    expect(await screen.findByText('Discrepancia')).toBeVisible();
    expect(screen.getByLabelText('Título')).toHaveValue('Mi título');
    expect(screen.getByText('Dune Messiah')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Usar datos del registro' }));

    expect(screen.getByLabelText('Título')).toHaveValue('Dune Messiah');
    expect(screen.getByLabelText('Autoría 1')).toHaveValue('Frank Herbert');
    expect(screen.getByLabelText('Año')).toHaveValue(1966);
    expect(screen.getByLabelText('Editorial')).toHaveValue('Chilton Press');
    expect(screen.getByLabelText('Sinopsis')).toHaveValue('Sinopsis del registro');
    expect(
      screen.queryByRole('button', { name: 'Usar datos del registro' }),
    ).not.toBeInTheDocument();
  });

  it('en mismatch permite mantener los datos escritos', async () => {
    mockedValidateIsbn.mockResolvedValue(mismatchResponse);
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByLabelText('Título'), 'Mi título');
    await user.type(screen.getByLabelText('ISBN'), '9780306406157');
    await user.click(screen.getByRole('button', { name: 'Comprobar ISBN' }));
    await user.click(await screen.findByRole('button', { name: 'Mantener los míos' }));

    expect(screen.getByLabelText('Título')).toHaveValue('Mi título');
    expect(screen.queryByText('Discrepancia')).not.toBeInTheDocument();
  });

  it('en not_found ordena los candidatos y completa solo los campos vacíos sin tocar el ISBN', async () => {
    mockedValidateIsbn.mockResolvedValue(notFoundResponse);
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByLabelText('Título'), 'Mi título');
    await user.type(screen.getByLabelText('Editorial'), 'Mi editorial');
    await user.type(screen.getByLabelText('ISBN'), '9780306406157');
    await user.click(screen.getByRole('button', { name: 'Comprobar ISBN' }));

    expect(await screen.findByText('No encontrado')).toBeVisible();
    const buttons = screen.getAllByRole('button', { name: /Usar el candidato/ });
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Usar el candidato Candidato mejor',
      'Usar el candidato Candidato medio',
      'Usar el candidato Candidato peor',
    ]);
    expect(screen.getAllByText(/Open Library/)).toHaveLength(2);
    expect(screen.getByText(/90\s?%/)).toBeVisible();

    await user.click(buttons[0]!);

    expect(screen.getByLabelText('Título')).toHaveValue('Mi título');
    expect(screen.getByLabelText('Autoría 1')).toHaveValue('Autora del registro');
    expect(screen.getByLabelText('Año')).toHaveValue(2001);
    expect(screen.getByLabelText('Editorial')).toHaveValue('Mi editorial');
    expect(screen.getByLabelText('ISBN')).toHaveValue('9780306406157');
  });

  it('marca el ISBN cuando la comprobación devuelve invalid_isbn y lo limpia al cambiarlo', async () => {
    mockedValidateIsbn.mockRejectedValue(new ApiError('invalid_isbn', 400));
    const user = userEvent.setup();
    renderForm();

    await fillAndCheck(user);

    expect(await screen.findByText('ISBN no válido')).toBeVisible();
    expect(screen.getByLabelText('ISBN')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Título')).toHaveValue('Dune');

    await user.type(screen.getByLabelText('ISBN'), '8');

    await waitFor(() => expect(screen.queryByText('ISBN no válido')).not.toBeInTheDocument());
    expect(screen.getByLabelText('ISBN')).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('conserva el formulario y ofrece reintentar si los proveedores no responden', async () => {
    mockedValidateIsbn
      .mockRejectedValueOnce(new ApiError('providers_unavailable', 503))
      .mockResolvedValueOnce(verifiedResponse);
    const user = userEvent.setup();
    renderForm();

    await fillAndCheck(user);

    expect(await screen.findByText(/No se pudo comprobar el ISBN/)).toBeVisible();
    expect(screen.getByLabelText('Título')).toHaveValue('Dune');
    expect(screen.getByLabelText('ISBN')).toHaveValue('9780306406157');

    await user.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText('Verificado')).toBeVisible();
    expect(mockedValidateIsbn).toHaveBeenCalledTimes(2);
  });

  it('conserva el formulario y ofrece reintentar ante un fallo de red', async () => {
    mockedValidateIsbn.mockRejectedValue(new ApiError(NETWORK_ERROR, 0));
    const user = userEvent.setup();
    renderForm();

    await fillAndCheck(user);

    expect(await screen.findByText(/No se pudo conectar con el servidor/)).toBeVisible();
    expect(screen.getByLabelText('Título')).toHaveValue('Dune');
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeEnabled();
  });
});
