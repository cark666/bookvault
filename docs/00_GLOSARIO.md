# 00 — Glosario

Cada término se define la primera vez que aparece en otro documento y se añade aquí.
Orden alfabético aproximado por bloques.

## Herramientas y entorno

### pnpm
**Definición simple:** el programa que descarga y organiza las librerías que usa el proyecto.
**Técnica:** gestor de paquetes para Node.js; usa enlaces duros y un almacén global para no
duplicar dependencias.
**Analogía:** una biblioteca central que presta el mismo libro a varios lectores en vez de
comprar una copia por cada uno.
**En este proyecto:** `pnpm@10.34.9`, fijado en `package.json`.

### Monorepo
**Definición simple:** un solo repositorio con varios proyectos dentro.
**Técnica:** estructura con varios paquetes que comparten configuración y dependencias.
**Analogía:** un edificio con varios pisos en vez de una casa por piso.
**En este proyecto:** `apps/api`, `packages/shared` y, más adelante, `apps/web`.

### Workspace
**Definición simple:** cada uno de los proyectos que viven dentro del monorepo.
**Técnica:** paquete declarado en `pnpm-workspace.yaml` y enlazado con `workspace:*`.
**En este proyecto:** `@bookvault/shared` y `@bookvault/api`.

### Lockfile
**Definición simple:** la foto exacta de qué versión de cada librería se instaló.
**Técnica:** `pnpm-lock.yaml`; garantiza instalaciones idénticas en otra máquina.
**Analogía:** la receta con las cantidades exactas, no solo los ingredientes.
**Regla:** se versiona; no se edita a mano.

### PATH
**Definición simple:** la lista de carpetas donde el sistema busca los programas al escribir su nombre.
**Técnica:** variable de entorno con rutas separadas por `;` en Windows.
**Error típico:** instalar una herramienta y seguir viendo la versión vieja porque la terminal conserva el `PATH` anterior.

### Variable de entorno
**Definición simple:** un valor de configuración que se pasa al programa desde fuera del código.
**Técnica:** par clave-valor del sistema operativo; en local se carga desde `.env`.
**Por qué:** permite cambiar puerto o base de datos sin recompilar y sin escribir secretos en el repo.

### `.env.example`
**Definición simple:** la plantilla pública de las variables de entorno.
**Regla:** se versiona con valores de ejemplo; `.env` real nunca se sube.

## TypeScript y validación

### TypeScript
**Definición simple:** JavaScript con tipos: avisa de errores antes de ejecutar.
**Técnica:** se compila (o transpila) a JavaScript; los tipos desaparecen en ejecución.
**Analogía:** el corrector ortográfico antes de enviar el texto.

### Modo `strict`
**Definición simple:** el nivel más exigente del compilador.
**En este proyecto:** además `noUncheckedIndexedAccess`, `noImplicitOverride` y
`noFallthroughCasesInSwitch`; prohibido `any` y las supresiones sin justificar.
**Por qué:** los errores se ven en el editor, no en producción.

### Typecheck
**Definición simple:** comprobar tipos sin generar archivos.
**Comando:** `tsc --noEmit`.

### Zod
**Definición simple:** librería que valida datos en tiempo de ejecución y deduce el tipo de TypeScript.
**Analogía:** un control de equipaje que revisa lo que entra, no lo que dice la etiqueta.
**En este proyecto:** valida el entorno y el contrato de salud; también genera OpenAPI.
**Trampa:** un tipo de TypeScript no valida nada en ejecución; Zod sí.

### Esquema
**Definición simple:** la descripción formal de cómo debe ser un dato.
**Ejemplo:** `{ status: 'ok' | 'degraded', db: 'up' | 'down' }`.

### `safeParse` vs `parse`
**Definición simple:** `parse` lanza un error si el dato no cumple; `safeParse` devuelve un resultado con `success`.
**Uso:** `safeParse` cuando el fallo es esperable (entrada de usuario); `parse` cuando es un bug.

## API y HTTP

### API
**Definición simple:** la puerta por la que el frontend pide datos al servidor.
**Técnica:** conjunto de rutas HTTP con contratos definidos.

### Endpoint
**Definición simple:** cada dirección concreta de la API.
**Ejemplo:** `GET /health`.

