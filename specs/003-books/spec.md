# Spec 003 — Catálogo de libros (CRUD)

Estado: implementada

Implementada el 30/11/2026: CRUD completo, búsqueda paginada, sinopsis del registro, PATCH con
revalidación y OpenAPI. Demo real con MongoDB y 238 tests en verde.

## Contexto y objetivo

El módulo ISBN ya sabe normalizar, validar y clasificar un libro, pero todavía no puede guardarlo:
no existe un catálogo que conserve los libros, permita consultarlos, buscar en ellos, corregirlos
o eliminarlos. Sin esta pieza, la validación de la spec 002 se queda en una consulta sin memoria y
BookVault no cumple su propósito. Esta spec define el ciclo de vida del libro y las reglas de
persistencia para que el catálogo sea fiable y no pierda la trazabilidad de la validación.

La interfaz visual y la experiencia de formulario quedan para la spec 004; aquí solo se define el
comportamiento del catálogo y su contrato de API.

## Usuarios / actores

- **Usuario final**: única persona que mantiene la biblioteca. Da de alta, busca, abre, corrige y
  borra libros.
- **Mantenedor/desarrollador**: necesita reglas verificables, un contrato único y datos
  consistentes para construir después la interfaz.
- **Módulo ISBN**: actor interno que aporta el estado de validación. No es un usuario; el catálogo
  no consulta proveedores por su cuenta.

## Historias de usuario

- HU-1. Como usuario, quiero guardar un libro con ISBN para conservar el resultado de la
  validación y saber si el catálogo es fiable.
- HU-2. Como usuario, quiero guardar un libro sin ISBN indicando el motivo para no perder libros
  antiguos o autoeditados.
- HU-3. Como usuario, quiero ver el catálogo paginado y buscar por título, autoría o ISBN para
  encontrar un libro sin recorrerlo entero.
- HU-4. Como usuario, quiero filtrar por estado de validación para revisar los libros con
  discrepancias o sin registro.
- HU-5. Como usuario, quiero abrir la ficha de un libro para consultar sus datos, su sinopsis, su
  ISBN y su estado de validación.
- HU-6. Como usuario, quiero editar un libro y que al cambiar el ISBN se revalide y se limpien los
  datos del registro anterior.
- HU-7. Como usuario, quiero borrar un libro para retirarlo del catálogo.
- HU-8. Como usuario, quiero que el sistema me impida guardar dos libros con el mismo ISBN para no
  duplicar el catálogo.

## Definiciones

- **Libro**: ficha persistida de una obra en la biblioteca. Tiene identidad propia aunque no tenga
  ISBN.
- **Resumen de libro**: datos de un libro sin su sinopsis ni el detalle del registro, para listados.
- **Catálogo**: conjunto de libros de la única biblioteca. No hay cuentas ni propietarios.
- **ISBN canónico**: ISBN-13 normalizado que identifica el libro cuando tiene ISBN. Un ISBN-10 se
  convierte antes de guardar.
- **Validación almacenada**: foto del resultado del módulo ISBN en el momento de guardar:
  `verified`, `mismatch`, `not_found` o `no_isbn`, con `checkedAt` y, si aplica, el registro y las
  diferencias.
- **Registro**: título, autoría y, si está disponible, sinopsis que devolvió el proveedor para el
  ISBN consultado.
- **Sinopsis**: texto de presentación de la obra. Puede venir del registro del ISBN o escribirlo
  el usuario; nunca influye en el estado de validación.
- **Estado guardable**: cualquiera de `verified`, `mismatch`, `not_found` o `no_isbn`.
  `invalid_isbn` no es un estado del libro: impide guardar.
- **Borrado permanente**: el libro eliminado no se puede recuperar desde la aplicación.
- **Última escritura gana**: si dos ediciones del mismo libro coinciden, prevalece la que se
  guarda en último lugar; no hay bloqueo optimista en esta iteración.
- **Actualización parcial**: en una edición solo cambian los campos enviados; los ausentes se
  conservan.

## Datos del libro

El libro guarda, como mínimo:

- Identidad generada por el servidor y fechas de alta y última modificación en UTC.
- Título obligatorio.
- Autoría como lista, posiblemente vacía si se desconoce.
- Sinopsis opcional, de hasta 4.000 caracteres.
- ISBN canónico opcional.
- Año de publicación y editorial opcionales.
- Portada opcional, solo con URL `https`.
- Estado de validación, fecha de comprobación y datos del registro cuando existan.
- Marca de libro sin ISBN y motivo declarado por el usuario.

No se guardan candidatos descartados, el JSON crudo del proveedor ni el estado `invalid_isbn`.
Tampoco se exponen campos internos de búsqueda.

## Requisitos funcionales (EARS)

### Alta

