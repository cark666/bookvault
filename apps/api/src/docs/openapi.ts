import {
  extendZodWithOpenApi,
  OpenApiGeneratorV31,
  OpenAPIRegistry,
} from '@asteasolutions/zod-to-openapi';
import { dbStatusSchema, healthStatusSchema } from '@bookvault/shared';
import { z } from 'zod';

extendZodWithOpenApi(z);

const registry = new OpenAPIRegistry();

const healthResponse = registry.register(
  'HealthResponse',
  z.object({ status: healthStatusSchema, db: dbStatusSchema }),
);

registry.registerPath({
  method: 'get',
  path: '/health',
  tags: ['Salud'],
  summary: 'Estado del servicio',
  description: 'Indica si la API está viva y si alcanza la base de datos.',
  responses: {
    200: {
      description: 'Servicio y base de datos operativos',
      content: { 'application/json': { schema: healthResponse } },
    },
    503: {
      description: 'Base de datos no disponible o demasiado lenta',
      content: { 'application/json': { schema: healthResponse } },
    },
  },
});

/**
 * Devuelve el documento OpenAPI 3.1 generado desde Zod. El tipo concreto lo define
 * `openapi3-ts`; se expone como `object` para no filtrar un tipo no portable y el
 * contrato lo comprueban los tests.
 */
export function buildOpenApiDocument(): object {
  return new OpenApiGeneratorV31(registry.definitions).generateDocument({
    openapi: '3.1.0',
    info: {
      title: 'BookVault API',
      version: '0.1.0',
      description: 'API de la biblioteca personal BookVault.',
    },
    servers: [{ url: 'http://localhost:4000' }],
  });
}
