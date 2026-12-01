# 04 — API: libros y OpenAPI

Este capítulo explica el CRUD del catálogo y la documentación que se genera a partir de Zod. La idea
central es que **el contrato se escribe una vez** y se reutiliza en la API, la web y OpenAPI.

## 1. Contrato compartido: `packages/shared/src/schemas/books.ts`

### Modelo público

```ts
export const bookSchema = z.object({
  id: z.string().regex(BOOK_ID_PATTERN),
  title: z.string().trim().min(1).max(BOOK_MAX_TITLE_LENGTH),
  authors: z.array(authorSchema).max(BOOK_MAX_AUTHORS),
  synopsis: synopsisSchema.optional(),
  isbn13: isbn13Schema.optional(),
  publishedYear: yearSchema.optional(),
  publisher: publisherSchema.optional(),
  coverUrl: httpsUrlSchema.optional(),
  validation: bookValidationSchema,
  isSelfPublished: z.boolean().optional(),
  noIsbnReason: noIsbnReasonSchema.optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
}).strict();
```

`validation` es una **unión discriminada**:

```ts
export const bookValidationSchema = z.union([
  matchValidationSchema('verified'),
  matchValidationSchema('mismatch'),
  lookupValidationSchema('not_found'),
  lookupValidationSchema('no_isbn'),
]);
```

`verified` y `mismatch` exigen `registryTitle`, `registryAuthors` y `differences`; `not_found` y
`no_isbn` solo exigen `checkedAt`. Al mirar `status`, TypeScript sabe qué campos existen.

### Alta

```ts
export const bookCreateRequestSchema = z.object({
  title: z.string().trim().min(1).max(300),
  authors: z.array(authorSchema).max(20).default([]),
  synopsis: synopsisInputSchema.optional(), // '' → undefined
  isbn: isbnInputSchema.optional(),         // '' → undefined
  publishedYear: yearSchema.optional(),
  publisher: z.string().trim().max(200).optional(),
  coverUrl: httpsUrlSchema.optional(),
  noIsbnReason: noIsbnReasonSchema.optional(),
})
.strict()
.superRefine((value, context) => {
  if (!value.isbn && !value.noIsbnReason) {
    context.addIssue({ code: 'custom', path: ['noIsbnReason'], message: 'es obligatorio cuando no hay ISBN' });
  }
  if (value.isbn && value.noIsbnReason) {
    context.addIssue({ code: 'custom', path: ['noIsbnReason'], message: 'solo se indica cuando no hay ISBN' });
  }
});
```

- `.strict()` impide campos extra. Un cliente no puede colar `ownerId` ni `validation`.
- `.superRefine()` expresa reglas entre campos: ISBN y motivo son excluyentes.
- `''` se transforma en `undefined` para que un input vacío no se guarde como cadena vacía.

### Edición parcial

`bookUpdateRequestSchema` añade `null` para vaciar opcionales:

```ts
synopsis: z.string().max(20000).nullable().transform((value) => (value === '' ? null : value)).optional(),
isbn: z.string().max(32).nullable().transform((value) => (value === '' ? null : value)).optional(),
```

Reglas adicionales:

- Debe haber al menos un campo (`Object.keys(value).length === 0` → error).
- `isbn: null` exige `noIsbnReason`.
- `noIsbnReason` solo se admite si se quita el ISBN.

### Listado

```ts
export const bookListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(100).optional(),
  status: savedValidationStatusSchema.optional(),
  sort: z.enum(BOOK_SORT_VALUES).default('created_desc'),
}).strict();
```

`z.coerce` convierte la query (siempre texto) a número. `limit` tiene máximo para evitar consultas
abusivas.

## 2. Constantes: una sola fuente de verdad

`packages/shared/src/constants/books.ts` define página por defecto/máxima, longitudes, orden y
estados. La web y la API importan los mismos valores. Si mañana cambia el máximo de sinopsis a 5000,
se cambia ahí y ambos lados lo respetan.

## 3. Modelo: `books.model.ts`

```ts
export const bookDocumentSchema = new Schema<Book>({
  title: { type: String, required: true },
  authors: { type: [String], required: true },
  synopsis: { type: String },
  isbn13: { type: String },
  publishedYear: { type: Number },
  publisher: { type: String },
  coverUrl: { type: String },
  searchText: { type: String, required: true },
  validation: { type: validationSchema, required: true },
  isSelfPublished: { type: Boolean },
  noIsbnReason: { type: String, enum: NO_ISBN_REASONS },
}, { collection: 'books', timestamps: true, versionKey: false });
```

