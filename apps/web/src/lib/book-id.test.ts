import { describe, expect, it } from 'vitest';

import { isValidBookId } from './book-id';

describe('isValidBookId', () => {
  it('acepta un ObjectId hexadecimal de 24 caracteres', () => {
    expect(isValidBookId('507f1f77bcf86cd799439011')).toBe(true);
    expect(isValidBookId('507F1F77BCF86CD799439011')).toBe(true);
  });

  it('rechaza ids imposibles y ausentes', () => {
    expect(isValidBookId('')).toBe(false);
    expect(isValidBookId(undefined)).toBe(false);
    expect(isValidBookId('507f1f77bcf86cd79943901')).toBe(false);
    expect(isValidBookId('zzzzzzzzzzzzzzzzzzzzzzzz')).toBe(false);
  });
});
