# Spec 006 — Búsqueda externa y alta desde resultados

Estado: implementada

Aprobada el 01/12/2026 tras la clarificación con el mantenedor e implementada el 01/12/2026.

## Contexto y objetivo

BookVault ya permite mantener la biblioteca a mano: alta, consulta, edición y borrado, con
validación ISBN en el servidor. Pero para añadir un libro hay que conocer de antemano su ISBN o
escribir todos los datos. Eso deja fuera el caso más habitual: saber qué libro se quiere leer,
buscar por título o autoría y decidir cuáles añadir.

Esta spec define una búsqueda externa de descubrimiento: el usuario busca por ISBN, título o
autoría, el sistema consulta Open Library y Google Books, mezcla y deduplica los resultados y
ofrece una lista de libros que puede añadir directamente a su biblioteca. El objetivo es reducir
la fricción del alta sin perder la trazabilidad: el servidor sigue calculando la validación y el
usuario siempre ve con qué estado se ha guardado el libro.

La spec 004 excluye expresamente los cambios de API, contratos y OpenAPI, y también la importación
masiva. Por eso esta funcionalidad se especifica aparte y no se añade a la 004.

## Usuarios / actores

- **Usuario final**: única persona que mantiene la biblioteca. Busca libros que no tiene, revisa
  los resultados y añade los que le interesan.
- **Mantenedor/desarrollador**: necesita un contrato verificable, estados claros, límites de uso
  de las fuentes externas y una interfaz coherente con el resto de la aplicación.
- **Open Library y Google Books**: fuentes externas de solo lectura. Reciben únicamente la
  consulta bibliográfica y nunca datos personales del usuario.
- **API de BookVault**: actor interno que consulta las fuentes, mezcla resultados, comprueba
  duplicados y guarda los libros con la validación calculada en el servidor.

## Historias de usuario

- HU-1. Como usuario, quiero buscar libros por ISBN, título o autoría para encontrar obras que
  todavía no están en mi biblioteca.
- HU-2. Como usuario, quiero ver resultados de ambas fuentes en una sola lista para no tener que
  repetir la búsqueda en cada una.
- HU-3. Como usuario, quiero saber si un resultado ya está en mi biblioteca para no duplicarlo.
- HU-4. Como usuario, quiero añadir un resultado con ISBN en una sola acción y saber con qué
  estado de validación se ha guardado.
- HU-5. Como usuario, quiero añadir un resultado sin ISBN eligiendo el motivo para no perder
  libros antiguos o autoeditados.
- HU-6. Como usuario, quiero distinguir “no hay resultados” de “una fuente no responde” para saber
  si merece la pena reintentar.
- HU-7. Como usuario, quiero entender cuántos resultados hay y si la lista está limitada, para
  afinar la búsqueda si hace falta.
- HU-8. Como usuario, quiero usar la búsqueda con teclado, con lector de pantalla y en móvil sin
  scroll horizontal.
- HU-9. Como usuario, quiero que un fallo al añadir no me haga perder el resultado ni me obligue a
  buscar otra vez.

## Definiciones

- **Búsqueda externa**: consulta a fuentes bibliográficas que no forman parte del catálogo local.
- **Fuente o proveedor**: Open Library o Google Books.
- **Resultado combinado**: libro que aparece en una o ambas fuentes tras mezclar, deduplicar y
  fusionar los datos.
- **Ventana de búsqueda**: conjunto acotado de resultados que se pide a cada fuente para una
  consulta. El sistema no pagina indefinidamente en las fuentes.
- **Resultado truncado**: alguna fuente tenía más resultados que la ventana consultada.
- **Resultado degradado**: una de las fuentes no respondió y la lista puede estar incompleta.
- **Alta directa**: guardar un resultado desde la lista sin pasar por el formulario manual.
- **ISBN canónico**: ISBN-13 normalizado que identifica el libro cuando tiene ISBN.
- **`alreadyInLibrary`**: marca que indica que el ISBN del resultado ya existe en la biblioteca.
- **Motivo de ausencia de ISBN**: `self_published`, `old` o `unknown`, elegido por el usuario.
- **Estado de validación**: `verified`, `mismatch`, `not_found` o `no_isbn`, calculado siempre por
  el servidor al guardar.

## Requisitos funcionales (EARS)

### Búsqueda y fuentes

- RF-1: EL SISTEMA ofrece buscar libros externos por título, por autoría o por ISBN.
- RF-2: CUANDO el usuario envía una búsqueda, EL SISTEMA realiza una sola petición por acción y
  nunca consulta mientras se escribe ni en cada pulsación.
