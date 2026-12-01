import { ApiError, isRetryableApiError, messageForApiError } from '../../../lib/api-error';
import type { FieldIssue } from '../../../lib/api-error';

export interface SubmitErrorMap {
  /** Errores que pertenecen a un campo del formulario. */
  issues: FieldIssue[];
  /** Aviso general cuando el fallo no se puede anclar a un campo. */
  banner?: string;
  /** Solo los fallos transitorios ofrecen "Reintentar". */
  retryable: boolean;
}

const FORM_FIELDS = new Set([
  'title',
  'isbn',
  'synopsis',
  'publishedYear',
  'publisher',
  'coverUrl',
  'noIsbnReason',
]);

/** `authors.3` también es un campo del formulario. */
function isFormField(path: string): boolean {
  if (FORM_FIELDS.has(path)) {
    return true;
  }

  const [head, index] = path.split('.');

  return head === 'authors' && (index === undefined || /^\d+$/.test(index));
}

function issuesOf(error: ApiError): FieldIssue[] {
  return error.issues
    .filter((issue) => isFormField(issue.path))
    .map((issue) => ({ path: issue.path, message: issue.message.trim() || 'Revisa este campo.' }));
}

/**
 * Traduce un error de escritura a errores de campo y/o un aviso general. Nunca
 * expone códigos ni mensajes internos: el texto sale de `messageForApiError` o
 * de los `issues` del contrato.
 */
export function mapSubmitError(error: unknown): SubmitErrorMap {
  if (!(error instanceof ApiError)) {
    return { issues: [], banner: messageForApiError(error), retryable: false };
  }

  const retryable = isRetryableApiError(error) || error.code === 'too_many_requests';

  if (error.code === 'validation_error') {
    const issues = issuesOf(error);

    return {
      issues,
      ...(issues.length === 0 ? { banner: messageForApiError(error) } : {}),
      retryable,
    };
  }

  if (error.code === 'invalid_isbn' || error.code === 'isbn_exists') {
    return {
      issues: [{ path: 'isbn', message: messageForApiError(error) }],
      retryable,
    };
  }

  return { issues: [], banner: messageForApiError(error), retryable };
}
