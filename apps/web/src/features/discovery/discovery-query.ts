import {
  DISCOVERY_DEFAULT_MODE,
  DISCOVERY_MAX_QUERY_LENGTH,
  DISCOVERY_PAGE_DEFAULT,
  DISCOVERY_SEARCH_MODES,
  ISBN_MAX_INPUT_LENGTH,
  type DiscoveryMode,
  type DiscoverySearchQuery,
} from '@bookvault/shared';

export interface DiscoverySearchState {
  q: string;
  by: DiscoveryMode;
  page: number;
}

export function maxDiscoveryQueryLength(mode: DiscoveryMode): number {
  return mode === 'isbn' ? ISBN_MAX_INPUT_LENGTH : DISCOVERY_MAX_QUERY_LENGTH;
}

function parseMode(value: string | null): DiscoveryMode {
  if (value !== null && (DISCOVERY_SEARCH_MODES as readonly string[]).includes(value)) {
    return value as DiscoveryMode;
  }

  return DISCOVERY_DEFAULT_MODE;
}

function parsePage(value: string | null): number {
  const page = Number(value);

  return Number.isInteger(page) && page >= 1 ? page : 1;
}

function parseText(value: string | null, mode: DiscoveryMode): string {
  return (value ?? '').trim().slice(0, maxDiscoveryQueryLength(mode));
}

/**
 * Convierte la URL en el estado de la pantalla. Cada parámetro inválido cae a
 * su valor por defecto y el texto se recorta al máximo de su modo.
 */
export function parseDiscoverySearchParams(params: URLSearchParams): DiscoverySearchState {
  const by = parseMode(params.get('by'));

  return {
    q: parseText(params.get('q'), by),
    by,
    page: parsePage(params.get('page')),
  };
}

/** Serializa solo lo que difiere del valor por defecto. */
export function toDiscoverySearchParams(state: DiscoverySearchState): URLSearchParams {
  const params = new URLSearchParams();

  if (state.q) {
    params.set('q', state.q);
  }

  if (state.by !== DISCOVERY_DEFAULT_MODE) {
    params.set('by', state.by);
  }

  if (state.page !== 1) {
    params.set('page', String(state.page));
  }

  return params;
}

/** Consulta del API; `null` significa que todavía no hay texto que buscar. */
export function toDiscoveryQuery(state: DiscoverySearchState): DiscoverySearchQuery | null {
  const q = state.q.trim().slice(0, maxDiscoveryQueryLength(state.by));

  if (q === '') {
    return null;
  }

  return {
    q,
    by: state.by,
    page: state.page,
    limit: DISCOVERY_PAGE_DEFAULT,
  };
}
