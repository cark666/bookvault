import { describe, expect, it } from 'vitest';

import { createDbCheck } from './db.js';

describe('createDbCheck', () => {
  it('devuelve true cuando el ping responde', async () => {
    const check = createDbCheck(50, () => Promise.resolve({ ok: 1 }));

    await expect(check()).resolves.toBe(true);
  });

  it('devuelve false cuando el ping rechaza', async () => {
    const check = createDbCheck(50, () => Promise.reject(new Error('caída')));

    await expect(check()).resolves.toBe(false);
  });

  it('devuelve false cuando el ping supera el timeout', async () => {
    const check = createDbCheck(20, () => new Promise(() => undefined));

    await expect(check()).resolves.toBe(false);
  });
});
