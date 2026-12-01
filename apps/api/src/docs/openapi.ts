import {
  extendZodWithOpenApi,
  OpenApiGeneratorV31,
  OpenAPIRegistry,
} from '@asteasolutions/zod-to-openapi';
import {
  BOOK_DEFAULT_SORT,
  BOOK_ID_PATTERN,
  BOOK_MAX_SEARCH_LENGTH,
  BOOK_PAGE_DEFAULT,
  BOOK_PAGE_MAX,
  BOOK_SORT_VALUES,
  DISCOVERY_MAX_QUERY_LENGTH,
  DISCOVERY_PAGE_DEFAULT,
  DISCOVERY_PAGE_MAX,
  DISCOVERY_SEARCH_MODES,
  SAVED_VALIDATION_STATUSES,
  bookCreateRequestSchema,
  bookListResponseSchema,
  bookResponseEnvelopeSchema,
  bookUpdateRequestSchema,
  dbStatusSchema,
  discoverySearchResponseSchema,
  healthStatusSchema,
  isbnValidateRequestSchema,
  isbnValidateResponseSchema,
} from '@bookvault/shared';
import { z } from 'zod';

extendZodWithOpenApi(z);

const registry = new OpenAPIRegistry();

const healthResponse = registry.register(
  'HealthResponse',
  z.object({ status: healthStatusSchema, db: dbStatusSchema }),
);

const isbnValidateRequest = registry.register(
  'IsbnValidateRequest',
  isbnValidateRequestSchema,
);

const [
  isbnVerifiedSchema,
  isbnMismatchSchema,
  isbnNotFoundSchema,
  isbnNoIsbnSchema,
] = isbnValidateResponseSchema.options;

const isbnSuccessResponse = registry.register(
  'IsbnValidateSuccessResponse',
  z.union([isbnVerifiedSchema, isbnMismatchSchema, isbnNoIsbnSchema]),
);

const isbnNotFoundResponse = registry.register(
  'IsbnNotFoundResponse',
  isbnNotFoundSchema,
);

const isbnErrorResponse = registry.register(
  'IsbnErrorResponse',
  z.object({
    error: z.object({
      code: z.string().openapi({ example: 'invalid_isbn' }),
      message: z.string().openapi({ example: 'El ISBN no es válido' }),
      details: z.record(z.string(), z.unknown()).optional(),
    }),
  }),
);

const bookCreateRequest = registry.register(
  'BookCreateRequest',
  bookCreateRequestSchema,
);

const bookUpdateRequest = registry.register(
  'BookUpdateRequest',
  bookUpdateRequestSchema,
);

const bookResponse = registry.register(
  'BookResponse',
  bookResponseEnvelopeSchema,
);

const bookListResponse = registry.register(
  'BookListResponse',
  bookListResponseSchema,
);

const discoverySearchResponse = registry.register(
  'DiscoverySearchResponse',
  discoverySearchResponseSchema,
);

const discoveryErrorResponse = registry.register(
  'DiscoveryErrorResponse',
  z.object({
    error: z.object({
      code: z.string().openapi({ example: 'providers_unavailable' }),
      message: z.string().openapi({ example: 'Las fuentes de libros no están disponibles' }),
      details: z.record(z.string(), z.unknown()).optional(),
    }),
  }),
);

const bookErrorResponse = registry.register(
  'BookErrorResponse',
  z.object({
    error: z.object({
      code: z.string().openapi({ example: 'book_not_found' }),
      message: z.string().openapi({ example: 'El libro no existe' }),
      details: z.record(z.string(), z.unknown()).optional(),
    }),
  }),
);

const invalidJsonExample = {
  error: {
    code: 'invalid_json',
    message: 'El cuerpo de la petición no es un JSON válido',
  },
};

const bookIdParams = z.object({
  id: z
    .string()
    .regex(BOOK_ID_PATTERN)
    .openapi({
      param: { name: 'id', in: 'path' },
      description: 'Identificador del libro (ObjectId de 24 caracteres hexadecimales)',
      example: '65f2b1c3d4e5f60718293a4b',
    }),
});

