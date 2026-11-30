# Spec 002 — Validación y normalización de ISBN

Estado: implementada

Implementada el 30/11/2026. Validación manual con proveedores reales, caída simulada y MongoDB
MCP completada.

**Revisión 003 (30/11/2026):** la spec `003-books` añade `registrySynopsis` opcional a las
respuestas `verified` y `mismatch` para que el catálogo guarde la sinopsis del registro. No cambia
estados, comparación ni caché: el campo es informativo, se obtiene de Google Books o de la
descripción de la edición de Open Library, se limpia y se guarda con el resto del registro.

## Contexto y objetivo

BookVault ya tiene una base técnica que arranca, se conecta a MongoDB y responde a salud, pero
todavía no puede decir si un libro es fiable. El ISBN es la puerta de entrada del catálogo: si
se acepta cualquier cadena, si el mismo libro se guarda con dos identificadores o si una caída
de Open Library se confunde con "no existe", el catálogo pierde valor. Esta spec define las
reglas del módulo ISBN —normalización, checksum local, consulta de mejor esfuerzo a Open
Library y Google Books, caché de 30 días, estados de validación y flujo sin ISBN— para que la
API y la futura interfaz apliquen exactamente el mismo criterio.

## Usuarios / actores

- **Usuario final**: única persona que mantiene la biblioteca; pega o escribe un ISBN, revisa el
  resultado y decide si guarda, corrige o elige otra edición.
- **Mantenedor/desarrollador**: necesita reglas verificables y un contrato único para construir
  el CRUD y la interfaz sin redecidir el dominio.
- **Open Library y Google Books**: fuentes externas de solo lectura. No son usuarios; reciben
  únicamente el ISBN consultado y nunca datos personales del usuario.

## Historias de usuario

- HU-1. Como usuario, quiero pegar un ISBN con guiones y que el sistema lo normalice y valide
  sin tener que limpiarlo a mano.
- HU-2. Como usuario, quiero saber si el registro encontrado coincide con el título y la
  autoría que he escrito para confiar en el catálogo.
- HU-3. Como usuario, quiero ver hasta cinco ediciones candidatas y elegir una, sin que la
  aplicación decida por mí.
- HU-4. Como usuario, quiero guardar un libro sin ISBN indicando el motivo, para no perder
  libros antiguos o autoeditados.
- HU-5. Como usuario, quiero que una caída de los proveedores se muestre como un problema
  temporal y no como "libro no encontrado".
- HU-6. Como usuario, quiero corregir un ISBN y que el sistema vuelva a validar y borre los
  datos del ISBN anterior.

## Definiciones

- **ISBN**: identificador internacional de libro. Aquí solo se aceptan ISBN-10 e ISBN-13.
- **ISBN-10**: diez caracteres; el último puede ser `X` y vale 10. Se valida con módulo 11.
- **ISBN-13**: trece dígitos; se valida con módulo 10 y pesos 1 y 3 alternos.
- **Checksum**: dígito de control calculado con una fórmula; detecta errores de tecleo.
- **Normalización**: limpiar separadores, unificar la `X` y convertir todo a la forma canónica
  antes de comparar o guardar.
- **`isbn13` canónico**: ISBN-13 normalizado que identifica la consulta, la caché y el libro,
  aunque el usuario haya escrito un ISBN-10.
- **Registro**: conjunto de datos bibliográficos que devuelve un proveedor para un ISBN; incluye
  título y autoría y, cuando está disponible, sinopsis.
- **Candidato**: registro o edición que devuelve un proveedor y que el usuario puede elegir.
- **Puntuación**: valor calculado para ordenar candidatos por parecido con el ISBN y los datos
  del formulario.
- **Similitud de título**: valor entre 0 y 1 calculado sobre el título normalizado (minúsculas,
  sin acentos, sin puntuación y con espacios colapsados) como
  `1 − distancia de Levenshtein / longitud máxima`.
- **Coincidencia de autoría**: dos nombres se consideran iguales si, tras normalizarlos
  (minúsculas, sin acentos ni puntuación), sus palabras coinciden como conjunto, sin importar el
  orden; las iniciales cuentan como palabras. Así "J. R. R. Tolkien" y "Tolkien, J. R. R."
  coinciden.
