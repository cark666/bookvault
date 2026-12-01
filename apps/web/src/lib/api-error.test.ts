import { describe, expect, it } from 'vitest';

import {
  ApiError,
  INVALID_RESPONSE,
  NETWORK_ERROR,
  TIMEOUT_ERROR,
  isRetryableApiError,
  messageForApiError,
  parseErrorEnvelope,
} from './api-error';

describe('parseErrorEnvelope', () => {
  it('extrae código, estado e issues del sobre de error', () => {
    const error = parseErrorEnvelope(
      {
        error: {
          code: 'validation_error',
          message: 'Datos inválidos',
          details: { issues: [{ path: 'title', message: 'es obligatorio' }] },
        },
      },
      400,
    );

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      code: 'validation_error',
      status: 400,
      issues: [{ path: 'title', message: 'es obligatorio' }],
    });
  });

  it('acepta un error sin detalles', () => {
    expect(
      parseErrorEnvelope({ error: { code: 'book_not_found', message: 'No existe' } }, 404),
    ).toMatchObject({ code: 'book_not_found', status: 404, issues: [] });
  });

  it('descarta cargas que no cumplen el sobre', () => {
    expect(parseErrorEnvelope({ error: { message: 'sin código' } }, 500)).toBeNull();
    expect(parseErrorEnvelope({ detail: 'otro formato' }, 500)).toBeNull();
  });
});

describe('messageForApiError', () => {
  it('traduce los códigos del contrato sin exponerlos', () => {
    expect(messageForApiError(new ApiError('invalid_isbn', 400))).toContain('ISBN no es válido');
    expect(messageForApiError(new ApiError('isbn_exists', 409))).toContain('Ya hay un libro');
    expect(messageForApiError(new ApiError('too_many_requests', 429))).toContain(
      'Demasiadas peticiones',
    );
    expect(messageForApiError(new ApiError('providers_unavailable', 503))).toContain(
      'No se pudo comprobar el ISBN',
    );
  });

  it('cubre red, timeout y respuesta inválida', () => {
    expect(messageForApiError(new ApiError(NETWORK_ERROR, 0))).toContain(
      'conectar con el servidor',
    );
    expect(messageForApiError(new ApiError(TIMEOUT_ERROR, 0))).toContain('tardó demasiado');
    expect(messageForApiError(new ApiError(INVALID_RESPONSE, 200))).toContain('no es válida');
  });

  it('usa un mensaje genérico para códigos desconocidos y errores no normalizados', () => {
    const generic = 'No se pudo completar la operación. Vuelve a intentarlo.';
    expect(messageForApiError(new ApiError('http_error', 502))).toBe(generic);
    expect(messageForApiError(new Error('boom'))).toBe(generic);
  });
});

describe('isRetryableApiError', () => {
  it('reintenta red, timeout y 5xx', () => {
    expect(isRetryableApiError(new ApiError(NETWORK_ERROR, 0))).toBe(true);
    expect(isRetryableApiError(new ApiError(TIMEOUT_ERROR, 0))).toBe(true);
    expect(isRetryableApiError(new ApiError('providers_unavailable', 503))).toBe(true);
  });

  it('no reintenta errores de validación ni de cliente', () => {
    expect(isRetryableApiError(new ApiError('validation_error', 400))).toBe(false);
    expect(isRetryableApiError(new ApiError('too_many_requests', 429))).toBe(false);
    expect(isRetryableApiError(new Error('boom'))).toBe(false);
  });
});