- RF-3: EL SISTEMA valida la consulta en el servidor con los límites compartidos: texto
  obligatorio, longitud máxima, modo válido, página y tamaño de página dentro de rango.
- RF-4: SI la consulta está vacía o solo contiene espacios, ENTONCES EL SISTEMA la rechaza con un
  error de validación y no consulta ninguna fuente.
- RF-5: CUANDO la búsqueda es por ISBN, EL SISTEMA normaliza el identificador y comprueba el
  checksum antes de consultar; si no es válido, responde `invalid_isbn` y no consulta fuentes.
- RF-6: CUANDO la búsqueda es por título o autoría, EL SISTEMA consulta Open Library y Google
  Books y combina sus resultados.
- RF-7: CUANDO la búsqueda es por ISBN, EL SISTEMA reutiliza la consulta de ISBN existente, su
  caché de 30 días y su orden de fuentes; no mezcla la búsqueda por texto con el registro exacto.
- RF-8: EL SISTEMA consulta las fuentes solo desde el servidor. El navegador nunca llama a Open
  Library ni a Google Books y nunca recibe claves de proveedor.
- RF-9: EL SISTEMA construye las consultas externas con URLs fijas, codifica el texto del usuario
  y no acepta URLs proporcionadas por el cliente.
- RF-10: SI una fuente falla por timeout, error de red, `5xx`, `429` o respuesta ilegible, ENTONCES
  EL SISTEMA usa la otra fuente y marca el resultado como degradado, sin confundirlo con “sin
  resultados”.
- RF-11: SI ambas fuentes fallan, ENTONCES EL SISTEMA responde `503` y no devuelve una lista vacía.
- RF-12: SI ambas fuentes responden y no hay coincidencias, ENTONCES EL SISTEMA responde una lista
  vacía con estado correcto, no un error.
- RF-13: EL SISTEMA limita la ventana de búsqueda a un máximo de resultados por fuente y por
  petición, acorde con el máximo que admite cada proveedor.
- RF-14: CUANDO una fuente devuelve más resultados que la ventana consultada, EL SISTEMA indica que
  la lista está truncada para que el usuario pueda afinar la búsqueda.
- RF-15: EL SISTEMA aplica un límite de peticiones específico a la búsqueda externa y responde
  `429` cuando se supera.

### Mezcla, deduplicación y presentación

- RF-16: EL SISTEMA mezcla los resultados de ambas fuentes respetando su orden de relevancia y
  evitando que una fuente desplace por completo a la otra.
- RF-17: EL SISTEMA deduplica por ISBN canónico cuando existe; si no existe, deduplica por título
  y autoría normalizados.
- RF-18: CUANDO dos resultados comparten ISBN, EL SISTEMA los fusiona en uno y conserva las
  fuentes en las que aparece.
- RF-19: CUANDO dos resultados tienen ISBN distintos, EL SISTEMA los considera ediciones distintas
  y no los fusiona aunque el título coincida.
- RF-20: CUANDO un resultado sin ISBN coincide con otro que sí lo tiene por título y autoría, EL
  SISTEMA los fusiona y conserva el ISBN.
- RF-21: EL SISTEMA devuelve por cada resultado título, autoría, ISBN cuando exista, año,
  editorial, portada cuando sea `https`, fuentes en las que aparece y `alreadyInLibrary`.
- RF-22: EL SISTEMA calcula `alreadyInLibrary` comparando el ISBN del resultado con el catálogo y
  no expone ningún otro dato del libro existente.
- RF-23: EL SISTEMA no marca duplicados por título o autoría cuando no hay ISBN; esa limitación se
  comunica en la interfaz.
- RF-24: EL SISTEMA pagina sobre el conjunto mezclado y devuelve página, tamaño, total y total de
  páginas, además de los indicadores de truncado y degradación.
- RF-25: SI la página solicitada supera la última disponible, ENTONCES EL SISTEMA muestra la última
  página y no una pantalla vacía.
- RF-26: EL SISTEMA ordena el registro exacto de una búsqueda por ISBN antes que las demás
  ediciones.

### Alta directa

- RF-27: CUANDO el usuario añade un resultado con ISBN, EL SISTEMA lo guarda con los datos del
  resultado y el servidor vuelve a validar el ISBN; el cliente no envía ni decide el estado de
  validación.
- RF-28: CUANDO el usuario añade un resultado sin ISBN, EL SISTEMA exige elegir un motivo
  (`self_published`, `old` o `unknown`) y no deduce el motivo por su cuenta.
