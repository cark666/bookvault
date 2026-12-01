import {
  bookListResponseSchema,
  bookResponseEnvelopeSchema,
  isbnValidateResponseSchema,
  type Book,
  type BookCreateRequest,
  type BookListQuery,
  type BookListResponse,
  type BookUpdateRequest,
  type IsbnValidateRequest,
  type IsbnValidateResponse,
} from '@bookvault/shared';
import type { ZodType } from 'zod';

import { ApiError, INVALID_RESPONSE } from '../../lib/api-error';
import { httpJson } from '../../lib/http';

/** Una respuesta fuera de contrato se trata como error genérico, nunca se castea. */
function parseResponse<T>(schema: ZodType<T>, payload: unknown): T {
  const result = schema.safeParse(payload);

  if (!result.success) {
    throw new ApiError(INVALID_RESPONSE, 200);
  }

  return result.data;
}

export interface RequestOptions {
  signal?: AbortSignal;
}

export async function listBooks(
  query: BookListQuery,
  { signal }: RequestOptions = {},
): Promise<BookListResponse> {
  const params = new URLSearchParams({
    page: String(query.page),
    limit: String(query.limit),
    sort: query.sort,
  });

  if (query.q) {
    params.set('q', query.q);
  }

  if (query.status) {
    params.set('status', query.status);
  }

  const payload = await httpJson(`/api/books?${params.toString()}`, { signal });

  return parseResponse(bookListResponseSchema, payload);
}

export async function deleteBook(id: string, { signal }: RequestOptions = {}): Promise<void> {
  await httpJson(`/api/books/${id}`, { method: 'DELETE', signal });
}

export async function getBook(id: string, { signal }: RequestOptions = {}): Promise<Book> {
  const payload = await httpJson(`/api/books/${id}`, { signal });

  return parseResponse(bookResponseEnvelopeSchema, payload).data;
}

/** Alta de un libro. El servidor vuelve a validar el ISBN y responde con la ficha. */
export async function createBook(
  request: BookCreateRequest,
  { signal }: RequestOptions = {},
): Promise<Book> {
  const payload = await httpJson('/api/books', { method: 'POST', body: request, signal });

  return parseResponse(bookResponseEnvelopeSchema, payload).data;
}

/** Edición parcial: solo lo modificado; `null` vacía un opcional. */
export async function updateBook(
  id: string,
  request: BookUpdateRequest,
  { signal }: RequestOptions = {},
): Promise<Book> {
  const payload = await httpJson(`/api/books/${id}`, { method: 'PATCH', body: request, signal });

  return parseResponse(bookResponseEnvelopeSchema, payload).data;
}

/** Comprobación explícita del ISBN; el navegador nunca llama a los proveedores. */
export async function validateIsbn(
  request: IsbnValidateRequest,
  { signal }: RequestOptions = {},
): Promise<IsbnValidateResponse> {
  const payload = await httpJson('/api/isbn/validate', {
    method: 'POST',
    body: request,
    signal,
    acceptStatuses: [404],
  });

  return parseResponse(isbnValidateResponseSchema, payload);
}
