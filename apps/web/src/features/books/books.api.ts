import {
  bookListResponseSchema,
  bookResponseEnvelopeSchema,
  type Book,
  type BookListQuery,
  type BookListResponse,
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