- RF-29: SI faltan los datos obligatorios o el motivo, ENTONCES EL SISTEMA no guarda y muestra el
  error junto al resultado.
- RF-30: EL SISTEMA impide envíos duplicados mientras una alta está en curso.
- RF-31: CUANDO el alta termina, EL SISTEMA muestra el estado de validación calculado
  (`verified`, `mismatch`, `not_found` o `no_isbn`) y un enlace a la ficha del libro.
- RF-32: `mismatch`, `not_found` y `no_isbn` no bloquean el alta; el usuario ve el aviso y puede
  corregir el libro después desde la ficha.
- RF-33: SI el ISBN ya existe en la biblioteca, ENTONCES EL SISTEMA responde `409`, marca el
  resultado como ya presente y no crea un duplicado.
- RF-34: SI el alta falla por límite de peticiones, servicio no disponible o red, ENTONCES EL
  SISTEMA conserva el resultado y ofrece reintentar sin volver a buscar.
- RF-35: SI el alta falla por un ISBN inválido, ENTONCES EL SISTEMA no guarda el libro y muestra un
  error claro; un ISBN con checksum inválido nunca se guarda.
- RF-36: CUANDO el alta termina correctamente, EL SISTEMA invalida el listado de la biblioteca y
  refleja que el resultado ya está añadido.
- RF-37: EL SISTEMA advierte de que los datos proceden de una fuente externa y de que el servidor
  volverá a comprobar el ISBN al guardar.
- RF-38: EL SISTEMA no abre un formulario intermedio en el alta directa; la edición posterior se
  hace desde la ficha, como en el resto de la aplicación.

### Interfaz, estados y accesibilidad

- RF-39: EL SISTEMA ofrece el acceso a la búsqueda externa desde la cabecera del listado, con una
  acción secundaria clara, y usa una ruta propia.
- RF-40: EL SISTEMA refleja en la URL el texto, el modo y la página; al recargar o usar atrás y
  adelante se restaura la misma búsqueda.
- RF-41: SI la URL contiene parámetros inválidos, ENTONCES EL SISTEMA los descarta y usa los
  valores por defecto sin romper la pantalla.
- RF-42: EL SISTEMA cubre los estados inicial, carga, vacío, sin resultados, truncado, degradado y
  error con reintento.
- RF-43: MIENTRAS se carga la búsqueda, EL SISTEMA muestra esqueletos planos con la altura de las
  filas reales, sin shimmer.
- RF-44: EL SISTEMA muestra cada resultado con portada o sustituto, título, autoría, año,
  editorial, ISBN en tipografía monoespaciada, fuentes y acciones.
- RF-45: EL SISTEMA distingue los resultados ya presentes con un badge de texto e icono, nunca solo
  con color.
- RF-46: EL SISTEMA anuncia con `aria-live` el número de resultados, los cambios de página y el
  resultado de cada alta.
- RF-47: EL SISTEMA mantiene foco visible, etiquetas visibles, orden de foco correcto y objetivos
  táctiles de al menos 40 × 40 px.
- RF-48: EL SISTEMA usa exclusivamente los tokens del sistema visual; sin hex, sombras, degradados
  fuera del halo del home, colores de acento ni modo oscuro.
- RF-49: EL SISTEMA se adapta a 375 px y 1280 px sin scroll horizontal; en móvil las filas se
  apilan y las acciones quedan accesibles.
- RF-50: EL SISTEMA actualiza el título del documento con la pantalla activa.
- RF-51: EL SISTEMA traduce los errores a mensajes en español que explican qué pasó y cómo seguir,
  sin códigos internos, trazas ni detalles de los proveedores.

## Requisitos no funcionales

- **Rendimiento**: una búsqueda produce como máximo una petición del navegador y dos consultas
  externas en el servidor; una página siguiente no dispara cascadas de peticiones desde el cliente.
- **Límites**: texto de búsqueda acotado, ventana máxima por fuente, página máxima y rate limit
  específico. Ninguna consulta puede pedir un número ilimitado de resultados.
- **Consistencia**: la validación y `alreadyInLibrary` se calculan en el servidor; el cliente no
  decide estados ni confía en los datos del proveedor como validación.
- **Disponibilidad**: la caída de una fuente no se presenta como “sin resultados”; la caída de
  ambas se presenta como error temporal con reintento.
- **Caché**: la búsqueda por título y autoría no se cachea; la búsqueda por ISBN reutiliza la caché
  existente de consultas ISBN.
- **Persistencia**: no se crean colecciones, campos ni índices nuevos; no hay migración de datos.
- **Idioma**: códigos y valores en inglés; interfaz, mensajes y comentarios en español.
- **Accesibilidad**: contraste AA, navegación por teclado, anuncios `aria-live` y estados que no
  dependen solo del color.
