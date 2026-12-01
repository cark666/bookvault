# Spec 007 — Notas y estado de lectura

Estado: aprobada

Aprobada el 01/12/2026 tras la clarificación con el mantenedor. La implementación queda para una
fase posterior; esta spec y su plan son el contrato que se seguirá entonces.

## Contexto y objetivo

BookVault ya guarda la ficha bibliográfica y su validación ISBN, pero no recoge la relación
personal con el libro: qué se quiere recordar de él y si ya se ha leído. Sin esos datos, el
catálogo sirve para comprobar registros, no para usar la biblioteca como una biblioteca personal.

Esta spec añade dos campos al libro: `notes`, un texto libre para anotaciones, y `isRead`, un
booleano de estado de lectura. Ambos aparecen en el alta y en la edición; el estado de lectura
también se puede cambiar en un solo gesto desde el listado, y el catálogo se puede filtrar por
leídos y pendientes.

La funcionalidad no toca la validación ISBN, los proveedores externos, la caché ni el alta desde
resultados de descubrimiento. Las notas son texto personal: no se buscan, no se comparan con el
registro y no influyen en `verified`/`mismatch`.

## Usuarios / actores

- **Usuario final**: única persona que mantiene la biblioteca. Escribe notas, marca libros como
  leídos o pendientes y filtra el catálogo por ese estado.
- **Mantenedor/desarrollador**: necesita un contrato verificable, límites claros, estados de
  error y una interfaz coherente con el sistema visual existente.
- **API de BookVault**: actor interno que valida con Zod, normaliza el texto, persiste los campos
  y devuelve errores uniformes. No consulta fuentes externas por esta funcionalidad.

## Historias de usuario

- HU-1. Como usuario, quiero escribir notas al añadir un libro para recordar por qué lo compré o
  qué espero de él.
- HU-2. Como usuario, quiero editar o borrar esas notas sin perder el resto de la ficha.
- HU-3. Como usuario, quiero marcar un libro como leído al añadirlo o al editarlo.
- HU-4. Como usuario, quiero marcar un libro como leído desde el listado con un solo clic para no
  tener que abrir el formulario.
- HU-5. Como usuario, quiero ver si un libro está leído o pendiente en la biblioteca sin ambigüedad.
- HU-6. Como usuario, quiero filtrar la biblioteca por leídos o pendientes para saber qué me queda.
- HU-7. Como usuario, quiero que el filtro conviva con la búsqueda, el estado de validación y el
  orden, y que la URL conserve el estado.
- HU-8. Como usuario, quiero leer mis notas en la ficha con sus párrafos, sin que se interprete
  como HTML.
- HU-9. Como usuario, quiero que un fallo al cambiar el estado no me deje una fila mintiendo ni me
  obligue a recargar.
- HU-10. Como usuario, quiero usar todo esto con teclado, lector de pantalla y en móvil sin scroll
  horizontal.

## Definiciones

- **Nota**: texto libre y personal que escribe el usuario. No viene de ningún proveedor, no se
  compara con el registro y no participa en la búsqueda del catálogo.
- **Estado de lectura**: `isRead`, booleano que indica si el usuario ya ha leído el libro. No
  distingue “leyendo” de “leído”: solo hay leído o pendiente.
- **Texto plano**: las notas se guardan y se muestran como texto; el HTML se limpia y nunca se
  interpreta.
- **Párrafo**: bloque separado por una línea en blanco. Las notas conservan los párrafos, a
  diferencia de la sinopsis, que se colapsa a un solo bloque.
- **Resumen del listado**: datos mínimos de un libro para pintar una fila. Incluye `isRead` y no
  incluye `notes`.
- **Filtro de lectura**: `read`, con valores `read` (leídos) y `unread` (pendientes). Ausente
  significa todos.
- **Actualización parcial**: en una edición solo cambian los campos enviados; los ausentes se
  conservan y `null` vacía un opcional.

## Requisitos funcionales (EARS)

### Notas

- RF-1: CUANDO se da de alta un libro con notas, EL SISTEMA las guarda limpias, como texto plano y
  conservando sus párrafos.
- RF-2: SI las notas están vacías o solo contienen espacios, ENTONCES EL SISTEMA las guarda como
  ausentes y no como una cadena vacía.
