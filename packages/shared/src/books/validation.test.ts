import { describe, expect, it } from 'vitest';

import type { BookValidation } from '../schemas/books.js';
import { recalculateValidation } from './validation.js';

const checkedAt = '2026-11-30T12:00:00.000Z';

const verified: BookValidation = {
  status: 'verified',
  checkedAt,
  registryTitle: 'El nombre de la rosa',
  registryAuthors: ['Umberto Eco'],
  registrySynopsis: 'Un monasterio y un crimen.',
  differences: [],
};

describe('recalculateValidation', () => {
  it('pasa a mismatch y conserva checkedAt y la sinopsis del registro', () => {
    const result = recalculateValidation(verified, 'El nombre de la rosa (edición especial)', [
      'Umberto Eco',
    ]);

    expect(result.status).toBe('mismatch');
    expect(result.checkedAt).toBe(checkedAt);

    if (result.status !== 'mismatch') {
      throw new Error('Se esperaba mismatch');
    }

    expect(result.registrySynopsis).toBe('Un monasterio y un crimen.');
    expect(result.differences).toEqual([
      expect.objectContaining({ field: 'title' }),
    ]);
  });

  it('vuelve a verified cuando el título y la autoría coinciden', () => {
    const mismatch: BookValidation = {
      ...verified,
      status: 'mismatch',
      differences: [
        { field: 'title', submitted: 'Otro título', registry: 'El nombre de la rosa' },
        { field: 'year', submitted: '1981', registry: '1980' },
      ],
    };

    const result = recalculateValidation(mismatch, 'El nombre de la rosa', ['Umberto Eco']);

    expect(result.status).toBe('verified');

    if (result.status !== 'verified') {
      throw new Error('Se esperaba verified');
    }

    expect(result.differences).toEqual([
      { field: 'year', submitted: '1981', registry: '1980' },
    ]);
  });

  it('no toca una validación sin registro', () => {
    const notFound: BookValidation = {
      status: 'not_found',
      checkedAt,
    };

    expect(recalculateValidation(notFound, 'Otro título', ['Otra autora'])).toBe(notFound);
  });

  it('detecta un cambio de autoría con el registro almacenado', () => {
    const result = recalculateValidation(verified, 'El nombre de la rosa', ['Otra autora']);

    expect(result.status).toBe('mismatch');
  });
});