Qué significa cada decisión:

- `searchText`: campo derivado con título, autoría e ISBN normalizados. Se usa para buscar sin
  acentos y sin depender de índices de texto de Mongo.
- `timestamps: true`: Mongoose añade `createdAt` y `updatedAt`.
- `versionKey: false`: no se guarda `__v`.
- `validation` es un subdocumento sin `_id`.

### Índices

```ts
bookDocumentSchema.index(
  { isbn13: 1 },
  { unique: true, partialFilterExpression: { isbn13: { $type: 'string' } } },
);
bookDocumentSchema.index({ createdAt: -1, _id: -1 });
bookDocumentSchema.index({ 'validation.status': 1, createdAt: -1 });
```

- **Único parcial** de `isbn13`: solo exige unicidad a documentos que tienen ISBN. Varios libros sin
  ISBN pueden convivir.
- Al quitar un ISBN se usa `$unset`, no `null`: un `null` ocuparía el índice y rompería la regla.
- Índices de orden y de filtro por estado para el listado.

## 4. Repositorio: `books.repository.ts`

El repositorio es el **único** que toca Mongoose. Convierte documentos a un tipo interno
`BookRecord` y devuelve errores de dominio.

### Crear y detectar duplicados

```ts
async create(input: BookWriteInput): Promise<BookRecord> {
  try {
    const created = await model.create(input);
    return toRecord(created);
  } catch (error) {
    throw isDuplicateKey(error) ? new DuplicateIsbnError() : error;
  }
}
```

Mongo devuelve el código `11000` cuando se viola un índice único. El repositorio lo traduce a
`DuplicateIsbnError` para que el service no conozca detalles del driver.

### Buscar por id e ISBN

```ts
async findById(id: string): Promise<BookRecord | null> {
  const document = await model.findById(id).lean().exec();
  return document ? toRecord(document) : null;
}

async findByIsbn(isbn13: string, excludeId?: string): Promise<BookRecord | null> {
  const filter: FilterQuery<Book> = { isbn13 };
  if (excludeId) filter._id = { $ne: new Types.ObjectId(excludeId) };
  const document = await model.findOne(filter).lean().exec();
  return document ? toRecord(document) : null;
}
```

`excludeId` permite comprobar duplicados al editar sin chocar con el propio libro.

### Filtro de búsqueda

```ts
function buildFilter(query: BookPageQuery): FilterQuery<Book> {
  const filter: FilterQuery<Book> = {};
  const term = query.q ? normalizeSearchText(query.q) : '';

  if (term) {
    const terms = term.split(' ').filter(Boolean);
    if (terms.length === 1) {
      filter.searchText = { $regex: escapeRegex(terms[0] ?? '') };
    } else {
      filter.$and = terms.map((value) => ({
        searchText: { $regex: escapeRegex(value) },
      }));
    }
  }

  if (query.status) filter['validation.status'] = query.status;
  return filter;
}
```

- Todas las palabras deben aparecer, en cualquier orden y campo: `$and` de expresiones.
- `escapeRegex` evita que un carácter como `.` se interprete como regex.
- La búsqueda se hace sobre `searchText`, que ya está normalizado.

### Paginación y orden

```ts
const find = model
  .find(filter)
  .sort(SORTS[query.sort])
  .skip((query.page - 1) * query.limit)
  .limit(query.limit);

if (query.sort === 'title_asc' || query.sort === 'title_desc') {
  find.collation({ locale: 'es', strength: 2 });
}

const [documents, total] = await Promise.all([find.lean().exec(), model.countDocuments(filter)]);
```

- `skip`/`limit` implementan la página.
- `countDocuments` da el total para los metadatos.
- `collation` permite ordenar títulos con reglas españolas.
- `Promise.all` ejecuta ambas consultas en paralelo.

### Actualizar con `$set` y `$unset`

```ts
const update: UpdateQuery<Book> = { $set: input.set };
if (input.unset?.length) {
  update.$unset = Object.fromEntries(input.unset.map((field) => [field, 1]));
}
const document = await model.findByIdAndUpdate(id, update, { new: true, runValidators: true }).lean();
```

