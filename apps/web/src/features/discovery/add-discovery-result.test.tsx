import type { Book, DiscoveryResult } from '@bookvault/shared';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { AddDiscoveryResult } from './add-discovery-result';
import type { AddState } from './use-add-discovery-result';

const result: DiscoveryResult = {
  providers: ['google_books'],
  title: 'El nombre de la rosa',
  authors: ['Umberto Eco'],
  isbn13: '9788426418197',
  publishedYear: 2010,
  publisher: 'LUMEN',
  alreadyInLibrary: false,
};

const book: Book = {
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

function renderAdd(
  state: AddState = { status: 'idle' },
  discoveryResult: DiscoveryResult = result,
  disabled = false,
) {
  const onAdd = vi.fn();

  const view = render(
    <MemoryRouter>
      <AddDiscoveryResult
        result={discoveryResult}
        state={state}
        disabled={disabled}
        onAdd={onAdd}
      />
    </MemoryRouter>,
  );

  return { onAdd, ...view };
}

describe('AddDiscoveryResult', () => {
  it('añade un resultado con ISBN en una acción', async () => {
    const user = userEvent.setup();
    const { onAdd } = renderAdd();

    await user.click(screen.getByRole('button', { name: 'Añadir' }));

    expect(onAdd).toHaveBeenCalledWith(result);
  });

  it('deshabilita la acción mientras otra alta está en curso', async () => {
    const user = userEvent.setup();
    const { onAdd } = renderAdd({ status: 'idle' }, result, true);

    const button = screen.getByRole('button', { name: 'Añadir' });

    expect(button).toBeDisabled();
    await user.click(button);
    expect(onAdd).not.toHaveBeenCalled();
  });

  it('muestra el estado pendiente', () => {
    renderAdd({ status: 'pending' });

    expect(screen.getByRole('button', { name: 'Añadiendo…' })).toBeDisabled();
  });

  it('muestra el resultado del alta y el enlace a la ficha', () => {
    renderAdd({ status: 'added', book });

    expect(screen.getByText('Añadido y verificado.')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ver ficha' })).toHaveAttribute(
      'href',
      `/books/${book.id}`,
    );
  });

  it('marca el duplicado sin ofrecer otra alta', () => {
    renderAdd({ status: 'duplicate' });

    expect(screen.getByText('Ya en tu biblioteca')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Añadir' })).not.toBeInTheDocument();
  });

  it('muestra el error y ofrece reintentar', async () => {
    const user = userEvent.setup();
    const { onAdd } = renderAdd({
      status: 'error',
      message: 'No se pudo añadir.',
      retryable: true,
    });

    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo añadir.');

    await user.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(onAdd).toHaveBeenCalledWith(result, undefined);
  });

  it('pide motivo antes de añadir un resultado sin ISBN', async () => {
    const user = userEvent.setup();
    const withoutIsbn = { ...result, isbn13: undefined };
    const { onAdd } = renderAdd({ status: 'idle' }, withoutIsbn);

    await user.click(screen.getByRole('button', { name: 'Añadir sin ISBN' }));

    const confirm = screen.getByRole('button', { name: 'Añadir sin ISBN' });

    expect(confirm).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: 'Antiguo' }));
    expect(confirm).toBeEnabled();
    await user.click(confirm);

    expect(onAdd).toHaveBeenCalledWith(withoutIsbn, 'old');
  });

  it('conserva el motivo al reintentar y permite cancelar', async () => {
    const user = userEvent.setup();
    const withoutIsbn = { ...result, isbn13: undefined };
    const { onAdd, rerender } = renderAdd({ status: 'idle' }, withoutIsbn);

    await user.click(screen.getByRole('button', { name: 'Añadir sin ISBN' }));
    await user.click(screen.getByRole('radio', { name: 'Autoeditado' }));

    rerender(
      <MemoryRouter>
        <AddDiscoveryResult
          result={withoutIsbn}
          state={{ status: 'error', message: 'No se pudo añadir.', retryable: true }}
          disabled={false}
          onAdd={onAdd}
        />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(onAdd).toHaveBeenCalledWith(withoutIsbn, 'self_published');
  });

  it('cancela el motivo y vuelve a la acción inicial', async () => {
    const user = userEvent.setup();
    const withoutIsbn = { ...result, isbn13: undefined };
    renderAdd({ status: 'idle' }, withoutIsbn);

    await user.click(screen.getByRole('button', { name: 'Añadir sin ISBN' }));
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('group')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Añadir sin ISBN' })).toBeVisible();
  });
});
