import { describe, expect, it } from 'vitest';

import { healthResponseSchema } from './health.js';

describe('healthResponseSchema', () => {
  it('acepta el estado sano', () => {
    expect(healthResponseSchema.parse({ status: 'ok', db: 'up' })).toEqual({
      status: 'ok',
      db: 'up',
    });
  });

  it('acepta el estado degradado', () => {
    expect(healthResponseSchema.parse({ status: 'degraded', db: 'down' })).toEqual({
      status: 'degraded',
      db: 'down',
    });
  });

  it('rechaza "ok" con la base caída', () => {
    expect(healthResponseSchema.safeParse({ status: 'ok', db: 'down' }).success).toBe(false);
  });

  it('rechaza "degraded" con la base arriba', () => {
    expect(healthResponseSchema.safeParse({ status: 'degraded', db: 'up' }).success).toBe(false);
  });

  it('rechaza campos desconocidos', () => {
    const result = healthResponseSchema.safeParse({ status: 'ok', db: 'up', version: '1.0.0' });

    expect(result.success).toBe(false);
  });
});