- **`verified`**: hay un registro real cuyo ISBN coincide y cuyos título y autoría coinciden con
  los del formulario dentro del criterio acordado.
- **`mismatch`**: hay un registro real, pero algún dato comparado difiere; se muestran las
  diferencias y el usuario decide.
- **`not_found`**: al menos un proveedor respondió correctamente y ninguno tiene un registro para
  ese ISBN.
- **`no_isbn`**: el libro se guarda sin ISBN porque el usuario declara un motivo válido.
- **`invalid_isbn`**: el ISBN no tiene un formato o checksum válidos; no se consulta ni se
  guarda.
- **Proveedor caído**: timeout, error de red, `5xx`, `429` o respuesta ilegible; no es lo mismo
  que "no encontrado".
- **Caché de consultas**: almacén por `isbn13` con la respuesta de los proveedores y la fecha en
  que se obtuvo.
- **TTL**: tiempo de vida de una entrada de caché; aquí, 30 días desde `fetchedAt`.

## Requisitos funcionales (EARS)

### Entrada, normalización y checksum

- RF-1: CUANDO el usuario envía un ISBN con guiones o espacios, EL SISTEMA elimina esos
  separadores, convierte una `x` final en `X` y conserva todos los dígitos, incluidos los ceros a
  la izquierda.
- RF-2: CUANDO el ISBN normalizado tiene 10 caracteres, EL SISTEMA comprueba el checksum de
  módulo 11 y lo convierte a ISBN-13 con prefijo `978` y dígito de control recalculado.
- RF-3: CUANDO el ISBN normalizado tiene 13 caracteres, EL SISTEMA comprueba el checksum de
  módulo 10.
- RF-4: EL SISTEMA usa el `isbn13` canónico en toda consulta, entrada de caché, comparación y
  almacenamiento, también cuando la entrada era un ISBN-10.
- RF-5: SI el ISBN contiene caracteres distintos de dígitos, guiones, espacios o una `X`/`x`
  final, o su longitud no es 10 ni 13, o el checksum no cuadra, ENTONCES EL SISTEMA devuelve
  `invalid_isbn`.
- RF-6: CUANDO el resultado es `invalid_isbn`, EL SISTEMA no consulta proveedores, no escribe
  caché y no permite guardar el libro.
- RF-7: EL SISTEMA calcula el checksum de forma local, determinista y sin red; la misma entrada
  produce siempre el mismo resultado.
- RF-8: CUANDO el usuario envía el formulario con un ISBN válido, EL SISTEMA inicia la consulta
  en ese momento; no consulta mientras escribe, al perder el foco ni por cada pulsación.
- RF-9: SI el campo ISBN está vacío o solo contiene separadores, ENTONCES EL SISTEMA lo trata
  como un libro sin ISBN y aplica el flujo de `no_isbn`.

### Consulta, proveedores y estados

- RF-10: CUANDO llega un ISBN válido, EL SISTEMA busca primero una entrada de caché vigente por
  `isbn13`; si existe, devuelve sus datos sin llamar a los proveedores.
- RF-11: CUANDO no hay caché vigente, EL SISTEMA consulta Open Library como fuente principal. Si
  Open Library devuelve un registro con el ISBN consultado, no consulta Google Books; si no lo
  devuelve o la consulta falla, consulta Google Books como respaldo.
- RF-12: CUANDO un proveedor devuelve un registro cuyo ISBN coincide con el consultado, EL
  SISTEMA normaliza título y autoría y devuelve `verified` si la similitud del título es mayor o
  igual que `0,9` y al menos un autor coincide; en caso contrario devuelve `mismatch`. En ambos
  casos incluye la lista de diferencias. Año, editorial y colección se registran como
  diferencias informativas y no cambian el estado.
- RF-13: CUANDO Google Books devuelve varias ediciones, EL SISTEMA elimina duplicados, puntúa
  cada candidato y devuelve como máximo cinco, ordenados de mayor a menor puntuación.
- RF-14: EL SISTEMA nunca selecciona ni aplica automáticamente el primer candidato; el usuario
  debe elegir uno de forma explícita.