- RF-3: EL SISTEMA admite hasta 20.000 caracteres de entrada y guarda como máximo 4.000; un cuerpo
  que supere la entrada máxima se rechaza con un error de validación y el servicio recorta antes
  de persistir.
- RF-4: EL SISTEMA elimina bloques de script, etiquetas HTML y entidades básicas de las notas y
  nunca las interpreta como HTML al mostrarlas.
- RF-5: CUANDO se editan las notas, EL SISTEMA cambia el campo solo si se envía; `null` las borra y
  un campo ausente las conserva.
- RF-6: EL SISTEMA no incluye las notas en `searchText`, no las compara con el registro ISBN y no
  las usa para calcular `verified` ni `mismatch`.
- RF-7: EL SISTEMA devuelve las notas en la ficha del libro y no las incluye en el resumen del
  listado.

### Estado de lectura

- RF-8: EL SISTEMA guarda `isRead` como booleano y lo devuelve siempre, también en el resumen.
- RF-9: CUANDO se crea un libro sin indicar `isRead`, EL SISTEMA lo guarda como `false`.
- RF-10: CUANDO se edita `isRead`, EL SISTEMA actualiza solo ese campo y conserva el resto de la
  ficha.
- RF-11: CUANDO el usuario pulsa el botón de lectura en el listado, EL SISTEMA envía un `PATCH`
  parcial con `{ isRead }`; no se añade un endpoint nuevo.
- RF-12: MIENTRAS una escritura de lectura está en curso, EL SISTEMA deshabilita el botón y no
  envía una segunda escritura.
- RF-13: SI la escritura de lectura falla, ENTONCES EL SISTEMA revierte el cambio visual, conserva
  el estado anterior y muestra un error con posibilidad de reintentar.
- RF-14: EL SISTEMA no altera la validación ISBN, `checkedAt`, el registro ni las notas al cambiar
  `isRead`.
- RF-15: CUANDO cambia o se quita el ISBN, EL SISTEMA conserva `notes` e `isRead`.
- RF-16: EL SISTEMA devuelve `isRead` tanto en el resumen del listado como en la ficha.

### Filtro de lectura

- RF-17: EL SISTEMA permite filtrar el listado por todos, leídos o pendientes.
- RF-18: EL SISTEMA acepta el parámetro `read=read|unread`; ausente significa todos y un valor
  inválido se descarta sin romper la pantalla.
- RF-19: EL SISTEMA combina el filtro de lectura con la búsqueda, el estado de validación y el
  orden, y vuelve a la primera página cuando cambia.
- RF-20: EL SISTEMA refleja el filtro en la URL y lo restaura al recargar o al usar atrás y
  adelante.
- RF-21: SI el filtro no tiene resultados, ENTONCES EL SISTEMA muestra el estado de “sin
  resultados” con la opción de limpiar filtros, distinto del catálogo vacío.
- RF-22: CUANDO el usuario activa “Limpiar filtros”, EL SISTEMA borra también el filtro de lectura.

### Contrato y errores

- RF-23: EL SISTEMA valida `notes`, `isRead` y el parámetro `read` con Zod en la frontera; un
  `isRead` que no sea booleano, incluido `null`, responde `400`.
- RF-24: EL SISTEMA mantiene el cuerpo uniforme de error con código, mensaje y detalles de
  validación, sin trazas ni detalles internos.
- RF-25: EL SISTEMA no crea colecciones, campos obligatorios nuevos ni índices; los documentos
  antiguos sin `isRead` se leen como `false` sin migración destructiva.

### Interfaz y accesibilidad

- RF-26: EL SISTEMA ofrece en el alta y en la edición un `textarea` de Notas con etiqueta visible,
  ayuda y contador, y un interruptor “Leído” con etiqueta visible.
- RF-27: EL SISTEMA muestra las notas en la ficha como texto plano, conservando los párrafos; si no
  hay notas, omite el bloque sin dejar un hueco vacío.
- RF-28: EL SISTEMA muestra el estado de lectura en la ficha en modo lectura, sin duplicar el botón
  rápido del listado.
- RF-29: EL SISTEMA muestra en cada fila del listado un botón “Leído” o “Pendiente” con icono y
  texto, `aria-pressed`, nombre accesible que incluya el título y un objetivo táctil de al menos
  40 × 40 px.
