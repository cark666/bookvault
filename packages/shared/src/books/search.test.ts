import { describe, expect, it } from 'vitest';

import {
  buildBookSearchText,
  escapeRegex,
  normalizeSearchText,
} from './search.js';

describe('normalizeSearchText', () => {
  it('ignora mayúsculas, acentos y puntuación', () => {
    expect(normalizeSearchText('Cien años de soledad')).toBe('cien anos de soledad');
    expect(normalizeSearchText('¡Hola, MUNDO!')).toBe('hola mundo');
  });

  it('conserva letras y números no latinos', () => {
    expect(normalizeSearchText('Дюна')).toBe('дюна');
    expect(normalizeSearchText('ISBN 978-0-306-40615-7')).toBe('isbn 978 0 306 40615 7');
  });

  it('devuelve una cadena vacía con solo espacios o signos', () => {
    expect(normalizeSearchText('   ')).toBe('');
    expect(normalizeSearchText('...---...')).toBe('');
  });
});

describe('buildBookSearchText', () => {
  it('une título, autoría e ISBN normalizados', () => {
    expect(
      buildBookSearchText({
        title: 'Cien años de soledad',
        authors: ['Gabriel García Márquez'],
        isbn13: '9780306406157',
      }),
    ).toBe('cien anos de soledad gabriel garcia marquez 9780306406157');
  });

  it('funciona sin ISBN y sin autoría', () => {
    expect(buildBookSearchText({ title: 'Libro raro', authors: [] })).toBe('libro raro');
  });
});

describe('escapeRegex', () => {
  it('escapa los metacaracteres', () => {
    expect(escapeRegex('a.b*c')).toBe('a\\.b\\*c');
  });

  it('convierte el texto en un patrón literal', () => {
    const pattern = new RegExp(escapeRegex('C++ (guía)'));

    expect(pattern.test('C++ (guía)')).toBe(true);
    expect(pattern.test('C++ guía')).toBe(false);
  });
});