- RF-15: CUANDO al menos un proveedor completa una consulta válida y ninguno tiene un registro
  para el ISBN, EL SISTEMA devuelve `not_found`.
- RF-16: SI ningún proveedor completa una consulta válida por timeout, error de red, `5xx`,
  `429` o respuesta ilegible, ENTONCES EL SISTEMA devuelve `503` y no `not_found`.
- RF-17: CUANDO el resultado es `verified`, `mismatch` o `not_found`, EL SISTEMA guarda en caché
  los registros y candidatos obtenidos con `fetchedAt` en UTC.
- RF-18: EL SISTEMA no guarda en caché `invalid_isbn`, respuestas `503` ni resultados parciales
  de proveedores caídos.
- RF-19: MIENTRAS hay una consulta en curso para un `isbn13`, EL SISTEMA no lanza consultas
  simultáneas duplicadas a los proveedores para ese mismo ISBN.
- RF-20: CUANDO el usuario elige un candidato, EL SISTEMA propone su título, autoría y portada
  (solo si es `https`), recalcula el estado contra el ISBN consultado y no guarda nada hasta que
  el usuario confirme.
- RF-21: CUANDO cambian el título o la autoría después de una consulta, EL SISTEMA recalcula
  `verified` o `mismatch` con los registros ya obtenidos antes de guardar.
- RF-22: CUANDO cambia el ISBN de un libro existente, EL SISTEMA descarta `registryTitle`,
  `registryAuthors`, `registrySynopsis` y `differences` anteriores, y vuelve a validar antes de
  guardar.
- RF-23: SI llega una respuesta de consulta después de que el usuario haya cambiado el ISBN,
  ENTONCES EL SISTEMA descarta esa respuesta y no modifica el estado del ISBN actual.

### Sin ISBN y guardado

- RF-24: CUANDO el usuario envía un libro sin ISBN y elige un motivo válido (`self_published`,
  `old` o `unknown`), EL SISTEMA devuelve `no_isbn`, marca `isSelfPublished: true`, guarda el
  motivo y no consulta proveedores.
- RF-25: SI el usuario envía un libro sin ISBN sin un motivo válido, ENTONCES EL SISTEMA
  rechaza el guardado con un error de validación y no asigna el estado `no_isbn`.
- RF-26: Ningún estado de validación distinto de `invalid_isbn` impide guardar: `mismatch`,
  `not_found` y `no_isbn` se guardan con su aviso. La falta de motivo en un libro sin ISBN es un
  error de entrada, no un estado de validación.
- RF-27: CUANDO la consulta termina en `503`, EL SISTEMA no guarda el libro, no registra un
  estado de validación, no lo marca como `not_found` y pide reintentar. Un `503` no es un estado
  de validación, pero aborta el guardado hasta que haya una respuesta concluyente.
- RF-28: EL SISTEMA registra `checkedAt` y `fetchedAt` como instantes UTC en ISO 8601 y no los
  usa en cálculos de negocio.
- RF-29: EL SISTEMA realiza el cálculo del checksum y todas las consultas a proveedores en el
  servidor; el navegador solo muestra el resultado y nunca llama a Open Library o Google Books
  ni recibe la clave de Google Books.
- RF-30: EL SISTEMA no devuelve `verified` por el solo hecho de que el checksum sea válido;
  exige un registro real con ISBN coincidente y los datos de coincidencia.
- RF-31: EL SISTEMA descarta cualquier `coverUrl` que no use `https` y limpia los textos del
  proveedor antes de mostrarlos o guardarlos.
- RF-32: CUANDO el registro exacto incluye sinopsis, EL SISTEMA la devuelve como
  `registrySynopsis` opcional en `verified` y `mismatch`; su ausencia, su longitud excesiva o un
  fallo al recuperarla no alteran el estado ni invalidan la consulta.

## Requisitos no funcionales

- **Rendimiento local**: normalización y checksum terminan en menos de 10 ms y no hacen red.
- **Tiempo de consulta**: cada proveedor tiene un timeout configurable (3 s por defecto) y la
  consulta completa tiene un presupuesto máximo acotado (8 s por defecto), sin quedarse colgada.
  Las consultas son secuenciales: Open Library y, solo si hace falta, Google Books.
