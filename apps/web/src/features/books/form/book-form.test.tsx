import type { Book } from '@bookvault/shared';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { BookForm, type BookFormProps } from './book-form';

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

function renderForm(props: Partial<BookFormProps> = {}) {
  const onSubmit = vi.fn();

  render(
    <MemoryRouter initialEntries={['/']}>
      <BookForm mode="create" {...props} onSubmit={onSubmit} />
    </MemoryRouter>,
  );

  return onSubmit;
}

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