- RF-1: CUANDO se da de alta un libro con ISBN válido, EL SISTEMA normaliza el ISBN, lo valida
  contra el módulo ISBN y guarda el estado resultante con su registro, diferencias y `checkedAt`.
- RF-2: SI el ISBN tiene formato o checksum inválidos, ENTONCES EL SISTEMA rechaza el alta con
  `invalid_isbn` y no escribe ningún libro.
- RF-3: SI ningún proveedor puede completar la validación, ENTONCES EL SISTEMA rechaza el alta con
  `providers_unavailable` y no guarda un estado provisional ni un libro a medias.
- RF-4: CUANDO se da de alta un libro sin ISBN y con un motivo válido, EL SISTEMA lo guarda como
  `no_isbn`, con `isSelfPublished: true`, el motivo elegido y sin consultar proveedores.
- RF-5: SI falta el motivo al dar de alta un libro sin ISBN, ENTONCES EL SISTEMA rechaza el alta
  con un error de validación y no asigna `no_isbn`.
- RF-6: SI se envía ISBN y motivo de ausencia a la vez, ENTONCES EL SISTEMA rechaza la petición y
  no guarda nada.
- RF-7: EL SISTEMA calcula la validación en el servidor y nunca acepta un estado de validación
  enviado por el cliente como dato de confianza.
- RF-8: CUANDO se guarda un libro, EL SISTEMA asigna su identidad y las fechas de alta y
  modificación en UTC, sin confiar en identificadores ni fechas del cliente.

### Sinopsis

- RF-9: CUANDO el registro del ISBN incluye sinopsis y el cliente no envía una propia, EL SISTEMA
  la guarda en el libro.
- RF-10: EL SISTEMA permite crear o modificar la sinopsis como texto libre, la recorta a 4.000
  caracteres y no la interpreta como HTML.
- RF-11: LA sinopsis no interviene en la comparación `verified`/`mismatch` ni en la búsqueda del
  catálogo.
- RF-12: CUANDO cambia el ISBN de un libro, EL SISTEMA descarta la sinopsis del registro anterior;
  sin una sinopsis nueva en la edición, el libro queda sin sinopsis.
- RF-13: SI la sinopsis se envía vacía o con solo espacios, ENTONCES EL SISTEMA la guarda como
  ausente.

### Unicidad y consistencia

- RF-14: SI ya existe otro libro con el mismo `isbn13`, ENTONCES EL SISTEMA rechaza el alta o la
  edición con `isbn_exists` y no modifica el catálogo.
- RF-15: EL SISTEMA garantiza la unicidad del `isbn13` también cuando dos altas simultáneas usan el
  mismo ISBN.
- RF-16: EL SISTEMA permite que varios libros sin ISBN compartan título o autoría, porque no
  tienen identificador común.
- RF-17: CUANDO se borra un libro, EL SISTEMA libera su ISBN para que pueda volver a registrarse.
- RF-18: EL SISTEMA conserva el ISBN como texto normalizado, incluidos los ceros a la izquierda, y
  nunca lo interpreta como número.

### Consulta y búsqueda

- RF-19: CUANDO se consulta el catálogo, EL SISTEMA devuelve una página de resúmenes de libro y
  metadatos con página actual, tamaño de página, total de libros y total de páginas.
- RF-20: EL SISTEMA aplica un tamaño de página por defecto y un máximo; una página o un tamaño
  fuera de rango se rechazan con un error de validación.
- RF-21: CUANDO se busca por texto, EL SISTEMA filtra por título, autoría o ISBN ignorando
  mayúsculas, acentos y puntuación, y devuelve coincidencias parciales. La editorial y la sinopsis
  no participan en la búsqueda.
- RF-22: CUANDO se filtra por estado de validación, EL SISTEMA devuelve solo los libros con ese
  estado.
- RF-23: CUANDO se indica un orden válido, EL SISTEMA ordena el catálogo por ese criterio. Sin
  orden explícito usa la fecha de alta descendente, de lo más reciente a lo más antiguo.
- RF-24: CUANDO se pide la ficha de un libro existente, EL SISTEMA devuelve todos sus campos
  guardados, incluida la validación, la sinopsis y el motivo de ausencia de ISBN si lo hubiera.
- RF-25: SI el libro no existe, ENTONCES EL SISTEMA responde `book_not_found`.
- RF-26: SI el identificador del libro no tiene un formato válido, ENTONCES EL SISTEMA rechaza la
  petición con un error de validación y no consulta el catálogo.

### Edición

- RF-27: CUANDO se edita un libro existente, EL SISTEMA actualiza solo los campos enviados,
  conserva la identidad y la fecha de alta y renueva la fecha de modificación.