- **Dependencias**: solo las del stack aprobado; no se añaden librerías nuevas.
- **Observabilidad**: logs con modo, fuente, número de resultados, latencia y degradación; nunca la
  consulta completa, el JSON crudo ni datos personales.
- **Documentación**: el contrato se documenta en OpenAPI 3.1 con `200`, `400`, `429` y `503`, y con
  los indicadores de truncado y degradación.
- **Compatibilidad**: navegadores modernos de escritorio y móvil; puntos de control 375, 768 y
  1280 px.

## Casos límite

- Consulta vacía o solo espacios: error de validación, sin consulta externa.
- Consulta con acentos, mayúsculas, comillas o signos: se codifica y se escapa; no se interpreta
  como operador de búsqueda.
- Consulta de más de la longitud máxima: se rechaza o se recorta según el contrato, nunca se envía
  entera a la fuente.
- ISBN con guiones, espacios, `x` minúscula o ISBN-10: se normaliza y se usa el ISBN-13 canónico.
- ISBN con checksum inválido: `400 invalid_isbn`, sin consulta, sin caché y sin guardado.
- ISBN válido sin registro: lista vacía correcta; la interfaz ofrece añadirlo manualmente.
- Búsqueda por título o autoría sin coincidencias: lista vacía, distinta de error.
- Open Library responde y Google Books falla: resultados de Open Library con aviso de degradación.
- Google Books responde y Open Library falla: resultados de Google Books con aviso de degradación.
- Ambas fuentes fallan: `503`, no lista vacía.
- Una fuente devuelve cero y la otra falla: lista vacía con aviso de degradación, no error.
- Mismo ISBN en ambas fuentes: un resultado con las dos fuentes.
- Mismo título con ISBN distintos: dos ediciones distintas.
- Mismo título sin ISBN y con ISBN: se fusionan y se conserva el ISBN.
- Mismo título y autoría sin ISBN en dos libros diferentes: se fusionan; es una limitación conocida.
- Open Library devuelve una obra con varios ISBN: se elige un ISBN-13 válido; el alta directa
  puede acabar en `mismatch` si los datos son de otra edición y el usuario ve el aviso.
- ISBN inválido en un resultado: se trata como resultado sin ISBN o se muestra un error; nunca se
  guarda un ISBN inválido.
- Resultado sin ISBN: el alta exige motivo; sin motivo no se guarda.
- Resultado ya presente: badge y acción deshabilitada; si hay carrera, `409` y se marca.
- Alta con `mismatch` o `not_found`: se guarda con aviso y enlace a la ficha.
- Alta con `503`, `429` o fallo de red: se conserva el resultado y se ofrece reintentar.
- Doble clic en añadir: solo se envía una escritura.
- Más resultados que la ventana consultada: indicador de truncado e invitación a afinar la
  búsqueda; no hay paginación profunda.
- Página solicitada fuera de rango: se corrige a la última disponible.
- Cambio de resultados entre páginas: al no cachear, una fuente puede variar entre peticiones; la
  lista se reconstruye con la ventana actual.
- Portada con `http` o esquema desconocido: se descarta; nunca se pinta ni se guarda.
- Título, autoría, editorial o portada con HTML, scripts o longitud desmedida: se limpian y se
  recortan; nunca se ejecutan.
- Portada que no carga: se muestra el sustituto con el título, sin romper la fila.
- Fallo de la base de datos al calcular duplicados: estado de error con reintento, sin lista a
  medias.
- Ventana estrecha con títulos o autorías largas: se apilan, sin scroll horizontal.

## Fuera de alcance

- Selección múltiple y alta por lotes desde la lista de resultados.
- Edición de los datos del resultado antes de añadirlo; se edita después en la ficha.
- Prellenado del formulario manual desde un resultado.
- Paginación profunda o ilimitada en las fuentes externas.
- Caché de búsquedas por título o autoría.
- Nuevos proveedores, scraping, bases de pago o promesa de “ISBN oficial”.
- Escaneo de códigos de barras, importación/exportación masiva y CSV.
- Autenticación, cuentas, permisos y multiusuario.
- Subida de imágenes; la portada sigue siendo una URL `https`.
- Cambios en los contratos existentes de `/api/books` o `/api/isbn/validate`.
- Modo oscuro, personalización visual e internacionalización.
- Despliegue, backups y e2e con Playwright (spec posterior).

## Nota de seguridad

