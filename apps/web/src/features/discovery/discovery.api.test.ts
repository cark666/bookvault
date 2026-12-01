import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiError, INVALID_RESPONSE } from '../../lib/api-error';
import { httpJson } from '../../lib/http';
import { searchDiscovery } from './discovery.api';

vi.mock('../../lib/http', () => ({ httpJson: vi.fn() }));

const mockedHttp = vi.mocked(httpJson);

const response = {
  data: [
    {
      providers: ['open_library', 'google_books'],
      title: 'El nombre de la rosa',
      authors: ['Umberto Eco'],
      isbn13: '9788426418197',
      publishedYear: 2010,
      publisher: 'LUMEN',
      alreadyInLibrary: false,
    },
  ],
  meta: {
    page: 1,
    limit: 10,
    total: 1,
    totalPages: 1,
    truncated: false,
    degraded: false,
  },
};

afterEach(() => {
  mockedHttp.mockReset();
});

describe('searchDiscovery', () => {
  it('serializa la consulta y valida la respuesta', async () => {
    mockedHttp.mockResolvedValue(response);
    const signal = new AbortController().signal;

    await expect(
      searchDiscovery(
        { q: 'el nombre', by: 'title', page: 2, limit: 10 },
        { signal },
      ),
    ).resolves.toEqual(response);

    expect(mockedHttp).toHaveBeenCalledWith(
      '/api/discovery/search?q=el+nombre&by=title&page=2&limit=10',
      { signal },
    );
  });

  it('trata una respuesta fuera de contrato como error genérico', async () => {
    mockedHttp.mockResolvedValue({ data: 'no es una lista' });

    await expect(
      searchDiscovery({ q: 'eco', by: 'author', page: 1, limit: 10 }),
    ).rejects.toMatchObject({ code: INVALID_RESPONSE });
  });

  it('propaga el error HTTP sin envolverlo', async () => {
    mockedHttp.mockRejectedValue(new ApiError('providers_unavailable', 503));

    await expect(
      searchDiscovery({ q: 'eco', by: 'author', page: 1, limit: 10 }),
    ).rejects.toMatchObject({ code: 'providers_unavailable', status: 503 });
  });
});