- RF-28: CUANDO cambia el ISBN de un libro, EL SISTEMA descarta `registryTitle`,
  `registryAuthors`, `registrySynopsis` y `differences` anteriores, limpia el motivo de ausencia y
  la marca de autoeditado, y revalida antes de guardar.
- RF-29: CUANDO cambian el título o la autoría pero el ISBN sigue siendo el mismo, EL SISTEMA
  recalcula `verified` o `mismatch` con el registro ya almacenado, sin llamar de nuevo a los
  proveedores.
- RF-30: CUANDO se quita el ISBN a un libro, EL SISTEMA exige un motivo válido, limpia los datos
  del registro (sin borrar la sinopsis del libro salvo que la edición la vacíe) y guarda el libro
  como `no_isbn`.
- RF-31: SI la revalidación al editar devuelve `invalid_isbn`, ENTONCES EL SISTEMA rechaza la
  edición y conserva intacto el libro anterior.
- RF-32: SI la revalidación al editar devuelve `providers_unavailable`, ENTONCES EL SISTEMA
  rechaza la edición y conserva intacto el libro anterior.
- RF-33: SI la edición intenta usar un ISBN que ya pertenece a otro libro, ENTONCES EL SISTEMA
  rechaza la operación con `isbn_exists`.
- RF-34: EL SISTEMA impide modificar directamente los campos de validación, el registro o las
  fechas; siempre los recalcula o los conserva según las reglas anteriores.
- RF-35: CUANDO el ISBN cambia solo en su formato pero produce el mismo `isbn13`, EL SISTEMA lo
  considera el mismo ISBN y no limpia el registro.
- RF-36: CUANDO se envía un campo opcional como `null`, EL SISTEMA lo vacía; cuando el campo no se
  envía, lo conserva.

### Borrado

- RF-37: CUANDO se borra un libro existente, EL SISTEMA lo elimina de forma permanente.
- RF-38: SI el libro que se quiere borrar no existe, ENTONCES EL SISTEMA responde
  `book_not_found`.
- RF-39: EL SISTEMA no borra ni modifica otros libros, cachés ni datos de validación al borrar un
  libro.

### Contrato y errores

- RF-40: EL SISTEMA devuelve los libros con campos normalizados y nunca con el JSON crudo del
  proveedor ni con campos internos de búsqueda.
- RF-41: EL SISTEMA responde a los errores con un cuerpo uniforme que contiene código, mensaje y,
  si aplica, detalles de validación, sin trazas ni detalles internos.

## Requisitos no funcionales

- **Rendimiento local**: el listado paginado responde en menos de 300 ms con 1.000 libros en
  local y sin traer la colección completa a memoria.
- **Límites**: tamaño de página, longitud de búsqueda, sinopsis y número de autores acotados;
  ninguna consulta puede pedir el catálogo entero.
- **Consistencia**: el ISBN único se garantiza en la base de datos, no solo en una comprobación
  previa.
- **Idioma**: códigos y valores de estado en inglés; mensajes de error en español.
- **Documentación**: cada operación se documenta en OpenAPI 3.1 con sus respuestas `200`, `201`,
  `204`, `400`, `404`, `409`, `429` y `503` cuando aplique.
- **Dependencias**: no se añaden librerías nuevas para esta funcionalidad.
- **Observabilidad**: logs con operación, identificador y resultado; nunca el cuerpo completo ni
  datos personales.
- **Interfaz**: esta spec no incluye pantallas; la spec 004 consumirá el contrato.

## Casos límite

- Catálogo vacío: el listado devuelve una página vacía con totales a cero.
- Alta con ISBN ya existente: `isbn_exists`; no se crea un segundo libro.
- Dos altas simultáneas con el mismo ISBN: una gana y la otra recibe `isbn_exists`.
- Edición que cambia el ISBN por otro ya usado: `isbn_exists` y el libro original no cambia.
- Edición que cambia el ISBN por el mismo valor con otro formato: se considera el mismo libro.
- Edición de título o autoría con el mismo ISBN: recalcula el estado sin red.
- Edición con proveedores caídos y sin caché vigente: no se guarda; el libro anterior permanece.
- Libro sin ISBN con título repetido: se permite; no hay unicidad por título.
- Borrado y alta posterior del mismo ISBN: permitido.
- Búsqueda con acentos, mayúsculas o signos: encuentra el mismo resultado.
- Búsqueda vacía o solo espacios: equivale a no filtrar por texto.
- Página o límite fuera de rango: error de validación, no recorte silencioso.
- Identificador con formato inválido: `400`; identificador válido inexistente: `404`.
- Dos ediciones simultáneas: la última escritura gana; no se mezclan campos de versiones distintas.
- Portada con URL `http` o esquema desconocido: se rechaza; nunca se guarda una URL insegura.
- Título o sinopsis con HTML, scripts o longitud desmedida: se tratan como texto, se limpian y se
  recortan.