const bookListQuery = z.object({
  page: z.coerce
    .number()
    .int()
    .min(1)
    .default(BOOK_PAGE_DEFAULT)
    .openapi({ description: 'Página solicitada (1 por defecto)' }),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(BOOK_PAGE_MAX)
    .default(BOOK_PAGE_DEFAULT)
    .openapi({ description: `Libros por página (máximo ${BOOK_PAGE_MAX})` }),
  q: z
    .string()
    .trim()
    .max(BOOK_MAX_SEARCH_LENGTH)
    .optional()
    .openapi({ description: 'Busca en título, autoría e ISBN sin acentos ni mayúsculas' }),
  status: z
    .enum(SAVED_VALIDATION_STATUSES)
    .optional()
    .openapi({ description: 'Filtra por estado de validación' }),
  sort: z
    .enum(BOOK_SORT_VALUES)
    .default(BOOK_DEFAULT_SORT)
    .openapi({ description: `Orden del listado (por defecto ${BOOK_DEFAULT_SORT})` }),
});

const discoverySearchQuery = z.object({
  q: z
    .string()
    .trim()
    .min(1)
    .max(DISCOVERY_MAX_QUERY_LENGTH)
    .openapi({
      description:
        'Texto de búsqueda: título, autoría o ISBN según el modo. Se recorta y no se consulta por pulsación.',
      example: 'el nombre de la rosa',
    }),
  by: z
    .enum(DISCOVERY_SEARCH_MODES)
    .default('title')
    .openapi({ description: 'Campo por el que se busca: título, autoría o ISBN' }),
  page: z.coerce
    .number()
    .int()
    .min(1)
    .default(1)
    .openapi({ description: 'Página del conjunto mezclado (1 por defecto)' }),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(DISCOVERY_PAGE_MAX)
    .default(DISCOVERY_PAGE_DEFAULT)
    .openapi({ description: `Resultados por página (máximo ${DISCOVERY_PAGE_MAX})` }),
});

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