- **Caché**: TTL de 30 días desde `fetchedAt`; una entrada vencida se ignora y se refresca. No
  hay refresco manual en esta iteración, tampoco para `not_found`.
- **Disponibilidad**: la caída de un proveedor nunca se presenta como `not_found`.
- **Idempotencia**: el mismo ISBN y los mismos datos producen el mismo estado, salvo que cambie
  el registro del proveedor.
- **Idioma**: códigos y valores de estado en inglés; mensajes de interfaz y errores en español.
- **Interfaz**: cada estado se comunica con icono y texto, no solo con color; el resultado se
  anuncia con `aria-live="polite"`; nunca se promete "ISBN oficial".
- **Dependencias**: no se añaden librerías nuevas sin aprobación; se usan las del stack.
- **Observabilidad**: logs con proveedor, resultado y latencia; nunca la clave de Google Books,
  el cuerpo crudo ni datos del formulario.
- **Contrato**: los estados y campos se definen una sola vez y se comparten entre servidor y
  cliente, sin duplicar reglas ni números mágicos.

## Casos límite

- ISBN vacío o solo con espacios: se trata como libro sin ISBN y exige un motivo válido; no se
  llama a ningún proveedor.
- `0-306-40615-2`: ISBN-10 válido; se convierte a `9780306406157` y se consulta con esa forma.
- `978-0-306-40615-7`: ISBN-13 válido; produce el mismo `isbn13` que el caso anterior.
- Un dígito cambiado que rompe el checksum, en cualquiera de las dos formas: `invalid_isbn`; no
  hay consulta ni caché.
- ISBN-10 con `X` final válida (`0-8044-2957-X`) y con `x` minúscula: se aceptan y se convierten.
- ISBN con ceros a la izquierda: se conservan como texto; nunca se interpretan como número.
- Longitud 9, 11, 12 o 14, letras, puntos, barras, emojis o una cadena muy larga:
  `invalid_isbn`; el prefijo "ISBN" también se rechaza en esta iteración.
- ISBN válido que no existe en ningún proveedor: `not_found`, se guarda con aviso.
- Proveedor que devuelve cero resultados: se considera respuesta válida sin registro.
- Varias ediciones o candidatos duplicados: se deduplican, se puntúan y se muestran como máximo
  cinco, sin seleccionar el primero.
- Candidato con ISBN distinto o sin ISBN: puede mostrarse como candidato, pero no produce
  `verified` para el ISBN consultado.
- Registro con ISBN coincidente pero título o autoría distintos: `mismatch` con la lista de
  diferencias.
- Un proveedor caído y el otro sin registro: `not_found` si el que respondió completó una
  consulta válida; `503` solo si ninguno pudo completarla.
- Ambos proveedores caídos, con timeout, `5xx`, `429` o JSON ilegible: `503`, sin caché y con
  posibilidad de reintentar.
- Caché vencida, corrupta o de otro ISBN: se ignora y se vuelve a consultar.
- Dos consultas simultáneas del mismo ISBN: solo se hace una llamada a proveedores y ambas
  reciben el mismo resultado.
- El usuario cambia el ISBN mientras hay una consulta en curso: la respuesta antigua se descarta
  y no pisa el estado del ISBN nuevo.
- El usuario cambia el título o la autoría después de la consulta: el estado se recalcula antes
  de guardar, sin volver a llamar a los proveedores si la caché sigue vigente.
- Título o autoría del proveedor con HTML, scripts o longitud desmedida: se tratan como texto,
  se limpian y se recortan; nunca se ejecutan.
- Portada con URL `http`: se descarta; nunca se guarda una URL insegura.
- Libro sin ISBN sin motivo: se rechaza el guardado aunque el resto de campos sea válido.
- Entrada de caché de `not_found` vigente: se devuelve `not_found` sin llamar a proveedores
  hasta que expire; no hay refresco manual.

## Fuera de alcance