### Middleware
**Definición simple:** una pieza que se ejecuta en cadena antes de llegar a la ruta.
**Analogía:** controles de aeropuerto: cada uno mira algo y pasa al siguiente.
**En este proyecto:** helmet, CORS, rate limit y el parser JSON.

### Códigos HTTP
**200** correcto · **404** no existe · **429** demasiadas peticiones · **413** cuerpo demasiado
grande · **500** error interno · **503** servicio no disponible (dependencia caída).

### 503 no es 404
`404` significa "no lo encuentro"; `503` significa "no puedo atenderte ahora". Confundirlos
haría creer al usuario que un libro no existe cuando el proveedor está caído.

### CORS
**Definición simple:** permiso del navegador para que una web llame a otro dominio.
**Técnica:** cabeceras `Access-Control-Allow-Origin`; el servidor decide si las emite.
**Trampa:** fijar una cadena envía la cabecera siempre; el navegador bloquea, pero la API no filtra.

### Rate limit
**Definición simple:** límite de peticiones por tiempo para evitar abusos.
**En este proyecto:** 100 por minuto por defecto, configurable en tests.

### Helmet
**Definición simple:** middleware que añade cabeceras de seguridad.
**Ejemplo:** `X-Content-Type-Options: nosniff`.

### OpenAPI / Swagger
**Definición simple:** descripción estándar de una API y una página para probarla.
**En este proyecto:** documento 3.1 generado desde Zod; `/docs` solo en desarrollo y test.

## Datos y Docker

### Docker
**Definición simple:** ejecuta programas dentro de "cajas" aisladas.
**Analogía:** contenedores de barco: cada uno lleva su carga sin mezclarse.

### Imagen vs contenedor
**Imagen:** la receta congelada (`mongo:7`). **Contenedor:** una caja creada a partir de ella y en ejecución.

### Volumen
**Definición simple:** almacenamiento que sobrevive a borrar el contenedor.
**En este proyecto:** `bookvault-mongo-data`.

### `docker compose`
**Definición simple:** describe varios contenedores en un archivo y los arranca juntos.
**En este proyecto:** `docker-compose.yml` con Mongo y su healthcheck.

### Healthcheck
**Definición simple:** prueba periódica de que el contenedor está sano.
**Uso:** esperar a `healthy` antes de conectar la API.

### Junction
**Definición simple:** acceso directo de carpetas en Windows.
**Error real:** un junction colgante a una carpeta borrada hizo fallar el instalador de Docker.

## Dominio: libros e ISBN

### ISBN-10 e ISBN-13
**Definición simple:** dos formas de escribir el identificador de un libro; una tiene 10
caracteres y la otra 13.
**Técnica:** el ISBN-10 se valida con módulo 11 (la `X` vale 10); el ISBN-13, con módulo 10 y
pesos 1 y 3 alternos. El ISBN-13 empieza por `978` o `979`.
**En este proyecto:** se aceptan ambas formas, pero todo se guarda y se compara como ISBN-13.

### Checksum
**Definición simple:** un dígito de control que detecta si te has equivocado al copiar un número.
**Técnica:** operación aritmética sobre los dígitos; si el resultado no coincide con el último
carácter, el identificador es inválido.
**Analogía:** el dígito que cierra la cuenta de un DNI o una tarjeta.
**Regla:** se calcula en local, sin red; un checksum inválido bloquea el guardado.

### Normalización
**Definición simple:** dejar el ISBN en una forma limpia y única antes de usarlo.
**Técnica:** quitar guiones y espacios, pasar la `x` final a mayúscula, conservar ceros a la
izquierda y convertir ISBN-10 a ISBN-13.
**En este proyecto:** `isbn13` es la forma canónica aunque el usuario escriba con guiones.

### `isbn13` canónico
**Definición simple:** el ISBN-13 que representa al libro en toda la aplicación.
**Uso:** clave de caché, comparación con proveedores y campo único del libro.
**Por qué:** evita guardar el mismo libro con dos formas distintas.

### Proveedor
**Definición simple:** un servicio externo al que se pregunta si conoce un ISBN.
**En este proyecto:** Open Library es la fuente principal y Google Books el respaldo.
**Trampa:** que un proveedor falle no significa que el libro no exista; eso es un `503`.

