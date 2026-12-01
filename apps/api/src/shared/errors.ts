export class AppError extends Error {
  constructor(
    public readonly code: string,
    public readonly statusCode: number,
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export interface ErrorBody {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

export interface ErrorResponse {
  statusCode: number;
  body: ErrorBody;
}

function httpStatusOf(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }

  const candidate = error as { statusCode?: unknown; status?: unknown };
  const status = candidate.statusCode ?? candidate.status;

  return typeof status === 'number' ? status : undefined;
}

/** `body-parser` marca el JSON mal formado con `type` y estado 400. */
function isJsonParseError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }

  const candidate = error as { type?: unknown };
  return candidate.type === 'entity.parse.failed' && httpStatusOf(error) === 400;
}

export function toErrorResponse(error: unknown): ErrorResponse {
  if (error instanceof AppError) {
    return {
      statusCode: error.statusCode,
      body: {
        error: {
          code: error.code,
          message: error.message,
          ...(error.details ? { details: error.details } : {}),
        },
      },
    };
  }

  if (isJsonParseError(error)) {
    return {
      statusCode: 400,
      body: {
        error: {
          code: 'invalid_json',
          message: 'El cuerpo de la petición no es un JSON válido',
        },
      },
    };
  }

  if (httpStatusOf(error) === 413) {
    return {
      statusCode: 413,
      body: {
        error: {
          code: 'payload_too_large',
          message: 'El cuerpo de la petición es demasiado grande',
        },
      },
    };
  }

  return {
    statusCode: 500,
    body: { error: { code: 'internal_error', message: 'Error interno del servidor' } },
  };
}
