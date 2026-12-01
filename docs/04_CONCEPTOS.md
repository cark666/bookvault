# 04 — Conceptos

Fundamentos que hay detrás del código, explicados para quien empieza. Cada sección se enlaza
desde `03_PASO_A_PASO.md`.

## Monorepo y workspaces

Un **monorepo** es un repositorio con varios paquetes. pnpm los declara en
`pnpm-workspace.yaml` y crea enlaces simbólicos: `@bookvault/api` puede importar
`@bookvault/shared` como si fuera una librería instalada, pero el código está al lado.

Por qué importa: el contrato vive en un sitio y los dos lados lo consumen. Si cambias un
esquema, el error aparece al compilar, no en producción.

El **lockfile** (`pnpm-lock.yaml`) fija las versiones exactas. Sin él, dos personas instalan
versiones distintas y los bugs se vuelven irreproducibles.

## Tipos no validan datos

TypeScript comprueba los tipos **en el editor y al compilar**. En ejecución, los tipos
desaparecen: si una API externa o una variable de entorno miente, TypeScript no se entera.

Zod sí actúa en ejecución:

```ts
const schema = z.object({ status: z.enum(['ok', 'degraded']) });
schema.parse({ status: 'roto' }); // lanza error de verdad
```

Regla del proyecto: un dato que viene de fuera (env, body, query, proveedor) se valida con Zod
**antes** de usarse.

## `parse` vs `safeParse`

- `parse`: lanza excepción si no cumple. Útil cuando el fallo es un bug.
- `safeParse`: devuelve `{ success, data | error }`. Útil cuando el fallo es esperable.

En `parseEnv` se usa `safeParse` para construir un mensaje propio con todas las variables
inválidas y sin valores.

## Transformación vs validación

`z.string().regex(...).transform(Number)` hace dos cosas:
1. valida que sea texto numérico;
2. convierte a número.

`.pipe(z.number().min(1).max(65535))` valida ya el número. Separar ambos pasos da mensajes
mejores que `z.coerce.number()`, que convierte `"abc"` en `NaN` y produce un error confuso.

## Funciones puras

Una función es **pura** si con la misma entrada devuelve siempre lo mismo y no cambia nada
fuera. `resolveHealth(true)` es pura; `connectDb()` no (habla con la red).

Por qué separarlas: las puras se prueban sin mocks, sin esperas y sin base de datos. Son la
razón de que 26 tests de la API corran en ~1 segundo.

## Inyección de dependencias

En vez de que `createApp` cree la comprobación de base por dentro, la recibe:

```ts
createApp({ checkDb: () => Promise.resolve(false) });
```

Así un test simula "base caída" sin Mongo. Se llama **inyección de dependencias** y es la
versión sencilla de lo que frameworks grandes hacen con contenedores.

## Middleware en cadena

Express ejecuta funciones en orden:

```
helmet → cors → rateLimit → express.json → /health → handler de errores
```

Cada middleware puede:
- dejar pasar (`next()`),
- responder y cortar (p. ej. 429),
- lanzar un error que acaba en el handler final.

El handler de errores tiene **cuatro** parámetros (`error, req, res, next`). Si pones tres,
Express lo trata como una ruta normal y el error se pierde.

## Por qué 413 y 429 no son 500

- **413** (`Payload Too Large`): el cliente envió demasiado.
- **429** (`Too Many Requests`): el cliente va demasiado rápido.

`500` es "el servidor la ha liado". Mezclarlos hace que el frontend no sepa si reintentar ni
cuándo.

Y la distinción clave del proyecto: **503** (`Service Unavailable`) es "dependencia caída",
**404** es "eso no existe". En la fase de ISBN será la diferencia entre "no encuentro el libro"
y "Open Library no responde".

## Tipos no portables

`tsc` infiere el tipo de retorno de una función y, si ese tipo viene de un paquete interno de
otra dependencia (`openapi3-ts`), se queja: el tipo no se puede nombrar de forma estable
(TS2742). Soluciones:

1. anotar el retorno con un tipo propio (`object`, una interfaz local);
2. añadir el paquete como dependencia directa.

Se eligió `object` para no añadir una dependencia solo por un tipo; los tests comprueban el
contenido real.

## TDD en la práctica

Ciclo rojo → verde:

1. Escribe el test. Falla porque el módulo no existe (`red`).
2. Implementa lo mínimo. Pasa (`green`).
3. Limpia sin cambiar comportamiento.

Se ve en los pasos 2, 3 y 5: el test se escribió antes que el archivo, y el primer `vitest run`
falló por import inexistente.

## Promesas y carreras

`Promise.race([ping(), timeout])` devuelve lo que termine antes. Si gana el temporizador, la
comprobación se considera caída. Detalle importante: hay que **cancelar** el temporizador en
`finally` para no dejar trabajo pendiente.

## Seguridad en capas

- **Entrada**: Zod valida.
- **Transporte**: helmet y CORS.
- **Volumen**: rate limit y límite de body.
- **Salida**: errores genéricos y logs redactados.

Ninguna capa basta sola; juntas reducen la superficie de ataque sin complicar el código.

## Estado de servidor vs estado de formulario

En la interfaz conviven dos clases de estado y mezclarlas causa bugs difíciles:

- **Estado de servidor**: el catálogo y las fichas. Lo posee **TanStack Query** (caché, claves,
  invalidación). La URL añade el estado navegable del listado (`q`, `status`, `sort`, `page`).
- **Estado de formulario**: lo que la persona está escribiendo. Lo posee **react-hook-form**
  (`isDirty`, errores, valores). El interruptor «Este libro no tiene ISBN» vive fuera porque el
  contrato Zod es `.strict()` y no debe recibir un campo extra.

Regla práctica: si un dato viene del servidor, no se copia a `useState`; se lee de la consulta. Si
un dato lo escribe la persona, no se guarda en TanStack Query.

## Foco y orden de efectos

`target.focus()` no funciona en un elemento que todavía no existe. En la ficha, el `h1` se pinta
cuando termina la petición, pero el efecto del shell se ejecuta al cambiar de ruta, cuando aún hay
esqueletos.

Un `MutationObserver` es un «vigilante» del DOM: el navegador le avisa cada vez que aparecen o
cambian nodos. El shell lo usa para esperar al primer `h1` o `[data-route-focus]` y desconectarse en
cuanto lo enfoca. Alternativa descartada: repetir el foco con un temporizador (`setTimeout`), que es
frágil y puede robar el foco si la persona ya empezó a escribir.

El foco programático en un título no debe mostrar anillo: el anillo existe para indicar dónde está
el teclado en elementos interactivos. Por eso se suprime solo en `h1[tabindex='-1']`; los botones,
enlaces e inputs conservan `:focus-visible`.

## Especificidad CSS y tokens

Una regla `* { transition-duration: 0.01ms }` tiene especificidad cero y **pierde** frente a
`.button { transition: ... }` de un CSS Module, aunque la primera esté dentro de un media query.
Los media queries no suman especificidad.

Solución sin `!important`: si las transiciones usan `var(--duration-fast)`, basta redefinir esa
variable dentro de `@media (prefers-reduced-motion: reduce)`. La variable se resuelve en tiempo de
cómputo y todos los componentes heredan el valor reducido.

## Errores esperados vs fallback

Un handler global de errores suele tener tres capas:

1. **Errores de dominio** (`AppError`): se traducen con su código y estado.
2. **Errores de infraestructura esperados**: cuerpo demasiado grande (413), JSON roto (400), CORS,
   etc. Se reconocen por una propiedad estable (`type`, `status`) y se traducen sin filtrar detalles.
3. **Fallback**: cualquier cosa desconocida es `500 internal_error`, con un mensaje genérico.

El fallback no debe absorber los errores esperados: si el parser falla, el problema es de la
petición, no del servidor. Pero tampoco debe abrirse de más: mapear «cualquier 400» a
`invalid_json` confundiría errores futuros. Por eso se comprueba `type` **y** estado.
