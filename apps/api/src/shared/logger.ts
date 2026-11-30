import pino, { type DestinationStream } from 'pino';

export const REDACT_PATHS = ['req.headers.authorization', 'req.headers.cookie'];

export function createLogger(level: string, destination?: DestinationStream) {
  return pino(
    {
      level,
      base: { service: 'bookvault-api' },
      redact: { paths: REDACT_PATHS, censor: '[redactado]' },
    },
    destination,
  );
}