`new: true` devuelve el documento actualizado. `runValidators` aplica el esquema. `$unset` elimina
el campo en vez de dejarlo a `null`.

## 5. Service: reglas de negocio

`createBooksService` recibe el repositorio y el servicio ISBN. No conoce Mongoose.

### Alta

```ts
const title = sanitizePlainText(request.title);
if (title === '') throw validationError('El título no puede quedar vacío');

const authors = cleanAuthors(request.authors);
const publisher = cleanOptional(request.publisher);
const synopsis = normalizeSynopsisText(request.synopsis);
```

Luego:

- Si hay ISBN: normaliza, comprueba duplicado y llama a `isbnService.validate`.
- Si no hay ISBN: exige motivo, guarda `no_isbn`, `isSelfPublished: true` y el motivo.
- Si la validación es `verified`/`mismatch` y el usuario no escribió sinopsis, usa la del registro.
- Construye `searchText` con `buildBookSearchText`.
- Guarda y traduce `DuplicateIsbnError` a `409 isbn_exists`.

### Listado

```ts
const result = await repository.findPage({ page, limit, q, status, sort });
return {
  data: result.items.map(toBookSummary),
  meta: buildPaginationMeta(result.total, query.page, query.limit),
};
```

`toBookSummary` recorta sinopsis y detalle del registro: el listado solo necesita lo justo.

### Ficha

```ts
const record = await repository.findById(id);
if (!record) throw new AppError('book_not_found', 404, 'El libro no existe');
return toBook(record);
```

`toBook` convierte fechas `Date` a ISO 8601 y elimina `searchText`.

### Edición: la parte más delicada

```ts
const title = request.title !== undefined ? sanitizePlainText(request.title) : current.title;
const authors = request.authors !== undefined ? cleanAuthors(request.authors) : [...current.authors];

const isbnProvided = hasKey(request, 'isbn');
let nextIsbn = current.isbn13;
let removedIsbn = false;

if (isbnProvided) {
  if (request.isbn === null) {
    removedIsbn = current.isbn13 !== undefined;
    nextIsbn = undefined;
  } else if (request.isbn !== undefined) {
    const normalized = normalizeIsbn(request.isbn);
    if (!normalized) throw invalidIsbnError();
    nextIsbn = normalized.isbn13;
  }
}
```

Casos:

1. **Quitar ISBN**: exige motivo, pasa a `no_isbn`, limpia registro y marca `isSelfPublished`.
2. **Cambiar ISBN**: comprueba duplicado, revalida en el servidor, descarta registro anterior y usa
   la sinopsis nueva si el usuario no escribió una.
3. **Mismo ISBN y cambio de título/autoría**: recalcula `verified`/`mismatch` **sin red**, usando
   `recalculateValidation` y conservando `checkedAt`.
4. **Solo cambios de campos opcionales**: `null` vacía; un campo ausente se conserva.

El service construye `set` y `unset` y llama al repositorio una sola vez.

### Borrado

```ts
const deleted = await repository.delete(id);
if (!deleted) throw new AppError('book_not_found', 404, 'El libro no existe');
```

El borrado es permanente y libera el ISBN para otro libro.

## 6. Controller y rutas

El controller solo traduce:

```ts
create: async (req, res, next) => {
  try {
    const book = await service.create(req.body as BookCreateRequest);
    res.status(201).json({ data: book });
  } catch (error) { next(error); }
},
list: async (_req, res, next) => {
  try {
    const result = await service.list(validatedQuery<BookListQuery>(res));
    res.status(200).json(result);
  } catch (error) { next(error); }
},
```

Las rutas aplican validación antes del controller:

```ts
router.post('/', validateBody(bookCreateRequestSchema), controller.create);
router.get('/', validateQuery(bookListQuerySchema), controller.list);
router.get('/:id', validateParams(bookIdParamSchema), controller.findById);
router.patch('/:id', validateParams(bookIdParamSchema), validateBody(bookUpdateRequestSchema), controller.update);
router.delete('/:id', validateParams(bookIdParamSchema), controller.remove);
```

Orden de una escritura: params → body → controller → service → repository → Mongo.

## 7. OpenAPI: documentación generada

`apps/api/src/docs/openapi.ts` usa `@asteasolutions/zod-to-openapi`:

```ts
extendZodWithOpenApi(z);
const registry = new OpenAPIRegistry();

const bookCreateRequest = registry.register('BookCreateRequest', bookCreateRequestSchema);
const bookResponse = registry.register('BookResponse', bookResponseEnvelopeSchema);

registry.registerPath({
  method: 'post',
  path: '/api/books',
  tags: ['Libros'],
  summary: 'Da de alta un libro',
  request: {
    body: {
      required: true,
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
      description: 'Cuerpo inválido, ISBN inválido o JSON mal formado',
      content: {
        'application/json': {
          schema: bookErrorResponse,
          examples: {
            validationError: { value: { error: { code: 'validation_error', message: 'Datos inválidos' } } },
            invalidIsbn: { value: { error: { code: 'invalid_isbn', message: 'El ISBN no es válido' } } },
            invalidJson: { value: invalidJsonExample },
          },
        },
      },
    },
    409: {
      description: 'Ya existe otro libro con el mismo isbn13',
      content: { 'application/json': { schema: bookErrorResponse, example: isbnExistsExample } },
    },
    429: {
      description: 'Se superó el límite global de 100 peticiones por minuto',
      content: {
        'application/json': {
          schema: bookErrorResponse,
          example: { error: { code: 'too_many_requests', message: 'Demasiadas peticiones' } },
        },
      },
    },
    503: {
      description: 'Ningún proveedor completó la validación; no se guarda nada',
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
```

- No se escriben esquemas OpenAPI a mano: se derivan de Zod.
- Cada ruta documenta éxito y errores posibles (`400`, `404`, `409`, `429`, `503`).
- Los ejemplos son reales y sin datos personales.
- `Swagger UI` se sirve en `/docs` y el JSON en `/openapi.json` solo en desarrollo/test.
- La spec 005 añadió el ejemplo `invalidJson` en las rutas con cuerpo.
- `openapi:export` genera el archivo para producción.

## 8. Seguridad del catálogo

- **A01**: no hay autorización porque hay una sola biblioteca; no se aceptan ids del cliente sin
  validar.
- **A03**: Zod valida params, query y body; las consultas usan filtros parametrizados.
- **A04**: `limit` máximo de 100, body de 100 kb y rate limit global.
- **A05**: helmet, CORS y Swagger fuera de producción.
- **A09**: los errores no incluyen documentos de Mongo ni trazas.
- **XSS**: el texto se limpia con `sanitizePlainText`; la UI nunca interpreta HTML.

## 9. Tests

| Archivo | Qué cubre |
| --- | --- |
| `books.service.test.ts` | alta, listado, ficha, PATCH, borrado, estados y errores |
| `books.routes.test.ts` | 201/200/204, 400, 404, 409 y validación |
| `books.repository.integration.test.ts` | Mongo real: búsqueda, orden, índices, `$unset` y duplicados |
| `openapi.test.ts` | documento válido, rutas y respuestas documentadas |
| `security.test.ts` | 413, 429, JSON roto y cabeceras |

## 10. Verificación manual

```bash
# Alta con ISBN
curl -s -X POST http://localhost:4000/api/books \
  -H "Content-Type: application/json" \
  -d '{"title":"El nombre de la rosa","authors":["Umberto Eco"],"isbn":"9780306406157"}'

# Listado
curl -s "http://localhost:4000/api/books?page=1&limit=20&sort=created_desc"

# Ficha
curl -s http://localhost:4000/api/books/<id>

# PATCH
curl -s -X PATCH http://localhost:4000/api/books/<id> \
  -H "Content-Type: application/json" \
  -d '{"title":"El nombre de la rosa (edición especial)"}'

# Borrado
curl -i -X DELETE http://localhost:4000/api/books/<id>
```

Comprueba en MongoDB que `validation.status` es el esperado, que `searchText` existe y que al
quitar el ISBN el campo desaparece (no queda `null`).

## 11. Resumen

- El contrato Zod es la fuente de verdad.
- El modelo guarda datos normalizados y un `searchText` derivado.
- El repositorio es el único que habla con Mongo.
- El service decide validación, sinopsis, unicidad y transiciones de ISBN.
- OpenAPI se genera; no se duplica a mano.
- El listado devuelve resúmenes; la ficha devuelve el libro completo.
