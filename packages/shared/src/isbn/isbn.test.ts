import { describe, expect, it } from 'vitest';

import { isbn10ToIsbn13, isValidIsbn10, isValidIsbn13 } from './checksum.js';
import { normalizeIsbn } from './normalize.js';

describe('checksum de ISBN', () => {
  it('acepta un ISBN-10 válido con y sin guiones', () => {
    expect(isValidIsbn10('0-306-40615-2')).toBe(true);
    expect(isValidIsbn10('0306406152')).toBe(true);
  });

  it('acepta un ISBN-13 válido con y sin guiones', () => {
    expect(isValidIsbn13('978-0-306-40615-7')).toBe(true);
    expect(isValidIsbn13('9780306406157')).toBe(true);
  });

  it('acepta la X final del ISBN-10 en mayúscula o minúscula', () => {
    expect(isValidIsbn10('0-8044-2957-X')).toBe(true);
    expect(isValidIsbn10('080442957x')).toBe(true);
  });

  it('rechaza un dígito cambiado que rompe el checksum', () => {
    expect(isValidIsbn10('0-306-40615-3')).toBe(false);
    expect(isValidIsbn13('978-0-306-40615-8')).toBe(false);
  });

  it('rechaza longitudes y caracteres no permitidos', () => {
    expect(isValidIsbn10('123456789')).toBe(false);
    expect(isValidIsbn10('12345678901')).toBe(false);
    expect(isValidIsbn10('030640615A')).toBe(false);
    expect(isValidIsbn13('978.0.306.40615.7')).toBe(false);
    expect(isValidIsbn13('978/0/306/40615/7')).toBe(false);
  });

  it('convierte un ISBN-10 válido a su ISBN-13', () => {
    expect(isbn10ToIsbn13('0-306-40615-2')).toBe('9780306406157');
    expect(isbn10ToIsbn13('0-8044-2957-X')).toBe('9780804429573');
  });

  it('devuelve null al convertir un ISBN-10 inválido', () => {
    expect(isbn10ToIsbn13('0-306-40615-3')).toBeNull();
    expect(isbn10ToIsbn13('9780306406157')).toBeNull();
  });
});

describe('normalizeIsbn', () => {
  it('normaliza un ISBN-10 y produce el ISBN-13 canónico', () => {
    expect(normalizeIsbn('0-306-40615-2')).toEqual({
      isbn10: '0306406152',
      isbn13: '9780306406157',
      sourceFormat: 'isbn10',
    });
  });

  it('normaliza un ISBN-13 sin inventar un ISBN-10', () => {
    expect(normalizeIsbn('978-0-306-40615-7')).toEqual({
      isbn13: '9780306406157',
      sourceFormat: 'isbn13',
    });
  });

  it('produce el mismo isbn13 para las dos formas del mismo libro', () => {
    const fromTen = normalizeIsbn('0-306-40615-2');
    const fromThirteen = normalizeIsbn('978-0-306-40615-7');

    expect(fromTen?.isbn13).toBe(fromThirteen?.isbn13);
    expect(fromTen?.isbn13).toBe('9780306406157');
  });

  it('conserva ceros a la izquierda como texto', () => {
    const normalized = normalizeIsbn('0-306-40615-2');

    expect(normalized?.isbn10?.startsWith('0')).toBe(true);
    expect(normalized?.isbn13?.startsWith('9780')).toBe(true);
  });

  it('acepta espacios y x minúscula', () => {
    expect(normalizeIsbn(' 0 8044 2957 x ')).toEqual({
      isbn10: '080442957X',
      isbn13: '9780804429573',
      sourceFormat: 'isbn10',
    });
  });

  it('rechaza prefijo ISBN, puntos, barras, longitudes y vacío', () => {
    const invalidValues = [
      'ISBN 978-0-306-40615-7',
      '978.0.306.40615.7',
      '978/0/306/40615/7',
      '123456789',
      '12345678901',
      '1234567890123',
      '',
      '   ',
    ];

    for (const value of invalidValues) {
      expect(normalizeIsbn(value)).toBeNull();
    }
  });
});
