import { describe, expect, it } from 'vitest';

import { canSaveWithStatus, clearRegistryOnIsbnChange, isLookupForIsbn } from './rules.js';

describe('canSaveWithStatus', () => {
  it('permite guardar verified, mismatch, not_found y no_isbn', () => {
    expect(canSaveWithStatus('verified')).toBe(true);
    expect(canSaveWithStatus('mismatch')).toBe(true);
    expect(canSaveWithStatus('not_found')).toBe(true);
    expect(canSaveWithStatus('no_isbn')).toBe(true);
  });

  it('bloquea el guardado con invalid_isbn', () => {
    expect(canSaveWithStatus('invalid_isbn')).toBe(false);
  });
});

describe('clearRegistryOnIsbnChange', () => {
  const registry = {
    registryTitle: 'El nombre de la rosa',
    registryAuthors: ['Umberto Eco'],
    differences: [{ field: 'year' as const, submitted: '1980', registry: '1983' }],
  };

  it('conserva el registro si el ISBN no cambia', () => {
    expect(clearRegistryOnIsbnChange('9780306406157', '9780306406157', registry)).toEqual(
      registry,
    );
  });

  it('limpia título, autoría y diferencias si el ISBN cambia', () => {
    expect(clearRegistryOnIsbnChange('9780306406157', '9780804429573', registry)).toEqual({
      registryAuthors: [],
      differences: [],
    });
  });
});

describe('isLookupForIsbn', () => {
  const lookup = { isbn13: '9780306406157' };

  it('acepta la misma ISBN escrita con guiones', () => {
    expect(isLookupForIsbn(lookup, '0-306-40615-2')).toBe(true);
  });

  it('rechaza otra ISBN o una entrada inválida', () => {
    expect(isLookupForIsbn(lookup, '978-0-8044-2957-3')).toBe(false);
    expect(isLookupForIsbn(lookup, 'no-es-un-isbn')).toBe(false);
  });
});
