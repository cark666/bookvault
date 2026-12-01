import { describe, expect, it } from 'vitest';

import { ApiError, NETWORK_ERROR } from '../../../lib/api-error';
import { mapSubmitError } from './save-error';

describe('mapSubmitError', () => {
  it('ancla los issues de validación a sus campos', () => {
    const result = mapSubmitError(
      new ApiError('validation_error', 400, [
        { path: 'title', message: 'ya hay un libro con ese título' },
        { path: 'authors.2', message: 'es demasiado largo' },
      ]),
    );

    expect(result.issues).toEqual([
      { path: 'title', message: 'ya hay un libro con ese título' },
      { path: 'authors.2', message: 'es demasiado largo' },
    ]);
    expect(result.banner).toBeUndefined();
    expect(result.retryable).toBe(false);
  });

  it('descarta rutas que no son campos y avisa en el banner', () => {
    const result = mapSubmitError(
      new ApiError('validation_error', 400, [{ path: 'ownerId', message: 'no permitido' }]),
    );

    expect(result.issues).toEqual([]);
    expect(result.banner).toBe('Revisa los datos: hay campos que no son válidos.');
  });

  it('lleva el ISBN duplicado al campo ISBN', () => {
    const result = mapSubmitError(new ApiError('isbn_exists', 409));

    expect(result.issues).toEqual([
      { path: 'isbn', message: 'Ya hay un libro con este ISBN en tu biblioteca.' },
    ]);
    expect(result.banner).toBeUndefined();
  });

  it('lleva el ISBN inválido al campo ISBN', () => {
    const result = mapSubmitError(new ApiError('invalid_isbn', 400));

    expect(result.issues[0]?.path).toBe('isbn');
  });

  it('trata 503, 429 y red como avisos con reintento', () => {
    for (const error of [
      new ApiError('providers_unavailable', 503),
      new ApiError('too_many_requests', 429),
      new ApiError(NETWORK_ERROR, 0),
    ]) {
      const result = mapSubmitError(error);

      expect(result.issues).toEqual([]);
      expect(result.banner).toBeTruthy();
      expect(result.retryable).toBe(true);
    }
  });

  it('no ofrece reintentar ante un 400 que no se puede anclar', () => {
    const result = mapSubmitError(new ApiError('validation_error', 400));

    expect(result.retryable).toBe(false);
    expect(result.banner).toBeTruthy();
  });

  it('nunca muestra el mensaje crudo del servidor', () => {
    const result = mapSubmitError(new Error('MongoServerError: duplicate key'));

    expect(result.banner).toBe('No se pudo completar la operación. Vuelve a intentarlo.');
  });
});