- Implementación visual del formulario y de las pantallas de detalle (spec de frontend).
- Persistencia CRUD de libros, unicidad de ISBN y migraciones (spec de libros).
- Autenticación, cuentas, permisos y multiusuario.
- Escaneo de códigos de barras, importación masiva o CSV y edición por lotes.
- Nuevos proveedores, scraping, bases oficiales de pago o promesa de "ISBN oficial".
- Corrección manual de los datos del proveedor más allá de elegir un candidato.
- Traducciones distintas del español.
- Despliegue, backups y monitorización en producción.

## Nota de seguridad

- **Validación en la frontera**: el ISBN se valida con Zod y con el checksum antes de usarse; se
  limita su longitud y se codifica al construir la URL del proveedor.
- **Sin confianza en el cliente**: el navegador no calcula el checksum ni llama a los
  proveedores; todas las consultas pasan por el servidor.
- **Secretos**: la clave de Google Books vive solo en el entorno del servidor; nunca se envía al
  navegador ni se escribe en logs.
- **SSRF**: solo se usan URLs fijas de Open Library y Google Books con `https`; no se aceptan
  URLs del usuario. `coverUrl` solo se guarda si es `https`.
- **Inyección**: el ISBN canónico se pasa como parámetro codificado; no se concatenan consultas
  ni se interpreta el JSON del proveedor como código.
- **Abuso**: el endpoint de consulta tiene rate limit y devuelve `429`; el tamaño de entrada está
  limitado y los candidatos se recortan a cinco.
- **Datos**: a los proveedores solo se envía el ISBN; título, autoría y notas no salen del
  sistema. El JSON crudo del proveedor queda en la caché, no en el libro.
- **Errores y logs**: sin stack traces, sin URLs con clave, sin cuerpos completos y sin detalles
  internos de Mongoose o del proveedor. ISBN, proveedor, resultado y latencia son suficientes.
- **A01/A07**: no hay autenticación porque hay una única biblioteca; el endpoint no expone
  operaciones de escritura ni campos innecesarios y está limitado por tasa.

## Criterios de finalización

- Todos los RF tienen al menos un test automatizado en verde.
- Checksum cubierto con: ISBN-10 válido (`0-306-40615-2`), su ISBN-13 (`978-0-306-40615-7`),
  ISBN-10 con `X`, un dígito cambiado que rompe el checksum, guiones/espacios, `x` minúscula y
  ceros a la izquierda.
- Normalización y conversión cubiertas con casos válidos e inválidos; mismo `isbn13` para ambas
  formas del mismo libro.
- Proveedores simulados para: registro encontrado, sin resultados, timeout, `5xx`, `429`, JSON
  ilegible y varias ediciones. La caché se prueba con acierto, fallo, expiración y entrada
  corrupta.
- Flujo manual con ISBN real: `verified`, `mismatch`, `not_found`, `no_isbn` e `invalid_isbn`;
  caída simulada de proveedores con `503`.
- `pnpm test` y `pnpm check` en verde; contrato compartido y OpenAPI actualizados.
- Documentación (`MEMORY.md`, `HANDOFF.md`, changelog y glosario) actualizada y cambios sin
  commitear.

## Dudas abiertas

Ninguna. Resueltas el 30/11/2026:

- **Coincidencia**: `verified` exige título con similitud ≥ `0,9` y al menos un autor
  coincidente; año, editorial y colección son diferencias informativas.
- **Resultado mixto**: `not_found` si al menos un proveedor completó una consulta válida; `503`
  solo si ninguno pudo completarla.
- **Guardado con `503`**: se bloquea, no se asigna estado de validación y se pide reintentar.
- **Google Books**: solo se consulta como respaldo, cuando Open Library no devuelve un registro
  o falla.
- **Candidato**: al elegirlo se proponen título, autoría y portada `https`, se recalcula el
  estado y se espera confirmación antes de guardar.
- **Caché de `not_found`**: 30 días, sin refresco manual en esta iteración.
- **Tiempos**: 3 s por proveedor, 8 s de presupuesto total y consultas secuenciales.
- **Entrada**: solo guiones y espacios, con `x` minúscula aceptada; el prefijo "ISBN", puntos,
  barras y otros caracteres se rechazan como `invalid_isbn`.
