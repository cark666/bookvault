import { render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import { App } from './app';
import { listBooks } from './features/books/books.api';

vi.mock('./features/books/books.api', () => ({
  listBooks: vi.fn(),
  deleteBook: vi.fn(),
  getBook: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(listBooks).mockResolvedValue({
    data: [],
    meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
  });
});

it('monta la aplicación con la caché y el router', async () => {
  render(<App />);

  expect(await screen.findByRole('heading', { name: 'Tu biblioteca' })).toBeInTheDocument();
  expect(await screen.findByText('Tu biblioteca está vacía')).toBeInTheDocument();
});