- **Validación en backend**: la consulta, el modo, la página y el ISBN se validan con los
  esquemas compartidos antes de usarse; el cliente no calcula checksum ni decide estados.
- **A03 inyección**: el texto del usuario se codifica al construir la URL de la fuente; no se
  concatena como consulta ni se interpreta como expresión. Las URLs de proveedor son fijas.
- **A04 diseño inseguro**: ventana máxima por fuente, página máxima, longitud de consulta y timeout
  acotados; no hay bucles de reintento automático.
- **A07 abuso**: la búsqueda externa tiene rate limit específico y responde `429`; cada petición
  consume como máximo dos consultas externas.
- **A09 logs**: no se registra la consulta completa, el JSON crudo del proveedor, la clave de
  Google Books ni datos personales; solo modo, fuente, número de resultados, latencia y
  degradación.
- **A10 SSRF**: solo se llaman URLs fijas de Open Library y Google Books con `https`; no se aceptan
  URLs del usuario. Las portadas solo se usan como `img` si son `https`.
- **A01/A02**: no hay autorización porque existe una única biblioteca; no hay secretos en el
  cliente ni en los resultados. La clave de Google Books, si existe, sigue solo en el servidor.
- **Datos**: a las fuentes solo se envía la consulta bibliográfica; no se envían datos del usuario
  ni el contenido de la biblioteca. `alreadyInLibrary` expone únicamente un booleano.
- **XSS**: los datos de las fuentes se tratan como texto plano; React los escapa y no se inserta
  HTML crudo.
- **Alta directa**: el estado de validación nunca se acepta del resultado; lo recalcula el
  servidor al guardar y un ISBN con checksum inválido no se guarda.

## Criterios de finalización

- Todos los RF tienen al menos un test automatizado o una comprobación manual documentada.
- Flujo completo verificado: búsqueda por título, autoría e ISBN; resultados combinados de ambas
  fuentes; deduplicación; resultado ya presente; alta directa con `verified`, `mismatch` y
  `not_found`; alta sin ISBN con motivo; `409`; `429`; una fuente caída; ambas caídas; truncado;
  paginación; responsive a 375 y 1280 px.
- La consola del navegador está limpia y la pestaña de red no muestra peticiones a Open Library ni
  a Google Books.
- `pnpm test`, `pnpm check` y `pnpm build` en verde.
- OpenAPI actualizado con la nueva ruta y sus respuestas.
- MongoDB MCP confirma que no hay colecciones ni índices nuevos y que la consulta de duplicados no
  expone datos de otros libros.
- `pnpm audit` se anota con la deuda existente, sin vulnerabilidades nuevas.
- `MEMORY.md`, `docs/HANDOFF.md`, `docs/09_CHANGELOG.md` y el informe de la spec actualizados.
- Cambios sin commitear y sin tocar el índice de git.

## Decisiones de clarificación

Tomadas con el mantenedor el 01/12/2026.

| Duda | Decisión |
| --- | --- |
| Spec nueva o modificar la 004 | Spec nueva 006. La 004 excluye cambios de API, contratos, OpenAPI e importación. |
| Alta desde resultados | Alta directa con `POST /api/books`; el servidor revalida y la interfaz muestra el estado resultante. Sin formulario intermedio. |
| Proveedores en título y autoría | Consultar Open Library y Google Books y mezclar los resultados, con deduplicación y fusión de fuentes. |
| Proveedores en ISBN | Mantener la consulta de ISBN existente, su caché de 30 días y su orden de fuentes; no mezclar con la búsqueda por texto. |
| Resultados sin ISBN | Permitirlos; el alta exige que el usuario elija el motivo. |
| Caché de búsquedas | Sin caché nueva para título y autoría; la búsqueda por ISBN reutiliza la caché existente. |
| Entrada en la interfaz | Acción secundaria “Buscar en fuentes” en la cabecera del listado; ruta propia; sin cambiar la barra superior. |
| Ventana de búsqueda | Hasta 40 resultados por fuente y petición, alineado con el máximo de Google Books; se informa de truncado y no se pagina en profundidad. |
| Página de resultados | Página de 10 resultados sobre el conjunto mezclado, con anterior/siguiente y contador. |
| Rate limit | 10 peticiones por minuto para la búsqueda externa, con `429` y reintento manual. |
| Duplicados | Solo por ISBN canónico; los resultados sin ISBN no se comparan por título para no dar falsos positivos. |
| Secuencia | Cerrar la spec 004 antes de implementar la 006. |

## Dudas abiertas

Ninguna. Las decisiones de clarificación están tomadas y la spec se aprobó el 01/12/2026.
