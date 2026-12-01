import { describe, expect, it } from 'vitest';

import { AppError, toErrorResponse } from './errors.js';

describe('toErrorResponse', () => {
  it('traduce un AppError conservando código y estado', () => {
    const result = toErrorResponse(new AppError('not_found', 404, 'Libro no encontrado'));

    expect(result.statusCode).toBe(404);
    expect(result.body).toEqual({
      error: { code: 'not_found', message: 'Libro no encontrado' },
    });
  });

  it('incluye los detalles solo cuando existen', () => {
    const result = toErrorResponse(
      new AppError('bad_request', 400, 'Datos inválidos', { campo: 'title' }),
    );

    expect(result.body.error.details).toEqual({ campo: 'title' });
  });

  it('oculta el mensaje de un error desconocido', () => {
    const result = toErrorResponse(new Error('mongodb://user:secreto@host'));

    expect(result.statusCode).toBe(500);
    expect(result.body.error.code).toBe('internal_error');
    expect(JSON.stringify(result.body)).not.toContain('secreto');
  });

  it('traduce un JSON mal formado del parser a 400 sin filtrar su mensaje', () => {
    const error = Object.assign(
      new SyntaxError("Expected property name or '}' in JSON at position 1"),
      { status: 400, type: 'entity.parse.failed' },
    );

    expect(toErrorResponse(error)).toEqual({
      statusCode: 400,
      body: {
        error: {
          code: 'invalid_json',
          message: 'El cuerpo de la petición no es un JSON válido',
        },
      },
    });
  });

  it('no confunde un 400 ajeno al parser con un JSON mal formado', () => {
    const error = Object.assign(new Error('otro error'), { status: 400 });

    expect(toErrorResponse(error).body.error.code).toBe('internal_error');
  });

  it('traduce un cuerpo demasiado grande a 413 sin detalles del parser', () => {
    const error = Object.assign(new Error('request entity too large'), { status: 413 });

    expect(toErrorResponse(error)).toEqual({
      statusCode: 413,
      body: {
        error: {
          code: 'payload_too_large',
          message: 'El cuerpo de la petición es demasiado grande',
        },
      },
    });
  });
});
