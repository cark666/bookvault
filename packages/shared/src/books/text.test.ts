import { describe, expect, it } from 'vitest';

import { normalizeSynopsisText, sanitizePlainText, truncateText } from './text.js';

describe('sanitizePlainText', () => {
  it('elimina etiquetas HTML y decodifica entidades', () => {
    expect(sanitizePlainText('<p>Hola &amp; <b>adiós</b></p>')).toBe('Hola & adiós');
  });

  it('elimina bloques de script y style completos', () => {
    expect(sanitizePlainText('<script>alert(1)</script>Hola')).toBe('Hola');
    expect(sanitizePlainText('Hola<style>p{color:red}</style> mundo')).toBe('Hola mundo');
  });

  it('colapsa espacios y saltos de línea', () => {
    expect(sanitizePlainText('  Hola \n\n  mundo  ')).toBe('Hola mundo');
  });

  it('devuelve una cadena vacía si no queda texto', () => {
    expect(sanitizePlainText('<b></b>')).toBe('');
  });
});

describe('truncateText', () => {
  it('deja intacto un texto corto', () => {
    expect(truncateText('Hola', 10)).toBe('Hola');
  });

  it('recorta sin romper pares surrogados', () => {
    expect(truncateText('😀😀😀', 2)).toBe('😀😀');
  });

  it('elimina el espacio final que deja el corte', () => {
    expect(truncateText('Hola mundo', 5)).toBe('Hola');
  });
});

describe('normalizeSynopsisText', () => {
  it('limpia el HTML y decodifica entidades', () => {
    expect(normalizeSynopsisText('<p>Una historia &amp; un crimen.</p>')).toBe(
      'Una historia & un crimen.',
    );
  });

  it('devuelve undefined si no queda texto', () => {
    expect(normalizeSynopsisText(undefined)).toBeUndefined();
    expect(normalizeSynopsisText('  <b> </b> ')).toBeUndefined();
  });

  it('recorta a 4.000 caracteres', () => {
    expect(normalizeSynopsisText('x'.repeat(4100))?.length).toBe(4000);
  });
});
