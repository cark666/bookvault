import { buildPaginationMeta } from '../books/pagination.js';
import type { DiscoveryMeta, DiscoveryResult } from '../schemas/discovery.js';

export interface DiscoveryPageFlags {
  truncated: boolean;
  degraded: boolean;
}

export interface DiscoveryPage {
  data: DiscoveryResult[];
  meta: DiscoveryMeta;
}

/** Metadatos de la página mezclada; una página fuera de rango se corrige a la última. */
export function buildDiscoveryMeta(
  total: number,
  page: number,
  limit: number,
  flags: DiscoveryPageFlags,
): DiscoveryMeta {
  const meta = buildPaginationMeta(total, page, limit);
  const safePage =
    meta.totalPages === 0 ? 1 : Math.min(Math.max(1, page), meta.totalPages);

  return { ...meta, page: safePage, ...flags };
}

/** Corta la página sobre el conjunto ya mezclado y deduplicado. */
export function buildDiscoveryPage(
  results: DiscoveryResult[],
  page: number,
  limit: number,
  flags: DiscoveryPageFlags,
): DiscoveryPage {
  const meta = buildDiscoveryMeta(results.length, page, limit, flags);
  const start = (meta.page - 1) * limit;

  return {
    data: results.slice(start, start + limit),
    meta,
  };
}