registry.registerPath({
  method: 'post',
  path: '/api/isbn/validate',
  tags: ['ISBN'],
  summary: 'Valida un ISBN y lo compara con el registro',
  description:
    'Normaliza y comprueba el checksum del ISBN, consulta Open Library y Google Books como ' +
    'respaldo y compara el título y la autoría enviados. Estados posibles: `verified` ' +
    '(coincide), `mismatch` (hay diferencias informativas), `not_found` (ningún proveedor tiene ' +
    'el registro), `no_isbn` (se envía sin ISBN con un motivo) e `invalid_isbn` (formato o ' +
    'checksum incorrectos). `not_found` responde 404 con sus candidatos; un proveedor caído ' +
    'responde 503 y no se confunde con "no encontrado".',
  request: {
    body: {
      required: true,
      description:
        'El ISBN y `noIsbnReason` son excluyentes: si falta el ISBN, el motivo es obligatorio.',
      content: {
        'application/json': {
          schema: isbnValidateRequest,
          example: {
            isbn: '9780306406157',
            title: 'El nombre de la rosa',
            authors: ['Umberto Eco'],
            publishedYear: 1980,
            publisher: 'Bompiani',
          },
        },
      },
    },
  },
  responses: {
    200: {
      description:
        'Resultado guardable: `verified`, `mismatch` o `no_isbn`. En los dos primeros se ' +
        'devuelve el registro, las diferencias, hasta cinco candidatos y `checkedAt`.',
      content: {
        'application/json': {
          schema: isbnSuccessResponse,
          examples: {
            verified: {
              summary: 'Título y autoría coinciden',
              value: {
                status: 'verified',
                isbn13: '9780306406157',
                registryTitle: 'El nombre de la rosa',
                registryAuthors: ['Umberto Eco'],
                registrySynopsis: 'Un monasterio y un crimen.',
                differences: [],
                candidates: [],
                checkedAt: '2026-11-30T12:00:00.000Z',
              },
            },
            mismatch: {
              summary: 'Hay diferencias que el usuario decide conservar',
              value: {
                status: 'mismatch',
                isbn13: '9780306406157',
                registryTitle: 'El nombre de la rosa',
                registryAuthors: ['Umberto Eco'],
                registrySynopsis: 'Un monasterio y un crimen.',
                differences: [
                  {
                    field: 'title',
                    submitted: 'El nombre de la rosa (edición especial)',
                    registry: 'El nombre de la rosa',
                  },
                ],
                candidates: [],
                checkedAt: '2026-11-30T12:00:00.000Z',
              },
            },
            no_isbn: {
              summary: 'Libro sin ISBN con motivo declarado',
              value: {
                status: 'no_isbn',
                isSelfPublished: true,
                noIsbnReason: 'old',
              },
            },
          },
        },
      },
    },
    400: {
      description:
        'ISBN con formato o checksum inválidos (`invalid_isbn`), cuerpo que no cumple el ' +
        'contrato (`validation_error`) o JSON mal formado (`invalid_json`).',
      content: {
        'application/json': {
          schema: isbnErrorResponse,
          examples: {
            invalidJson: {
              summary: 'JSON mal formado',
              value: invalidJsonExample,
            },
            invalidIsbn: {
              summary: 'Checksum incorrecto',
              value: {
                error: { code: 'invalid_isbn', message: 'El ISBN no es válido' },
              },
            },
            validationError: {
              summary: 'Campo obligatorio ausente',
              value: {
                error: {
                  code: 'validation_error',
                  message: 'Datos inválidos',
                  details: {
                    issues: [{ path: 'title', message: 'Required' }],
                  },
                },
              },
            },
          },
        },
      },
    },
    404: {
      description:
        'ISBN válido sin registro exacto. Incluye hasta cinco candidatos de otras ediciones ' +
        'para que el usuario elija.',
      content: {
        'application/json': {
          schema: isbnNotFoundResponse,
          example: {
            status: 'not_found',
            isbn13: '9780306406157',
            candidates: [],
            checkedAt: '2026-11-30T12:00:00.000Z',
          },
        },
      },
    },
    429: {
      description: 'Se superó el cupo de validaciones (10 por minuto).',
      content: {
        'application/json': {
          schema: isbnErrorResponse,
          example: {
            error: { code: 'too_many_requests', message: 'Demasiadas peticiones' },
          },
        },
      },
    },
    503: {
      description:
        'Ningún proveedor completó la consulta (timeout, red, 5xx, 429 o respuesta ' +
        'ilegible). No es `not_found`: hay que reintentar.',
      content: {
        'application/json': {
          schema: isbnErrorResponse,
          example: {
            error: {
              code: 'providers_unavailable',
              message: 'Los proveedores de ISBN no están disponibles; inténtalo de nuevo',
            },
          },
        },
      },
    },
  },
});

