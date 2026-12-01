import {
  BOOK_DEFAULT_SORT,
  BOOK_MAX_SEARCH_LENGTH,
  BOOK_PAGE_DEFAULT,
  BOOK_SORT_VALUES,
  SAVED_VALIDATION_STATUSES,
  type BookListQuery,
  type BookSort,
  type PaginationMeta,
  type SavedValidationStatus,
} from '@bookvault/shared';

function parsePage(value: string | null): number {
  const page = Number(value);

  return Number.isInteger(page) && page >= 1 ? page : 1;
}

function parseSearch(value: string | null): string | undefined {
  const q = value?.trim() ?? '';

  if (q === '' || q.length > BOOK_MAX_SEARCH_LENGTH) {
    return undefined;
  }

  return q;
}

function parseStatus(value: string | null): SavedValidationStatus | undefined {
  if (value === null) {
    return undefined;
  }

  return (SAVED_VALIDATION_STATUSES as readonly string[]).includes(value)
    ? (value as SavedValidationStatus)
    : undefined;
}

function parseSort(value: string | null): BookSort {
  if (value !== null && (BOOK_SORT_VALUES as readonly string[]).includes(value)) {
    return value as BookSort;
  }

  return BOOK_DEFAULT_SORT;
}

/**
 * Convierte la URL en la consulta del listado. `limit` no se acepta desde fuera
 * y cada parámetro inválido cae a su valor por defecto sin romper la pantalla.
 */
export function parseListSearchParams(params: URLSearchParams): BookListQuery {
  const q = parseSearch(params.get('q'));
  const status = parseStatus(params.get('status'));

  return {
    page: parsePage(params.get('page')),
    limit: BOOK_PAGE_DEFAULT,
    sort: parseSort(params.get('sort')),
    ...(q ? { q } : {}),
    ...(status ? { status } : {}),
  };
}

/** Serializa solo lo que difiere del valor por defecto, para URLs limpias. */
export function toListSearchParams(query: BookListQuery): URLSearchParams {
  const params = new URLSearchParams();

  if (query.page !== 1) {
    params.set('page', String(query.page));
  }

  if (query.q) {
    params.set('q', query.q);
  }

  if (query.status) {
    params.set('status', query.status);
  }

  if (query.sort !== BOOK_DEFAULT_SORT) {
    params.set('sort', query.sort);
  }

  return params;
}

/** Si la página pedida ya no existe, se muestra la última disponible. */
export function normalizePageAfterResponse(meta: PaginationMeta, currentPage: number): number {
  if (meta.total === 0) {
    return 1;
  }

  const lastPage = Math.max(1, meta.totalPages);

  return Math.min(Math.max(currentPage, 1), lastPage);
}

/** Retrocede una página al borrar el último libro de una página que no es la primera. */
export function pageAfterDelete(
  meta: PaginationMeta,
  currentPage: number,
  deletedInPage: boolean,
): number {
  if (!deletedInPage) {
    return currentPage;
  }

  const remaining = Math.max(0, meta.total - 1);

  if (remaining === 0) {
    return 1;
  }

  const lastPage = Math.max(1, Math.ceil(remaining / meta.limit));

  return Math.min(currentPage, lastPage);
}

/** Solo búsqueda y estado reducen resultados; el orden no distingue vacío de sin resultados. */
export function hasActiveFilters(query: BookListQuery): boolean {
  return Boolean(query.q || query.status);
}
