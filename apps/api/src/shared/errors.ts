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
