import {
  discoverySearchResponseSchema,
  type DiscoverySearchQuery,
  type DiscoverySearchResponse,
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

export interface DiscoveryRequestOptions {
  signal?: AbortSignal;
}

/** Búsqueda externa; el navegador solo habla con la API de BookVault. */
export async function searchDiscovery(
  query: DiscoverySearchQuery,
  { signal }: DiscoveryRequestOptions = {},
): Promise<DiscoverySearchResponse> {
  const params = new URLSearchParams({
    q: query.q,
    by: query.by,
    page: String(query.page),
    limit: String(query.limit),
  });
  const payload = await httpJson(`/api/discovery/search?${params.toString()}`, { signal });

  return parseResponse(discoverySearchResponseSchema, payload);
}