- RF-30: EL SISTEMA anuncia con `aria-live` el resultado de marcar o desmarcar un libro.
- RF-31: EL SISTEMA no navega a la ficha cuando se pulsa el botón de lectura de una fila.
- RF-32: EL SISTEMA usa exclusivamente los tokens del sistema visual: sin colores de acento,
  sombras, degradados ni modo oscuro.
- RF-33: EL SISTEMA se adapta a 375 px y 1280 px sin scroll horizontal; en móvil el botón y el
  filtro siguen siendo accesibles.
- RF-34: EL SISTEMA mantiene foco visible, navegación por teclado, orden de foco correcto y respeto
  a `prefers-reduced-motion`.

## Requisitos no funcionales

- **Consistencia**: el servidor normaliza las notas y decide el valor guardado; el cliente no
  inventa el estado de lectura ni escribe `notes` en `searchText`.
- **Rendimiento**: el filtro por `isRead` no requiere índice para una biblioteca personal; el
  listado sigue paginado y no trae `notes`.
- **Límites**: 4.000 caracteres guardados, 20.000 de entrada, texto de búsqueda y página con los
  máximos ya existentes.
- **Idioma**: códigos y valores en inglés (`notes`, `isRead`, `read`, `unread`); interfaz, mensajes
  y comentarios en español.
- **Documentación**: OpenAPI 3.1 refleja `notes` e `isRead` en alta, PATCH, ficha y resumen, y el
  parámetro `read` en el listado.
- **Dependencias**: ninguna librería nueva; todo se resuelve con Zod, Mongoose, React y los
  componentes existentes.
- **Accesibilidad**: contraste AA, textos visibles, `aria-pressed`, `aria-live` y estados que no
  dependen solo del color.
- **Observabilidad**: los errores se registran sin el contenido de las notas ni datos personales.
- **Compatibilidad**: navegadores modernos de escritorio y móvil; puntos de control 375, 768 y
  1280 px.

## Casos límite

- Notas vacías o solo espacios: se guardan como ausentes.
- Notas con más de 20.000 caracteres de entrada: `400 validation_error`.
- Notas entre 4.000 y 20.000: se recortan a 4.000 al guardar.
- Notas con HTML, `<script>`, entidades o longitud desmedida: se limpian y se guardan como texto.
- Notas con `\r\n`, párrafos múltiples, emoji o caracteres fuera del plano básico: se normalizan y
  se recortan por puntos de código.
- `notes: null` en un PATCH: borra las notas.
- `notes` ausente en un PATCH: conserva las notas.
- `isRead` ausente en un documento antiguo: se lee como `false`.
- `isRead: null`, `"true"`, `1` o cualquier valor no booleano: `400`.
- PATCH con solo `{ isRead: true }`: es válido y no cae en “no hay campos que actualizar”.
- Doble clic en el botón de lectura: una sola escritura mientras está pendiente.
- Fallo de red o `503` al cambiar la lectura: se revierte la fila y se muestra el error.
- Libro borrado en otra pestaña: el `PATCH` responde `404`; la fila se reconcilia y se avisa.
- Cambio rápido leído/pendiente: la última escritura gana y la caché se reconcilia con la
  respuesta del servidor.
- Cambio o retirada de ISBN: `notes` e `isRead` se conservan.
- Alta desde descubrimiento sin los campos nuevos: `notes` ausente e `isRead: false`.
- Filtro `read` con valor desconocido: se descarta y se muestran todos.
- Filtro combinado con búsqueda y estado: se aplican los tres a la vez.
- Filtro sin resultados: “sin resultados” con “Limpiar filtros”, no catálogo vacío.
- Página fuera de rango con filtro: se corrige a la última disponible.
- Fila con botón de lectura y título largo: no hay scroll horizontal ni se rompe la fila.
- Respuesta antigua sin `isRead`: el repositorio lo normaliza a `false` antes de validar el
  contrato.

## Fuera de alcance