- Registro sin sinopsis: el libro se guarda sin ella y el usuario puede escribirla después.
- Edición que cambia el ISBN sin sinopsis nueva: se descarta la sinopsis anterior.
- Sinopsis enviada como `null` o vacía: el libro queda sin sinopsis.

## Fuera de alcance

- Interfaz visual, formularios, estados de carga y navegación (spec 004).
- Autenticación, cuentas, permisos y multiusuario.
- Importación/exportación masiva, CSV, escaneo de códigos de barras y edición por lotes.
- Préstamos, historial de lectura, valoraciones, notas, etiquetas y listas.
- Subida de archivos o imágenes; la portada solo es una URL externa `https`.
- Papelera, deshacer o borrado lógico.
- Bloqueo optimista, historial de versiones y auditoría de cambios.
- Búsqueda full-text externa, facetas avanzadas y relevancia.
- Migraciones de datos: la colección de libros nace vacía en esta iteración.
- Despliegue y backups.

## Extensión del módulo ISBN (spec 002)

Para cumplir RF-9, el resultado de validación del módulo ISBN añade un campo opcional
`registrySynopsis`:

- En `verified` y `mismatch`, si el proveedor devolvió una sinopsis para el registro exacto.
- Google Books la aporta en `volumeInfo.description`; Open Library se enriquece con la descripción
  de la edición cuando existe.
- La sinopsis es informativa: no cambia el estado, no se compara y su ausencia no invalida la
  consulta.
- Se guarda en la caché `isbnLookups` junto al resto del registro y caduca con ella a los 30 días.
- El contrato y el OpenAPI del endpoint `POST /api/isbn/validate` se actualizan con el campo; la
  spec 002 lo refleja como revisión de la 003.

## Nota de seguridad

- **Validación en el servidor**: todo body, query y parámetro se valida con los esquemas
  compartidos antes de usarse; el cliente no calcula el ISBN ni decide el estado.
- **Sin confianza en identificadores ni validaciones del cliente**: la identidad la genera el
  servidor y el estado sale del módulo ISBN.
- **Inyección**: el texto de búsqueda se normaliza y se escapa antes de construir la consulta; no
  se interpreta como expresión regular ni como consulta.
- **A01**: no hay autorización porque hay una única biblioteca; los endpoints no exponen
  operaciones de otros usuarios ni campos internos.
- **A03/A04**: límites de longitud, paginación con máximo, body limitado y búsqueda acotada.
- **A05/A07**: se mantienen helmet, CORS restringido, rate limit global y Swagger desactivado en
  producción.
- **A09**: logs sin cuerpos completos, sin JSON de proveedores y sin datos personales.
- **A10**: `coverUrl` solo con `https`; no se aceptan URLs del usuario para llamadas externas.
- **Errores**: sin trazas, sin detalles de Mongoose y con el cuerpo uniforme de error.

## Criterios de finalización

- Todos los RF con al menos un test automatizado en verde.
- Alta con ISBN `verified`, alta con `mismatch`, alta `not_found`, alta `no_isbn`, checksum
  inválido, ISBN duplicado, edición con cambio de ISBN, edición sin cambio de ISBN, borrado,
  búsqueda, filtro y paginación cubiertos.
- Sinopsis cubierta: tomada del registro, manual, descartada al cambiar el ISBN y ausente.
- `pnpm test`, `pnpm check` y `pnpm build` en verde.
- OpenAPI actualizado con todas las operaciones y sus errores.
- Demo manual: crear, listar, buscar, abrir, editar ISBN, borrar y volver a usar el ISBN.
- MongoDB MCP confirma la colección de libros, el índice único parcial de ISBN y la ausencia de
  datos de proveedor fuera de la caché.
- `MEMORY.md`, `HANDOFF.md`, changelog e informe actualizados; cambios sin commitear.

## Decisiones de clarificación

Tomadas con el mantenedor el 30/11/2026:

| Duda | Decisión |
| --- | --- |
| Alcance de la spec | Solo API y persistencia. La interfaz es la spec 004. |
| Modelo de datos | El mínimo acordado más `synopsis` opcional tomada del registro y editable. |
| Orden por defecto | Fecha de alta descendente (lo más reciente primero). |
| Búsqueda | Título, autoría e ISBN. La editorial no se busca. |
| Autoría vacía | Permitida cuando se desconoce. |
| Borrado | Permanente, sin papelera. |
| Semántica de edición | Parcial (PATCH): solo los campos enviados; `null` vacía un opcional. |
| Rate limit de escrituras | Se mantiene el global de 100/min, sin límite específico. |
| Candidatos de `not_found` | No se guardan; solo se muestran durante el alta. |
| Sinopsis | Del registro cuando exista, editable; no interviene en la validación. |

## Dudas abiertas

Ninguna.
