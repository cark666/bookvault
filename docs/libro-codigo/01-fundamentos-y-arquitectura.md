# 01 — Fundamentos y arquitectura

Antes de leer un archivo concreto conviene tener un mapa mental del stack y de las reglas de
arquitectura. Este capítulo construye ese mapa desde cero y lo conecta con el código real.

## 1. Qué problema resuelve BookVault

BookVault guarda una biblioteca personal de libros. Cada libro puede tener un ISBN, y el sistema
comprueba ese ISBN contra registros públicos (Open Library y Google Books) para marcarlo como:

- `verified`: el registro coincide con los datos escritos;
- `mismatch`: hay diferencias que la persona decide conservar;
- `not_found`: el ISBN es válido pero no se encontró un registro exacto;
- `no_isbn`: el libro no tiene ISBN y se declaró el motivo;
- `invalid_isbn`: el número no supera el checksum y no se puede guardar.

La aplicación tiene dos mitades:

- **API** (`apps/api`): valida, consulta proveedores, guarda en MongoDB y documenta el contrato.
- **Web** (`apps/web`): interfaz React que consume la API. Nunca llama a los proveedores.

Ambas comparten **un solo contrato** en `packages/shared`. Esa es la decisión estructural más
importante del proyecto: si un dato cambia, cambia primero en `shared`, luego en OpenAPI, luego en
la API y por último en la web.

## 2. HTTP y REST en tres minutos

HTTP es un protocolo de petición/respuesta:

```
Cliente ── petición (método, URL, cabeceras, cuerpo) ──▶ Servidor
Cliente ◀─ respuesta (código, cabeceras, cuerpo) ─────── Servidor
```

- **Método**: qué se quiere hacer. `GET` lee, `POST` crea, `PATCH` modifica parcialmente, `DELETE`
  borra.
- **URL**: identifica el recurso. `/api/books/65f...` es un libro concreto.
- **Código de estado**: resultado. `200` correcto, `201` creado, `204` sin contenido, `400`
  petición inválida, `404` no existe, `409` conflicto, `429` demasiadas peticiones, `503` servicio
  no disponible.
- **Cuerpo**: datos. Normalmente JSON (`{ "title": "Dune" }`).

REST es un estilo que organiza la API alrededor de recursos y métodos. BookVault lo usa de forma
pragmática: cinco operaciones sobre `/api/books` y una validación en `/api/isbn/validate`.

## 3. TypeScript estricto

TypeScript es JavaScript con tipos. Un tipo describe la forma de un dato:

```ts
type Book = {
  id: string;
  title: string;
  authors: string[];
  isbn13?: string; // la interrogación significa "puede no existir"
};
```

El proyecto activa `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride` y
`noFallthroughCasesInSwitch`. En la práctica:

- `any` está prohibido: si un dato es desconocido se usa `unknown` y se valida.
- Un array puede devolver `undefined` al indexar (`array[0]`), así que se comprueba.
- Las uniones discriminadas se usan para modelar estados:

```ts
type Result =
  | { status: 'verified'; registryTitle: string }
  | { status: 'not_found' };
```

Aquí `status` es el **discriminante**: al compararlo, TypeScript sabe qué campos existen.

## 4. Zod: validar datos que vienen de fuera

Zod es una librería de validación. Se declara un esquema y se comprueba un valor:

```ts
const bookSchema = z.object({
  title: z.string().min(1),
  authors: z.array(z.string()),
});

const result = bookSchema.safeParse(payload);

if (!result.success) {
  // result.error.issues contiene ruta y mensaje
} else {
  // result.data tiene el tipo inferido
}
```

Conceptos clave que aparecen en el proyecto:

- `z.infer<typeof schema>`: convierte el esquema en un tipo TypeScript.
- `z.input` y `z.output`: tipos antes y después de transformaciones (por ejemplo, un `string` que
  se convierte en número).
