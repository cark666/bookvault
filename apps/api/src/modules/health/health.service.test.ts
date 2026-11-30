import { describe, expect, it } from 'vitest';

import { resolveHealth } from './health.service.js';

describe('resolveHealth', () => {
  it('responde sano con la base arriba', () => {
    expect(resolveHealth(true)).toEqual({ status: 'ok', db: 'up' });
  });

  it('responde degradado con la base caída', () => {
    expect(resolveHealth(false)).toEqual({ status: 'degraded', db: 'down' });
  });
});
