# 03 — API: módulo ISBN

El módulo ISBN es el corazón del proyecto. Resuelve una pregunta engañosa: «¿este ISBN existe y
coincide con lo que he escrito?». La respuesta nunca es una verdad absoluta: es una comprobación de
mejor esfuerzo contra dos fuentes públicas. Este capítulo explica la lógica pura de
`packages/shared/src/isbn`, la caché, los proveedores y el service que los coordina.

## 1. Qué es un ISBN y por qué tiene checksum

Un ISBN identifica una edición de un libro. Hay dos formatos:

- **ISBN-10**: 10 caracteres; el último puede ser `X` (vale 10).
- **ISBN-13**: 13 dígitos; empieza por `978` o `979` en los libros.

El último carácter es un **dígito de control**. Se calcula con los anteriores para detectar errores
de tecleo. Si alguien cambia un dígito, el checksum deja de cuadrar.

### ISBN-10: módulo 11

Se multiplica cada dígito por un peso descendente de 10 a 1 y se suma. La suma debe ser múltiplo de
11.

```ts
export function isValidIsbn10(value: string): boolean {
  const isbn = compact(value); // quita guiones/espacios y pasa la x a X

  if (!ISBN10_PATTERN.test(isbn)) return false;

  let sum = 0;
  for (let index = 0; index < isbn.length; index += 1) {
    const character = isbn.charAt(index);
    const digit = character === 'X' ? 10 : Number(character);
    sum += digit * (10 - index);
  }

  return sum % 11 === 0;
}
```

Ejemplo: `0-306-40615-2` → `0306406152`. La suma ponderada es múltiplo de 11, así que es válido.

### ISBN-13: módulo 10

Se multiplica alternando pesos 1 y 3, y la suma debe ser múltiplo de 10.

```ts
export function isValidIsbn13(value: string): boolean {
  const isbn = compact(value);

  if (!ISBN13_PATTERN.test(isbn)) return false;

  let sum = 0;
  for (let index = 0; index < isbn.length; index += 1) {
    const digit = Number(isbn.charAt(index));
    sum += digit * (index % 2 === 0 ? 1 : 3);
  }

  return sum % 10 === 0;
}
```

### Conversión de ISBN-10 a ISBN-13

Se antepone `978`, se toman los 9 primeros dígitos del ISBN-10 y se calcula un nuevo dígito de
control:

```ts
export function isbn10ToIsbn13(value: string): string | null {
  const isbn = compact(value);
  if (!isValidIsbn10(isbn)) return null;

  const firstTwelve = `978${isbn.slice(0, 9)}`;
  return `${firstTwelve}${calculateIsbn13CheckDigit(firstTwelve)}`;
}
```

`isbn13` es el identificador canónico del proyecto. Se guarda siempre normalizado.

## 2. `normalize.ts`: una sola puerta de entrada

```ts
export function normalizeIsbn(input: string): NormalizedIsbn | null {
  const isbn = compact(input);

  if (isbn.length === 10) {
    if (!isValidIsbn10(isbn)) return null;
    const isbn13 = isbn10ToIsbn13(isbn);
    return isbn13 ? { isbn10: isbn, isbn13, sourceFormat: 'isbn10' } : null;
  }

  if (isbn.length === 13) {
    if (!isValidIsbn13(isbn)) return null;
    return { isbn13: isbn, sourceFormat: 'isbn13' };
  }

  return null;
}
```

- Acepta guiones, espacios y `x` final.
- Rechaza prefijos (`ISBN ...`), otros separadores y checksums incorrectos.
- Conserva ceros a la izquierda porque todo se trata como texto.
- Devuelve `null` si no es válido; el service lo traduce a `invalid_isbn`.

## 3. Comparar datos: `compare.ts`

### Normalizar texto

```ts
export function normalizeText(value: string): string {
  return value
    .normalize('NFD')                 // separa acentos de las letras
    .replace(/[\u0300-\u036f]/g, '')  // elimina los acentos
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')      // puntuación → espacio
    .trim();
}
```

Así «Cien años de soledad» y «cien anos de soledad» se comparan igual.

### Similitud de títulos

Se usa la **distancia de Levenshtein**: el número mínimo de inserciones, borrados o sustituciones
para transformar una cadena en otra. Luego se convierte en un valor entre 0 y 1:

```
similitud = 1 − distancia / longitud_máxima
```

