import type { HealthResponse } from '@bookvault/shared';

export function resolveHealth(dbUp: boolean): HealthResponse {
  return dbUp ? { status: 'ok', db: 'up' } : { status: 'degraded', db: 'down' };
}
