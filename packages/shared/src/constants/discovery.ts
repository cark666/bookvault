export const DISCOVERY_SEARCH_MODES = ['title', 'author', 'isbn'] as const;

export type DiscoveryMode = (typeof DISCOVERY_SEARCH_MODES)[number];

export const DISCOVERY_DEFAULT_MODE: DiscoveryMode = 'title';

export const DISCOVERY_MAX_QUERY_LENGTH = 100;
export const DISCOVERY_PAGE_DEFAULT = 10;
export const DISCOVERY_PAGE_MAX = 40;
export const DISCOVERY_PROVIDER_POOL = 40;
export const DISCOVERY_RATE_LIMIT_MAX = 10;
