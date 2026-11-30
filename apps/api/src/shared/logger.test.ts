import { Writable } from 'node:stream';

import { describe, expect, it } from 'vitest';

import { createLogger } from './logger.js';

function captureLogger() {
  const lines: string[] = [];
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      lines.push(String(chunk));
      callback();
    },
  });

  return { logger: createLogger('info', stream), lines };
}

describe('createLogger', () => {
  it('redacta la cabecera de autorización', () => {
    const { logger, lines } = captureLogger();

    logger.info({ req: { headers: { authorization: 'Bearer token-secreto' } } }, 'petición');

    expect(lines.join('')).toContain('[redactado]');
    expect(lines.join('')).not.toContain('token-secreto');
  });
});