Un umbral (`ISBN_TITLE_SIMILARITY_THRESHOLD = 0.9`) decide si el título coincide. Un cambio pequeño
no invalida; una edición con otro título sí.

### Autoría

```ts
export function authorsMatch(a: string[], b: string[]): boolean {
  if (a.length === 0 || b.length === 0) return false;

  return a.some((authorA) => {
    const tokensA = authorTokens(authorA);
    return b.some((authorB) => {
      const tokensB = authorTokens(authorB);
      return tokensA.length === tokensB.length &&
        tokensA.every((token, index) => token === tokensB[index]);
    });
  });
}
```

Se comparan palabras ordenadas, así «Herbert, Frank» y «Frank Herbert» coinciden. Basta con que
coincida **una** autoría.

### Clasificación final

```ts
export function classifyRecord(
  submitted: SubmittedMetadata,
  registry: RegistryMetadata,
): Classification {
  const similarity = titleSimilarity(submitted.title, registry.title);
  const sameAuthors = authorsMatch(submitted.authors, registry.authors);
  const differences: IsbnDifference[] = [];

  if (similarity < ISBN_TITLE_SIMILARITY_THRESHOLD) {
    differences.push({
      field: 'title',
      submitted: submitted.title,
      registry: registry.title,
    });
  }

  if (!sameAuthors) {
    differences.push({
      field: 'authors',
      submitted: submitted.authors.join(', '),
      registry: registry.authors.join(', '),
    });
  }

  if (
    submitted.publishedYear !== undefined &&
    registry.publishedYear !== undefined &&
    submitted.publishedYear !== registry.publishedYear
  ) {
    differences.push({
      field: 'year',
      submitted: String(submitted.publishedYear),
      registry: String(registry.publishedYear),
    });
  }

  if (
    submitted.publisher !== undefined &&
    registry.publisher !== undefined &&
    normalizeText(submitted.publisher) !== normalizeText(registry.publisher)
  ) {
    differences.push({
      field: 'publisher',
      submitted: submitted.publisher,
      registry: registry.publisher,
    });
  }

  return {
    status:
      similarity >= ISBN_TITLE_SIMILARITY_THRESHOLD && sameAuthors ? 'verified' : 'mismatch',
    differences,
  };
}
```

Solo título y autoría deciden `verified`/`mismatch`. Año y editorial se muestran como diferencias
informativas: no convierten un libro en «no verificado» por sí solos.

## 4. Puntuar candidatos: `scoring.ts`

Cuando no hay coincidencia exacta, Google Books puede devolver varias ediciones. No se elige la
primera: se puntúan y se ordenan.

```ts
export function scoreCandidate(subject, candidate): number {
  const isbnExact = candidate.isbn13 === subject.isbn13 ? 1 : 0;
  const title = titleSimilarity(subject.title, candidate.title);
  const authors = authorsMatch(subject.authors, candidate.authors) ? 1 : 0;
  const year =
    subject.publishedYear !== undefined && candidate.publishedYear !== undefined
      ? Math.max(0, 1 - Math.abs(subject.publishedYear - candidate.publishedYear) / 10)
      : 0;

  return (
    ISBN_CANDIDATE_WEIGHTS.isbnExact * isbnExact +
    ISBN_CANDIDATE_WEIGHTS.title * title +
    ISBN_CANDIDATE_WEIGHTS.authors * authors +
    ISBN_CANDIDATE_WEIGHTS.year * year
  );
}
```

Pesos: ISBN exacto 0.4, título 0.35, autoría 0.15, año 0.1. Se deduplican por ISBN o por
título+autoría, se ordenan por puntuación y se recortan a cinco (`ISBN_MAX_CANDIDATES`).

## 5. Modelo y caché: `isbn.model.ts` + `isbn.repository.ts`

La colección `isbnLookups` guarda la respuesta de los proveedores para no repetir consultas durante
30 días.

```ts
export const isbnLookupSchema = new Schema<IsbnLookup>({
  isbn13: { type: String, required: true },
  source: { type: String, enum: ['open_library', 'google_books', 'both'], required: true },
  records: { type: [providerRecordSchema], required: true },
  rawPayload: { type: String, required: true },
  fetchedAt: { type: Date, required: true },
}, { collection: 'isbnLookups', versionKey: false });

isbnLookupSchema.index({ isbn13: 1 }, { unique: true });
isbnLookupSchema.index({ fetchedAt: 1 }, { expireAfterSeconds: ISBN_CACHE_TTL_SECONDS });
```