const discoveryExample = {
  data: [
    {
      providers: ['open_library', 'google_books'],
      title: 'El nombre de la rosa',
      authors: ['Umberto Eco'],
      isbn13: '9780306406157',
      publishedYear: 1980,
      publisher: 'Bompiani',
      coverUrl: 'https://covers.openlibrary.org/b/id/123-M.jpg',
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

registry.registerPath({
  method: 'get',
  path: '/api/discovery/search',
  tags: ['Descubrimiento'],
  summary: 'Busca libros en fuentes externas',
  description:
    'Busca por título, autoría o ISBN en Open Library y Google Books. En título y autoría ' +
    'consulta ambas fuentes, mezcla y deduplica; en ISBN reutiliza la caché de validación. ' +
    'Una lista vacía es una respuesta correcta: `404` no se usa. `truncated` indica que hay más ' +
    'resultados en las fuentes que la ventana consultada y `degraded` que una fuente no respondió. ' +
    'El navegador nunca llama a los proveedores.',
  request: { query: discoverySearchQuery },
  responses: {
    200: {
      description:
        'Página de resultados combinados. Incluye `providers`, `alreadyInLibrary`, `truncated` y ' +
        '`degraded`. Puede ser una lista vacía.',
      content: {
        'application/json': {
          schema: discoverySearchResponse,
          example: discoveryExample,
        },
      },
    },
    400: {
      description:
        'Query inválida (`validation_error`) o ISBN con formato o checksum inválidos ' +
        '(`invalid_isbn`).',
      content: {
        'application/json': {
          schema: discoveryErrorResponse,
          examples: {
            validationError: {
              summary: 'Falta el texto de búsqueda',
              value: {
                error: {
                  code: 'validation_error',
                  message: 'Datos inválidos',
                  details: { issues: [{ path: 'q', message: 'Required' }] },
                },
              },
            },
            invalidIsbn: {
              summary: 'Checksum incorrecto en modo ISBN',
              value: {
                error: { code: 'invalid_isbn', message: 'El ISBN no es válido' },
              },
            },
          },
        },
      },
    },
    429: {
      description: 'Se superó el cupo de búsquedas externas (10 por minuto).',
      content: {
        'application/json': {
          schema: discoveryErrorResponse,
          example: {
            error: { code: 'too_many_requests', message: 'Demasiadas peticiones' },
          },
        },
      },
    },
    503: {
      description:
        'Ninguna de las fuentes completó la búsqueda (timeout, red, 5xx, 429 o respuesta ' +
        'ilegible). No es una lista vacía: hay que reintentar.',
      content: {
        'application/json': {
          schema: discoveryErrorResponse,
          example: {
            error: {
              code: 'providers_unavailable',
              message: 'Las fuentes de libros no están disponibles; inténtalo de nuevo',
            },
          },
        },
      },
    },
  },
});

const bookExample = {
  id: '65f2b1c3d4e5f60718293a4b',
  title: 'El nombre de la rosa',
  authors: ['Umberto Eco'],
  synopsis: 'Un monasterio y un crimen.',
  isbn13: '9780306406157',
  publishedYear: 1980,
  publisher: 'Bompiani',
  validation: {
    status: 'verified',
    checkedAt: '2026-11-30T12:00:00.000Z',
    registryTitle: 'El nombre de la rosa',
    registryAuthors: ['Umberto Eco'],
    registrySynopsis: 'Un monasterio y un crimen.',
    differences: [],
  },
  createdAt: '2026-11-30T12:00:00.000Z',
  updatedAt: '2026-11-30T12:00:00.000Z',
};

const bookSummaryExample = {
  id: bookExample.id,
  title: bookExample.title,
  authors: bookExample.authors,
  isbn13: bookExample.isbn13,
  publishedYear: bookExample.publishedYear,
  publisher: bookExample.publisher,
  validation: { status: 'verified' },
  createdAt: bookExample.createdAt,
  updatedAt: bookExample.updatedAt,
};

const bookNotFoundExample = {
  error: { code: 'book_not_found', message: 'El libro no existe' },
};

const isbnExistsExample = {
  error: { code: 'isbn_exists', message: 'Ya existe un libro con ese ISBN' },
};

registry.registerPath({
  method: 'post',
  path: '/api/books',
  tags: ['Libros'],
  summary: 'Da de alta un libro',
  description:
    'Con ISBN, el servidor normaliza, comprueba el checksum y valida contra Open Library y ' +
    'Google Books; el cliente nunca decide el estado. Sin ISBN, el motivo es obligatorio y el ' +
    'libro se guarda como `no_isbn`. El ISBN es único: un duplicado responde 409 y un fallo de ' +
    'todos los proveedores responde 503 sin guardar nada.',
  request: {
    body: {
      required: true,
      description:
        'ISBN y motivo de ausencia son excluyentes. La sinopsis es opcional y se puede tomar ' +
        'del registro.',
      content: {
        'application/json': {
          schema: bookCreateRequest,
          example: {
            title: 'El nombre de la rosa',
            authors: ['Umberto Eco'],
            isbn: '9780306406157',
            publishedYear: 1980,
            publisher: 'Bompiani',
          },
        },
      },
    },
  },
  responses: {
    201: {
      description: 'Libro creado con su validación calculada en el servidor',
      content: {
        'application/json': {
          schema: bookResponse,
          example: { data: bookExample },
        },
      },
    },
    400: {
      description:
        'Cuerpo inválido (`validation_error`), ISBN inválido (`invalid_isbn`) o JSON mal ' +
        'formado (`invalid_json`).',
      content: {
        'application/json': {
          schema: bookErrorResponse,
          examples: {
            invalidJson: {
              summary: 'JSON mal formado',
              value: invalidJsonExample,
            },
            validationError: {
              summary: 'ISBN y motivo a la vez',
              value: {
                error: {
                  code: 'validation_error',
                  message: 'Datos inválidos',
                  details: {
                    issues: [
                      { path: 'noIsbnReason', message: 'solo se indica cuando no hay ISBN' },
                    ],
                  },
                },
              },
            },
            invalidIsbn: {
              summary: 'Checksum incorrecto',
              value: { error: { code: 'invalid_isbn', message: 'El ISBN no es válido' } },
            },
          },
        },
      },
    },
    409: {
      description: 'Ya existe otro libro con el mismo `isbn13`',
      content: {
        'application/json': {
          schema: bookErrorResponse,
          example: isbnExistsExample,
        },
      },
    },
    429: {
      description: 'Se superó el límite global de 100 peticiones por minuto',
      content: {
        'application/json': {
          schema: bookErrorResponse,
          example: {
            error: { code: 'too_many_requests', message: 'Demasiadas peticiones' },
          },
        },
      },
    },
    503: {
      description:
        'Ningún proveedor completó la validación. No se guarda un estado provisional.',
      content: {
        'application/json': {
          schema: bookErrorResponse,
          example: {
            error: {
              code: 'providers_unavailable',
              message: 'Los proveedores de ISBN no están disponibles; inténtalo de nuevo',
            },
          },
        },
      },
    },
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/books',
  tags: ['Libros'],
  summary: 'Lista el catálogo con búsqueda, filtro y paginación',
  description:
    'Devuelve resúmenes de libro (sin sinopsis ni detalle del registro). La búsqueda ignora ' +
    'mayúsculas, acentos y puntuación y cubre título, autoría e ISBN. Sin orden explícito usa ' +
    'la fecha de alta descendente.',
  request: { query: bookListQuery },
  responses: {
    200: {
      description: 'Página de libros y metadatos de paginación',
      content: {
        'application/json': {
          schema: bookListResponse,
          example: {
            data: [bookSummaryExample],
            meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
          },
        },
      },
    },
    400: {
      description: 'Parámetro de query inválido o fuera de rango',
      content: {
        'application/json': {
          schema: bookErrorResponse,
          example: {
            error: {
              code: 'validation_error',
              message: 'Datos inválidos',
              details: { issues: [{ path: 'limit', message: 'Number must be less than or equal to 100' }] },
            },
          },
        },
      },
    },
    429: {
      description: 'Se superó el límite global de 100 peticiones por minuto',
      content: {
        'application/json': {
          schema: bookErrorResponse,
          example: {
            error: { code: 'too_many_requests', message: 'Demasiadas peticiones' },
          },
        },
      },
    },
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/books/{id}',
  tags: ['Libros'],
  summary: 'Devuelve la ficha completa de un libro',
  request: { params: bookIdParams },
  responses: {
    200: {
      description: 'Libro con su validación, registro y sinopsis',
      content: {
        'application/json': {
          schema: bookResponse,
          example: { data: bookExample },
        },
      },
    },
    400: {
      description: 'Identificador con formato inválido',
      content: {
        'application/json': {
          schema: bookErrorResponse,
          example: {
            error: {
              code: 'validation_error',
              message: 'Datos inválidos',
              details: { issues: [{ path: 'id', message: 'debe ser un identificador válido' }] },
            },
          },
        },
      },
    },
    404: {
      description: 'El libro no existe (`book_not_found`)',
      content: {
        'application/json': {
          schema: bookErrorResponse,
          example: bookNotFoundExample,
        },
      },
    },
    429: {
      description: 'Se superó el límite global de 100 peticiones por minuto',
      content: {
        'application/json': {
          schema: bookErrorResponse,
          example: {
            error: { code: 'too_many_requests', message: 'Demasiadas peticiones' },
          },
        },
      },
    },
  },
});

registry.registerPath({
  method: 'patch',
  path: '/api/books/{id}',
  tags: ['Libros'],
  summary: 'Edita parcialmente un libro',
  description:
    'Solo cambian los campos enviados y `null` vacía un opcional. Al cambiar el ISBN se ' +
    'revalida en el servidor y se descarta el registro anterior; si el ISBN sigue igual, un ' +
    'cambio de título o autoría recalcula el estado sin red. Quitar el ISBN exige motivo.',
  request: {
    params: bookIdParams,
    body: {
      required: true,
      description: 'Al menos un campo. `null` vacía; un campo ausente se conserva.',
      content: {
        'application/json': {
          schema: bookUpdateRequest,
          example: { title: 'El nombre de la rosa', synopsis: 'Un monasterio y un crimen.' },
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Libro actualizado',
      content: {
        'application/json': {
          schema: bookResponse,
          example: { data: bookExample },
        },
      },
    },
    400: {
      description: 'Cuerpo inválido o ISBN inválido; el JSON mal formado responde `invalid_json`',
      content: {
        'application/json': {
          schema: bookErrorResponse,
          examples: {
            invalidIsbn: {
              summary: 'Checksum incorrecto',
              value: { error: { code: 'invalid_isbn', message: 'El ISBN no es válido' } },
            },
            invalidJson: {
              summary: 'JSON mal formado',
              value: invalidJsonExample,
            },
          },
        },
      },
    },
    404: {
      description: 'El libro no existe (`book_not_found`)',
      content: {
        'application/json': {
          schema: bookErrorResponse,
          example: bookNotFoundExample,
        },
      },
    },
    409: {
      description: 'El ISBN ya pertenece a otro libro',
      content: {
        'application/json': {
          schema: bookErrorResponse,
          example: isbnExistsExample,
        },
      },
    },
    429: {
      description: 'Se superó el límite global de 100 peticiones por minuto',
      content: {
        'application/json': {
          schema: bookErrorResponse,
          example: {
            error: { code: 'too_many_requests', message: 'Demasiadas peticiones' },
          },
        },
      },
    },
    503: {
      description: 'Ningún proveedor pudo revalidar el nuevo ISBN; el libro no cambia',
      content: {
        'application/json': {
          schema: bookErrorResponse,
          example: {
            error: {
              code: 'providers_unavailable',
              message: 'Los proveedores de ISBN no están disponibles; inténtalo de nuevo',
            },
          },
        },
      },
    },
  },
});

registry.registerPath({
  method: 'delete',
  path: '/api/books/{id}',
  tags: ['Libros'],
  summary: 'Borra un libro de forma permanente',
  description:
    'El borrado libera el ISBN para volver a registrarlo. No modifica la caché de ISBN ni ' +
    'otros libros.',
  request: { params: bookIdParams },
  responses: {
    204: { description: 'Libro borrado; la respuesta no tiene cuerpo' },
    400: {
      description: 'Identificador con formato inválido',
      content: {
        'application/json': {
          schema: bookErrorResponse,
          example: {
            error: {
              code: 'validation_error',
              message: 'Datos inválidos',
              details: { issues: [{ path: 'id', message: 'debe ser un identificador válido' }] },
            },
          },
        },
      },
    },
    404: {
      description: 'El libro no existe (`book_not_found`)',
      content: {
        'application/json': {
          schema: bookErrorResponse,
          example: bookNotFoundExample,
        },
      },
    },
    429: {
      description: 'Se superó el límite global de 100 peticiones por minuto',
      content: {
        'application/json': {
          schema: bookErrorResponse,
          example: {
            error: { code: 'too_many_requests', message: 'Demasiadas peticiones' },
          },
        },
      },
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
