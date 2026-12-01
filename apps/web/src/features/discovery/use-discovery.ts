import type { DiscoverySearchQuery } from '@bookvault/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { discoveryKeys } from '../../lib/query-keys';
import { searchDiscovery } from './discovery.api';

/**
 * Búsqueda externa como consulta de TanStack Query. Con `null` no se hace
 * ninguna petición: la pantalla está en su estado inicial.
 */
export function useDiscoverySearch(query: DiscoverySearchQuery | null) {
  return useQuery({
    queryKey: discoveryKeys.search(query),
    queryFn: ({ signal }) => {
      if (!query) {
        throw new Error('Se requiere una búsqueda');
      }

      return searchDiscovery(query, { signal });
    },
    enabled: query !== null,
    placeholderData: keepPreviousData,
  });
}