- `.strict()`: rechaza campos desconocidos. Evita que un cliente cuele datos.
- `.superRefine()`: reglas que dependen de varios campos, como «ISBN y motivo son excluyentes».
- `.transform()`: normaliza un valor, por ejemplo `''` → `undefined`.
- `safeParse` no lanza: devuelve un resultado que se puede manejar.

## 5. React 19: componentes, estado y hooks

React construye interfaces con **componentes**: funciones que devuelven JSX (una mezcla de HTML y
JavaScript).

```tsx
function Counter() {
  const [count, setCount] = useState(0);
  return <button onClick={() => setCount(count + 1)}>{count}</button>;
}
```

- `useState` guarda estado local. Cambiarlo vuelve a renderizar.
- `useEffect` ejecuta efectos secundarios (suscripciones, foco, título del documento) después del
  render.
- `useRef` guarda un valor mutable que **no** provoca render. Se usa para el DOM o para banderas
  síncronas.
- Las props son la entrada del componente; los hijos (`children`) permiten componer.
- React 19 permite pasar `ref` como una prop normal; por eso `Button`, `Input` y `Textarea` la
  declaran sin `forwardRef`.

En BookVault hay dos estados que no se mezclan:

1. **Estado de servidor**: libros y fichas. Vive en TanStack Query.
2. **Estado de formulario**: lo que la persona escribe. Vive en react-hook-form.

## 6. TanStack Query 5: caché de servidor

TanStack Query evita repetir peticiones y mantiene la interfaz coherente.

```ts
const query = useQuery({
  queryKey: ['books', 'detail', id],
  queryFn: () => getBook(id),
  enabled: id !== null,
});
```

- `queryKey`: identidad de la consulta en la caché.
- `queryFn`: función que obtiene los datos.
- `enabled`: permite no ejecutar la consulta hasta que haya un id válido.
- `placeholderData: keepPreviousData`: al paginar, muestra la página anterior mientras llega la
  nueva, sin parpadeo.
- Las **mutaciones** (`useMutation`) escriben. Al terminar, invalidan las claves afectadas para que
  las consultas se refresquen.

## 7. Express 5: servidor y middleware

Express es un framework HTTP para Node. Una **ruta** asocia método + URL con una función:

```ts
router.get('/:id', validateParams(schema), controller.findById);
```

Un **middleware** es una función `(req, res, next)` que se ejecuta en cadena. Puede:

- leer o modificar la petición;
- responder y cortar la cadena;
- llamar a `next()` para seguir;
- llamar a `next(error)` para saltar al manejador de errores.

El orden importa. En `app.ts` se aplican, en este orden: helmet, CORS, rate limit, parser JSON,
rutas, documentación y manejador de errores. Express 5 además propaga las promesas rechazadas al
manejador de errores, pero los controladores usan `try/catch` explícito para no depender solo de
esa característica.

## 8. Mongoose 8: modelos y documentos

MongoDB guarda documentos JSON. Mongoose añade esquemas, validación y consultas tipadas.

```ts
const bookSchema = new Schema({
  title: { type: String, required: true },
  isbn13: { type: String },
});

const BookModel = model('Book', bookSchema);
```

- **Modelo**: representación de una colección (`books`).
- **Documento**: un registro de esa colección.
- **Índice**: estructura que acelera búsquedas y puede imponer unicidad.
- **`.lean()`**: devuelve objetos planos en vez de documentos Mongoose; más rápido para lectura.
- **`$set` / `$unset`**: actualizan o eliminan campos sin reemplazar el documento entero.

## 9. Capas y dirección de dependencias

La API sigue una dirección única:

```
routes → controller → service → repository → model
```

| Capa | Responsabilidad | No debe |
| --- | --- | --- |
| `routes` | declarar URL, middleware y validación | contener reglas de negocio |
| `controller` | traducir HTTP ↔ service | tocar Mongoose |
| `service` | reglas de negocio y decisiones | conocer el driver de Mongo |
| `repository` | consultas a Mongo | decidir estados de negocio |
| `model` | esquema e índices | contener lógica de aplicación |

