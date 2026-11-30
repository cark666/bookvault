import { z } from 'zod';

export const dbStatusSchema = z.enum(['up', 'down']);

export const healthStatusSchema = z.enum(['ok', 'degraded']);

export const healthResponseSchema = z
  .object({
    status: healthStatusSchema,
    db: dbStatusSchema,
  })
  .strict()
  .refine((value) => (value.status === 'ok') === (value.db === 'up'), {
    message: 'El estado "ok" exige la base de datos "up"; "degraded" exige "down"',
    path: ['status'],
  });

export type DbStatus = z.infer<typeof dbStatusSchema>;

export type HealthStatus = z.infer<typeof healthStatusSchema>;

export type HealthResponse = z.infer<typeof healthResponseSchema>;