- Ordenar el listado por estado de lectura.
- Estados intermedios como “leyendo”, progreso de lectura, fechas de inicio o fin y historial.
- Valoraciones, etiquetas, listas, préstamos y recomendaciones.
- Buscar dentro de las notas o incluirlas en `searchText`.
- Incluir `notes` en el resumen del listado.
- Botón de lectura en la ficha: allí solo se muestra el estado.
- Edición masiva, importación o exportación de notas.
- Migración o backfill de `isRead`; el valor ausente se interpreta como `false`.
- Índices nuevos para `isRead`.
- Autenticación, cuentas, permisos y multiusuario.
- Modo oscuro, personalización visual e internacionalización.
- Cambios en la validación ISBN, en los proveedores o en la búsqueda de descubrimiento.

## Nota de seguridad

- **Validación en backend**: `notes`, `isRead` y `read` se validan con Zod antes de usarse; el
  cliente no decide el valor guardado ni el estado de lectura.
- **A01**: no hay autorización porque existe una única biblioteca; el resumen no expone `notes` y
  la ficha solo devuelve el libro pedido.
- **A03**: las notas se tratan como texto plano, se limpian de HTML y no se concatenan en
  consultas; el filtro se aplica con un valor enumerado.
- **A04**: límites de entrada y de guardado, body limitado y paginación con máximo ya existente.
- **A05/A07**: se mantienen helmet, CORS restringido, Swagger desactivado en producción y el rate
  limit global; el cambio de lectura usa el `PATCH` existente.
- **A09**: no se registran las notas, el cuerpo completo ni datos personales; los errores salen
  sin trazas.
- **A10**: esta funcionalidad no hace peticiones externas ni acepta URLs; no cambia la superficie
  SSRF.
- **XSS**: las notas se limpian y se muestran como texto; React las escapa y no se inserta HTML
  crudo.
- **Datos**: `isRead` es un booleano y `notes` es texto del propio usuario; no se envían a
  proveedores externos.

## Criterios de finalización

- Todos los RF con al menos un test automatizado en verde.
- Flujo manual: alta con notas y leído, edición de notas, borrado de notas con `null`, cambio
  rápido leído/pendiente, filtro leídos/pendientes combinado con búsqueda y estado, ficha con
  notas y estado.
- `pnpm test`, `pnpm check` y `pnpm build` en verde.
- OpenAPI actualizado con `notes`, `isRead` y `read`, y `/openapi.json` válido.
- Chrome DevTools: consola limpia, sin peticiones externas nuevas, responsive a 375 y 1280 px y
  estados de carga, vacío, sin resultados y error.
- MongoDB MCP: documentos con `notes`/`isRead`, sin colecciones ni índices nuevos.
- `pnpm audit` anotado con la deuda existente, sin vulnerabilidades nuevas.
- `MEMORY.md` y `HANDOFF.md` actualizados; cambios sin commitear y sin tocar el índice.

## Decisiones de clarificación

Tomadas con el mantenedor el 01/12/2026.

| Duda | Decisión |
| --- | --- |
| Spec nueva o modificar la 003/004 | Spec nueva 007. La 003 excluye notas e historial de lectura y la 004 excluye cambios de contrato. |
| Secuencia | Documentar la 007 al cerrar la 006; la implementación se hará después. |
| Límite de notas | 4.000 caracteres guardados y 20.000 de entrada, con contador de 4.000 en el formulario. |
| Párrafos | Se conservan los saltos de párrafo; no se reutiliza el colapsado de la sinopsis. |
| Modelo de lectura | Booleano `isRead`, por defecto `false`; sin estados intermedios. |
| Botón rápido | Actualización optimista con rollback y un solo `PATCH` por acción. |
| Ubicación del botón | Solo en el listado; la ficha muestra el estado en modo lectura. |
| Filtro | Solo filtro leídos/pendientes; sin orden nuevo por estado de lectura. |
| Búsqueda | Las notas no entran en `searchText` ni en la búsqueda del catálogo. |
| Resumen | Incluye `isRead` y no incluye `notes`. |
| Persistencia | Sin colecciones, índices ni migración; `isRead` ausente se lee como `false`. |
| Revert de la implementación | Copia de seguridad y restauración selectiva de los archivos tocados; sin git destructivo. |
| Documentación de cierre | `HANDOFF.md` sí; `09_CHANGELOG.md` no hasta que el código se implemente. |

## Dudas abiertas

Ninguna. Las decisiones de clarificación están tomadas y la spec se aprobó el 01/12/2026.