La web sigue una dirección equivalente:

```
router → página → hook/consulta → api → http
```

`http.ts` es la única salida de red. Ningún componente llama a `fetch` directamente.

## 10. Flujo completo de una petición

### Alta de un libro

```
Formulario web
  └─ POST /api/books (Zod en el navegador)
       └─ Express: helmet → CORS → rate limit → JSON
            └─ validateBody(bookCreateRequestSchema)
                 └─ BooksController.create
                      └─ BooksService.create
                           ├─ normalizeIsbn + checksum (shared)
                           ├─ IsbnService.validate
                           │    ├─ caché isbnLookups
                           │    ├─ Open Library
                           │    └─ Google Books (si hace falta)
                           ├─ clasifica verified/mismatch/not_found
                           └─ BookRepository.create
                                └─ BookModel → MongoDB
       └─ 201 { data: Book }
  └─ TanStack Query guarda la ficha e invalida el listado
```

### Listado

```
URL (?q=&status=&sort=&page=)
  └─ parseListSearchParams
       └─ useBooks → GET /api/books?... 
            └─ validateQuery → controller → service → repository → Mongo
  └─ filas, estados de carga/vacío/sin resultados/error
```

## 11. Dónde vive cada cosa

| Ruta | Qué contiene |
| --- | --- |
| `apps/api/src/main.ts` | arranque real: entorno, Mongo, índices, servicios, listen, cierre |
| `apps/api/src/app.ts` | construcción de Express sin `listen`, para poder testear |
| `apps/api/src/config/` | validación del entorno |
| `apps/api/src/shared/` | db, logger, errores, validación Zod |
| `apps/api/src/modules/health/` | `/health` |
| `apps/api/src/modules/isbn/` | validación ISBN, caché y proveedores |
| `apps/api/src/modules/books/` | CRUD del catálogo |
| `apps/api/src/docs/` | OpenAPI generado desde Zod |
| `apps/web/src/main.tsx` | montaje de React y estilos globales |
| `apps/web/src/app.tsx` | QueryClient + RouterProvider |
| `apps/web/src/router.tsx` | rutas |
| `apps/web/src/lib/` | http, errores, formato, claves, hooks de navegador |
| `apps/web/src/components/` | shell y componentes reutilizables |
| `apps/web/src/features/books/` | listado, ficha, formulario y hooks de datos |
| `apps/web/src/styles/` | tokens y estilos globales |

## 12. Reglas que explican muchas decisiones

1. **Una sola biblioteca**: no hay login ni `ownerId`; la autorización no existe por diseño.
2. **El servidor decide**: el navegador puede adelantar una comprobación, pero el alta vuelve a
   validar el ISBN.
3. **El checksum es obligatorio**: un ISBN con dígito de control incorrecto no se guarda.
4. **`not_found` no es `providers_unavailable`**: si las fuentes caen, se responde `503`, no se
   inventa un estado.
5. **La URL es la fuente de verdad del listado**: búsqueda, filtro, orden y página se pueden
   recargar y compartir.
6. **Los estados de validación se distinguen por icono y texto**, nunca solo por color.
7. **Sin secretos en el cliente**: la web solo conoce `VITE_API_URL`.

## 13. Verificación del capítulo

- Abre `packages/shared/src/schemas/books.ts` y localiza `bookCreateRequestSchema`. Comprueba que
  `.strict()` y `.superRefine()` están ahí.
- Abre `apps/api/src/app.ts` y sigue el orden de los middlewares.
- Abre `apps/web/src/lib/http.ts` y confirma que no hay otro `fetch` en `apps/web/src`.
- Ejecuta `pnpm check`: si TypeScript estricto está roto, el comando falla.

Con este mapa ya se puede entrar en la API (capítulos 02–04) y después en la web (05–07).
