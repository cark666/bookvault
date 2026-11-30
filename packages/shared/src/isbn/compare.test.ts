import { describe, expect, it } from 'vitest';

import { classifyRecord, normalizeText, titleSimilarity, authorsMatch } from './compare.js';

describe('normalizeText', () => {
  it('ignora mayúsculas, acentos, puntuación y espacios repetidos', () => {
    expect(normalizeText('  Cien   AÑOS, de soledad. ')).toBe('cien anos de soledad');
  });
});

describe('titleSimilarity', () => {
  it('devuelve 1 para el mismo título normalizado', () => {
    expect(titleSimilarity('Cien años de soledad', 'cien anos de soledad.')).toBe(1);
  });

  it('devuelve un valor alto para un cambio pequeño', () => {
    const similarity = titleSimilarity('El nombre de la rosa', 'El nombre de la rosas');

    expect(similarity).toBeGreaterThan(0.9);
    expect(similarity).toBeLessThan(1);
  });

  it('devuelve 0 si uno de los títulos está vacío', () => {
    expect(titleSimilarity('El nombre de la rosa', '   ')).toBe(0);
  });
});

describe('authorsMatch', () => {
  it('acepta el nombre y el apellido en distinto orden', () => {
    expect(authorsMatch(['J. R. R. Tolkien'], ['Tolkien, J. R. R.'])).toBe(true);
  });

  it('acepta que coincida al menos un autor', () => {
    expect(authorsMatch(['Umberto Eco'], ['Umberto Eco', 'Otro Autor'])).toBe(true);
  });

  it('rechaza autores distintos o listas vacías', () => {
    expect(authorsMatch(['Umberto Eco'], ['Arturo Pérez-Reverte'])).toBe(false);
    expect(authorsMatch([], ['Umberto Eco'])).toBe(false);
  });
});

describe('classifyRecord', () => {
  const submitted = {
    title: 'El nombre de la rosa',
    authors: ['Umberto Eco'],
    publishedYear: 1980,
    publisher: 'Bompiani',
  };

  it('marca verified cuando el título y un autor coinciden', () => {
    const result = classifyRecord(submitted, {
      title: 'El nombre de la rosa',
      authors: ['Umberto Eco'],
      publishedYear: 1980,
      publisher: 'Bompiani',
    });

    expect(result.status).toBe('verified');
    expect(result.differences).toEqual([]);
  });

  it('marca mismatch y describe la diferencia de título', () => {
    const result = classifyRecord(submitted, {
      title: 'Otro libro completamente distinto',
      authors: ['Umberto Eco'],
    });

    expect(result.status).toBe('mismatch');
    expect(result.differences).toContainEqual({
      field: 'title',
      submitted: 'El nombre de la rosa',
      registry: 'Otro libro completamente distinto',
    });
  });

  it('marca mismatch y describe la diferencia de autoría', () => {
    const result = classifyRecord(submitted, {
      title: 'El nombre de la rosa',
      authors: ['Arturo Pérez-Reverte'],
    });

    expect(result.status).toBe('mismatch');
    expect(result.differences).toContainEqual({
      field: 'authors',
      submitted: 'Umberto Eco',
      registry: 'Arturo Pérez-Reverte',
    });
  });

  it('mantiene verified y añade diferencias informativas de año y editorial', () => {
    const result = classifyRecord(submitted, {
      title: 'El nombre de la rosa',
      authors: ['Umberto Eco'],
      publishedYear: 1983,
      publisher: 'Otra editorial',
    });

    expect(result.status).toBe('verified');
    expect(result.differences).toEqual(
      expect.arrayContaining([
        { field: 'year', submitted: '1980', registry: '1983' },
        { field: 'publisher', submitted: 'Bompiani', registry: 'Otra editorial' },
      ]),
    );
  });
});
