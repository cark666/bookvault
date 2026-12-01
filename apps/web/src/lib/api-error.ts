import { z } from 'zod';

/** Códigos propios del cliente, para fallos que no llegan del servidor. */
export const NETWORK_ERROR = 'network_error';
export const TIMEOUT_ERROR = 'timeout_error';
export const INVALID_RESPONSE = 'invalid_response';

const fieldIssueSchema = z.object({
  path: z.string(),
  message: z.string(),
});

export type FieldIssue = z.infer<typeof fieldIssueSchema>;

/**
 * Sobre de error del contrato: `{ error: { code, message, details? } }`.
 * Solo se conservan los `issues`; el mensaje del servidor nunca se muestra.
 */
const errorEnvelopeSchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string(),
    details: z.object({ issues: z.array(fieldIssueSchema).optional() }).optional(),
  }),
});

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly issues: FieldIssue[];

  constructor(code: string, status: number, issues: FieldIssue[] = []) {
    super(code);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.issues = issues;
  }
}

/** Devuelve el error del sobre o `null` si la respuesta no lo cumple. */
export function parseErrorEnvelope(payload: unknown, status: number): ApiError | null {
  const parsed = errorEnvelopeSchema.safeParse(payload);

  if (!parsed.success) {
    return null;
  }

  return new ApiError(parsed.data.error.code, status, parsed.data.error.details?.issues ?? []);
}

const MESSAGES: Record<string, string> = {
  validation_error: 'Revisa los datos: hay campos que no son válidos.',
  invalid_isbn: 'El ISBN no es válido. Comprueba el número y el dígito de control.',
  isbn_exists: 'Ya hay un libro con este ISBN en tu biblioteca.',
  book_not_found: 'Este libro no existe o se ha eliminado.',
  providers_unavailable:
    'No se pudo comprobar el ISBN porque las fuentes no responden. Vuelve a intentarlo en unos minutos.',
  too_many_requests: 'Demasiadas peticiones seguidas. Espera unos segundos y vuelve a intentarlo.',
  payload_too_large: 'Los datos enviados son demasiado grandes.',
  internal_error: 'El servidor no pudo completar la operación. Vuelve a intentarlo.',
  [NETWORK_ERROR]: 'No se pudo conectar con el servidor. Comprueba tu conexión.',
  [TIMEOUT_ERROR]: 'El servidor tardó demasiado en responder. Vuelve a intentarlo.',
  [INVALID_RESPONSE]: 'La respuesta del servidor no es válida. Vuelve a intentarlo.',
};

const DEFAULT_MESSAGE = 'No se pudo completar la operación. Vuelve a intentarlo.';

/**
 * Texto en español para cualquier fallo. No expone códigos, rutas ni detalles
 * internos: solo qué pasó y cómo seguir.
 */
export function messageForApiError(error: unknown): string {
  if (error instanceof ApiError) {
    return MESSAGES[error.code] ?? DEFAULT_MESSAGE;
  }

  return DEFAULT_MESSAGE;
}

/** Reintentar solo ante fallos de red, timeout o 5xx. */
export function isRetryableApiError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.code === NETWORK_ERROR || error.code === TIMEOUT_ERROR || error.status >= 500)
  );
}
