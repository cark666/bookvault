import type { BookListQuery } from '@bookvault/shared';

/**
 * Claves de TanStack Query. Centralizadas para invalidar sin literales
 * dispersos y sin arriesgar prefijos mal escritos.
 */
export const bookKeys = {
  all: ['books'] as const,
  lists: () => [...bookKeys.all, 'list'] as const,
  list: (query: BookListQuery) => [...bookKeys.lists(), query] as const,
  details: () => [...bookKeys.all, 'detail'] as const,
  detail: (id: string) => [...bookKeys.details(), id] as const,
} as const;

export type BookKeys = typeof bookKeys;