### Candidato
**Definición simple:** una edición o ficha que devuelve un proveedor y que el usuario puede
elegir.
**En este proyecto:** Google Books puede devolver varias; se puntúan y se muestran como máximo
cinco, sin autoseleccionar la primera.

### Caché y TTL
**Definición simple:** guardar una respuesta para no volver a pedirla enseguida.
**Técnica:** entrada indexada por `isbn13` con `fetchedAt`; **TTL** es el tiempo que vive antes
de considerarse vencida.
**En este proyecto:** 30 días para las consultas de ISBN; los fallos `503` no se cachean.

### Similitud de título
**Definición simple:** número entre 0 y 1 que dice cuánto se parecen dos títulos.
**Técnica:** `1 − distancia de Levenshtein / longitud máxima`, sobre el título normalizado.
**En este proyecto:** `verified` si la similitud es ≥ 0,9 y al menos un autor coincide.

### Estados de validación
**Definición simple:** la etiqueta que resume si el libro se pudo comprobar.
**Valores:** `verified` (coincide), `mismatch` (hay diferencias), `not_found` (no está en los
proveedores), `no_isbn` (sin ISBN con motivo) e `invalid_isbn` (checksum o formato incorrecto).
**Regla:** solo `invalid_isbn` impide guardar; el resto se guarda con aviso.

### Sinopsis
**Definición simple:** el texto de presentación de la obra, como la contraportada.
**Técnica:** campo opcional de 4.000 caracteres como máximo; se toma del registro del ISBN cuando
existe y el usuario puede corregirla.
**Regla:** no interviene en `verified`/`mismatch` ni en la búsqueda; al cambiar el ISBN se descarta
la del registro anterior.

### PATCH y edición parcial
**Definición simple:** una edición que solo cambia los campos enviados.
**Técnica:** método HTTP `PATCH`; un campo ausente se conserva y un `null` lo vacía.
**Analogía:** corregir una línea de una ficha en vez de reescribir la ficha entera.

### Paginación
**Definición simple:** dividir un listado largo en páginas numeradas.
**Técnica:** `page` y `limit`; la respuesta añade `total` y `totalPages`, y el límite tiene un
máximo para no pedir el catálogo completo.
**En este proyecto:** 20 libros por página y máximo de 100.

### Índice único parcial
**Definición simple:** una regla de la base de datos que impide repetir un valor, pero solo en los
documentos que tienen ese campo.
**Técnica:** índice de MongoDB con `unique: true` y `partialFilterExpression`; los libros sin ISBN
no participan.
**Por qué:** garantiza que dos altas simultáneas no guarden el mismo ISBN.

### `$regex` escapado
**Definición simple:** buscar un texto literal dentro de otro sin que signos como `.*` se
interpreten como comodines.
**Técnica:** `escapeRegex` sustituye los metacaracteres antes de construir el `$regex` de Mongo.
**Por qué:** evita inyección de patrones y búsquedas accidentales costosas.

## Proceso

### SDD (Spec-Driven Development)
**Definición simple:** escribir primero qué se quiere y cómo se verificará, y solo después el código.
**Fases:** constitución → spec → clarificación → plan → tareas → implementación → validación.

### EARS
**Definición simple:** forma de escribir requisitos verificables.
**Patrón:** "CUANDO <evento>, EL SISTEMA <respuesta>"; "SI <condición>, ENTONCES…".

### TDD
**Definición simple:** escribir primero el test que falla, luego el código que lo hace pasar.
**Ciclo:** rojo → verde → limpiar.

### MCP
**Definición simple:** servidor que da herramientas extra al agente (documentación, navegador, base de datos).
**En este proyecto:** Context7, Chrome DevTools y MongoDB (solo lectura).

## Código del proyecto

### `AppError`
**Definición simple:** error propio con código, estado HTTP y mensaje apto para el cliente.
**Regla:** lo que no sea `AppError` se responde como 500 genérico, sin filtrar detalles.

### Inyección de dependencias
**Definición simple:** pasarle a una función lo que necesita en vez de que lo cree por dentro.
**En este proyecto:** `createApp({ checkDb })` permite probar 200/503 sin Mongo real.

### Función pura
**Definición simple:** misma entrada, misma salida, sin efectos secundarios.
**Ejemplo:** `resolveHealth(true)` siempre devuelve `{ status: 'ok', db: 'up' }`.
