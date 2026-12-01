import { describe, expect, it } from 'vitest';

import { toSpanishMessage } from './validation-message';

describe('toSpanishMessage', () => {
  it('traduce los mensajes por defecto más habituales de Zod', () => {
    expect(toSpanishMessage('String must contain at least 1 character(s)')).toBe('es obligatorio');
    expect(toSpanishMessage('Number must be greater than or equal to 1')).toBe(
      'debe ser mayor o igual que 1',
    );
    expect(toSpanishMessage('Number must be less than or equal to 3000')).toBe(
      'debe ser menor o igual que 3000',
    );
    expect(toSpanishMessage('Expected number, received nan')).toBe('debe ser un número');
    expect(toSpanishMessage('Expected integer, received float')).toBe('debe ser un número entero');
    expect(toSpanishMessage('String must contain at most 100 character(s)')).toBe(
      'no puede superar 100 caracteres',
    );
  });

  it('deja intactos los mensajes que ya están en español', () => {
    expect(toSpanishMessage('debe usar https')).toBe('debe usar https');
    expect(toSpanishMessage('es obligatorio cuando no hay ISBN')).toBe(
      'es obligatorio cuando no hay ISBN',
    );
  });

  it('conserva la ausencia de mensaje', () => {
    expect(toSpanishMessage(undefined)).toBeUndefined();
  });
});
