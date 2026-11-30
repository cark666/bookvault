export const ISBN_VALIDATION_STATUSES = [
  'verified',
  'mismatch',
  'not_found',
  'no_isbn',
  'invalid_isbn',
] as const;

export const NO_ISBN_REASONS = ['self_published', 'old', 'unknown'] as const;

export const ISBN_TITLE_SIMILARITY_THRESHOLD = 0.9;
export const ISBN_MAX_CANDIDATES = 5;
export const ISBN_MAX_PROVIDER_RESULTS = 10;
export const ISBN_CACHE_TTL_DAYS = 30;
export const ISBN_CACHE_TTL_SECONDS = ISBN_CACHE_TTL_DAYS * 24 * 60 * 60;
export const ISBN_PROVIDER_TIMEOUT_MS_DEFAULT = 3000;
export const ISBN_TOTAL_TIMEOUT_MS = 8000;
export const ISBN_MAX_INPUT_LENGTH = 32;
export const ISBN_MAX_TITLE_LENGTH = 300;
export const ISBN_MAX_AUTHOR_LENGTH = 200;
export const ISBN_MAX_AUTHORS = 20;

export const ISBN_CANDIDATE_WEIGHTS = {
  isbnExact: 0.4,
  title: 0.35,
  authors: 0.15,
  year: 0.1,
} as const;