- **Índice único** por ISBN: una entrada por libro.
- **Índice TTL** sobre `fetchedAt`: Mongo borra entradas antiguas de forma asíncrona.
- El repository comprueba además la edad, porque el TTL no es instantáneo:

```ts
const ageMs = now.getTime() - document.fetchedAt.getTime();
if (ageMs < 0 || ageMs >= ISBN_CACHE_TTL_SECONDS * 1000) return null;
```

- `save` usa `updateOne(..., { upsert: true })`: crea o actualiza sin duplicar.
- El JSON crudo del proveedor se guarda en `rawPayload`; en `books` solo entran campos normalizados.

## 6. Proveedores: una interfaz común

```ts
export interface IsbnProvider {
  readonly name: 'open_library' | 'google_books';
  lookup(isbn13: string): Promise<ProviderResult>;
}

export interface ProviderResult {
  provider: ProviderName;
  records: ProviderRecord[];
  raw: unknown;
}
```

`ProviderError` lleva `provider`, `reason` (`timeout`, `network`, `http`, `parse`) y opcionalmente
`status`. No incluye URL, clave ni cuerpo de respuesta.

### `http.ts`: fetch seguro

```ts
response = await fetchImpl(url, {
  headers: { Accept: 'application/json', ...headers },
  redirect: 'error',
  signal: AbortSignal.timeout(timeoutMs),
});
```

- `redirect: 'error'`: no sigue redirecciones (evita SSRF).
- `AbortSignal.timeout`: corta la petición si el proveedor tarda.
- Cualquier fallo se traduce a `ProviderError` sin filtrar detalles.
- `response.json()` fallido → `parse`.
- `!response.ok` → `http` con el estado.

### Open Library

Es la fuente principal. Consulta una URL fija con el ISBN-13 y un `User-Agent` identificativo:

```
https://openlibrary.org/api/books?bibkeys=ISBN:9780306406157&format=json&jscmd=data
```

El JSON se valida con Zod (`openLibraryResponseSchema`). De cada entrada se extrae título, autoría,
año, editorial, portada `https` e ISBN. Si el registro exacto no trae sinopsis, se hace una segunda
petición **best-effort** a `https://openlibrary.org/isbn/{isbn}.json`; si falla, el registro se
devuelve igual.

### Google Books

Es el respaldo. Consulta:

```
https://www.googleapis.com/books/v1/volumes?q=isbn:9780306406157&maxResults=10
```

y añade `&key=` solo si hay `GOOGLE_BOOKS_API_KEY`. Devuelve todas las ediciones; el service las
puntúa. Nunca se autocompleta con la primera sin confirmación.

## 7. Service: orquestación y single-flight

### Validar sin ISBN

Si no hay ISBN y tampoco motivo, lanza `validation_error`. Si hay motivo, devuelve `no_isbn` con
`isSelfPublished: true`.

### Validar con ISBN

```ts
const normalized = normalizeIsbn(request.isbn);
if (!normalized) return { status: 'invalid_isbn' };

const { isbn13 } = normalized;
const checkedAt = now();
const cached = await cache.findFresh(isbn13, checkedAt);
if (cached) return buildResponse(request, isbn13, cached.records, checkedAt);

const records = await loadRecords(isbn13);
return buildResponse(request, isbn13, records, now());
```

### Consulta secuencial con respaldo

```ts
try {
  const result = await openLibrary.lookup(isbn13);
  sources.push('open_library');
  records.push(...result.records);
  openLibraryExact = result.records.some((record) => record.isbn13 === isbn13);
} catch (error) {
  if (!(error instanceof ProviderError)) throw error;
}

if (!openLibraryExact) {
  try {
    const result = await googleBooks.lookup(isbn13);
    sources.push('google_books');
    records.push(...result.records);
  } catch (error) {
    if (!(error instanceof ProviderError)) throw error;
  }
}

if (sources.length === 0) throw new ProvidersUnavailableError();
```

- Si Open Library ya tiene el ISBN exacto, no se gasta cuota de Google Books.
- Si un proveedor falla con `ProviderError`, se intenta el siguiente.
- Si **ninguno** responde, `providers_unavailable` → `503`; no se inventa `not_found`.
- Un error inesperado (no `ProviderError`) se propaga y acaba en `500`.

### Single-flight

```ts
const inFlight = new Map<string, Promise<ProviderRecord[]>>();

function loadRecords(isbn13: string): Promise<ProviderRecord[]> {
  const running = inFlight.get(isbn13);
  if (running) return running;

  const promise = (async () => {
    try {
      const cached = await cache.findFresh(isbn13, now());
      if (cached) return cached.records;

      const snapshot = await consultProviders(isbn13);
      await cache.save({
        isbn13,
        source: lookupSource(snapshot.sources),
        records: snapshot.records,
        rawPayload: JSON.stringify(snapshot.raw),
        fetchedAt: now(),
      });
      return snapshot.records;
    } finally {
      inFlight.delete(isbn13);
    }
  })();

  inFlight.set(isbn13, promise);
  return promise;
}
```

Si dos peticiones piden el mismo ISBN a la vez, comparten la misma promesa. Se consulta una vez y se
escribe la caché una vez. La comprobación de caché se repite dentro del vuelo por si otra petición
acabó de guardar.

## 8. Respuesta: `buildResponse`

```ts
const exactIndex = records.findIndex((record) => record.isbn13 === isbn13);
const candidates = rankCandidates(subject, records.filter((_, index) => index !== exactIndex));

if (exactIndex < 0) {
  return { status: 'not_found', isbn13, candidates, checkedAt: checkedAt.toISOString() };
}

const classification = classifyRecord(subject, exact);
return {
  status: classification.status,
  isbn13,
  registryTitle: exact.title,
  registryAuthors: [...exact.authors],
  ...(exact.synopsis ? { registrySynopsis: exact.synopsis } : {}),
  differences: classification.differences,
  candidates,
  checkedAt: checkedAt.toISOString(),
};
```

- El registro exacto se compara con **lo que envió el usuario**, no con lo que ya estaba guardado.
- Los candidatos son las demás ediciones, puntuadas.
- `checkedAt` es un instante UTC en ISO 8601.

## 9. Controller, ruta y rate limit

El controller traduce estados del service a HTTP:

```ts
if (result.status === 'invalid_isbn') {
  next(new AppError('invalid_isbn', 400, 'El ISBN no es válido'));
  return;
}

if (result.status === 'providers_unavailable') {
  next(
    new AppError(
      'providers_unavailable',
      503,
      'Los proveedores de ISBN no están disponibles; inténtalo de nuevo',
    ),
  );
  return;
}

res.status(result.status === 'not_found' ? 404 : 200).json(result);
```

- `verified`, `mismatch` y `no_isbn` → `200`.
- `not_found` → `404` con candidatos.
- `invalid_isbn` → `400`.
- `providers_unavailable` → `503`.

La ruta tiene un rate limit específico de **10 peticiones/minuto** porque cada llamada puede consumir
cuota de proveedores externos. Es más estricto que el global de 100/min.

## 10. Tests del módulo

| Archivo | Qué demuestra |
| --- | --- |
| `isbn.test.ts` (shared) | checksum ISBN-10/13, conversión y normalización |
| `compare.test.ts` (shared) | similitud, autoría y clasificación |
| `scoring.test.ts` (shared) | pesos, deduplicación y límite de cinco |
| `isbn.service.test.ts` | caché, respaldo, `503`, `invalid_isbn`, `no_isbn` |
| `open-library.test.ts` | parseo, sinopsis best-effort, portada https |
| `google-books.test.ts` | varias ediciones, año, editorial, key opcional |
| `http.test.ts` | timeout, red, HTTP, parse y redirecciones |
| `isbn.routes.test.ts` | 200/404/400/503 y rate limit |
| `isbn.repository.integration.test.ts` | TTL, upsert y lectura real |

## 11. Verificación manual

```bash
curl -s -X POST http://localhost:4000/api/isbn/validate \
  -H "Content-Type: application/json" \
  -d '{"isbn":"9780306406157","title":"El nombre de la rosa","authors":["Umberto Eco"]}'
```

Debe devolver `verified` o `mismatch`, nunca una llamada desde el navegador a Open Library.

Si los proveedores están caídos: `503 providers_unavailable`, no `404 not_found`.

## 12. Resumen

- El checksum es determinista y obligatorio.
- `isbn13` es el identificador canónico.
- La comparación es de mejor esfuerzo, con umbral de título y coincidencia de autoría.
- Los candidatos se puntúan; nunca se elige el primero sin confirmación.
- La caché reduce llamadas y el single-flight evita duplicados simultáneos.
- `not_found` y `providers_unavailable` son estados distintos y producen códigos HTTP distintos.
