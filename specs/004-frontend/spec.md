# Spec 004 — Interfaz de la biblioteca

Estado: implementada

Aprobada el 30/11/2026 tras la clarificación con el mantenedor e implementada el 01/12/2026.

## Contexto y objetivo

El catálogo ya funciona por API: se pueden crear, listar, buscar, filtrar, abrir, editar y borrar
libros, y el servidor calcula la validación ISBN. Pero BookVault todavía no tiene interfaz, así que
la única forma de usar esa capacidad es llamar a la API a mano. Esta spec define la experiencia
visible: la estructura de navegación, el listado de la biblioteca, la ficha de un libro y el
formulario de alta y edición con búsqueda por ISBN.

El objetivo es que una persona pueda mantener su biblioteca sin conocer la API y sin perder la
trazabilidad de la validación: cada libro muestra siempre su estado, el motivo cuando no hay ISBN y
las diferencias cuando el registro no coincide. La interfaz consume el contrato existente; no
cambia reglas de negocio ni consulta proveedores externos desde el navegador.

## Usuarios / actores

- **Usuario final**: única persona que mantiene la biblioteca. Busca, añade, consulta, corrige y
  borra libros.
- **Mantenedor/desarrollador**: necesita pantallas verificables, estados de carga, vacío y error
  claros, y una interfaz que respete el sistema visual y los contratos compartidos.
- **API de BookVault**: actor interno que valida ISBN, persiste libros y devuelve errores
  uniformes. Es la única salida de red de la interfaz.

## Historias de usuario

- HU-1. Como usuario, quiero ver mi biblioteca paginada para saber qué libros tengo.
- HU-2. Como usuario, quiero buscar por título, autoría o ISBN para encontrar un libro sin
  recorrer el catálogo entero.
- HU-3. Como usuario, quiero filtrar por estado de validación y cambiar el orden para revisar los
  libros que necesitan atención.
- HU-4. Como usuario, quiero añadir un libro con ISBN y ver el resultado de la comprobación para
  saber si el catálogo es fiable.
- HU-5. Como usuario, quiero añadir un libro sin ISBN indicando el motivo para no perder libros
  antiguos o autoeditados.
- HU-6. Como usuario, quiero abrir la ficha de un libro para consultar todos sus datos, su sinopsis
  y su validación.
- HU-7. Como usuario, quiero editar un libro y que al cambiar el ISBN se revalide y se avise de que
  se descartan los datos del registro anterior.
- HU-8. Como usuario, quiero borrar un libro con una confirmación clara para no eliminarlo por
  error.
- HU-9. Como usuario, quiero entender qué significa cada estado de validación y qué datos difieren
  del registro.
- HU-10. Como usuario, quiero usar la aplicación con teclado, con lector de pantalla y en móvil sin
  scroll horizontal.
- HU-11. Como usuario, quiero saber qué ha fallado y cómo reintentar cuando la API no responde.

## Definiciones

- **Shell**: estructura común de todas las pantallas: barra superior y contenedor. No hay menú
  lateral ni landing.
- **Listado**: pantalla principal en `/` con cabecera, buscador, filtros, contador, filas de libro y
  paginación.
- **Ficha**: pantalla de solo lectura con todos los datos de un libro.
- **Formulario**: pantalla de alta o edición de un libro. En alta parte vacía; en edición parte con
  los datos actuales.
- **Aviso de validación**: bloque que presenta el estado (`verified`, `mismatch`, `not_found`,
  `no_isbn`), la fecha de comprobación y, cuando existen, las diferencias o el motivo de ausencia de
  ISBN.
- **Datos del registro**: título, autoría, sinopsis, año, editorial y portada que devolvió la fuente
  ISBN para el ISBN consultado.
- **Candidato**: edición alternativa que la API devuelve al no encontrar el ISBN exacto. Nunca se
  guarda sin que el usuario lo elija.
- **Estado de pantalla**: carga, vacío, sin resultados o error. Toda pantalla que pide datos debe
  cubrir los cuatro cuando apliquen.
- **Cambio sin guardar**: cualquier modificación del formulario que todavía no se ha enviado.

## Requisitos funcionales (EARS)

### Shell y navegación

- RF-1: EL SISTEMA muestra en todas las pantallas una barra superior de 64 px con la marca, el
  enlace "Biblioteca" y el botón primario "Añadir libro".
- RF-2: CUANDO se activa la marca o el enlace "Biblioteca", EL SISTEMA navega al listado.
- RF-3: EL SISTEMA usa el listado como pantalla de inicio; no existe una landing intermedia.
- RF-4: EL SISTEMA expone las rutas `/` (listado), `/books/new` (alta), `/books/:id` (ficha) y
  `/books/:id/edit` (edición).
- RF-5: SI la ruta no existe, ENTONCES EL SISTEMA muestra una pantalla de página no encontrada con
  un enlace al listado.
- RF-6: EL SISTEMA mantiene la marca y el botón "Añadir libro" en móvil y oculta el enlace
  "Biblioteca" cuando no cabe, sin menú hamburguesa.
- RF-7: EL SISTEMA actualiza el título del documento con la pantalla activa.
- RF-8: EL SISTEMA coloca el foco en el título principal al cambiar de pantalla y lo mantiene en el
  campo correspondiente al abrir un formulario de edición.

### Listado

- RF-9: CUANDO se abre el listado sin parámetros, EL SISTEMA pide la primera página con el tamaño y
  el orden por defecto del contrato.
- RF-10: EL SISTEMA muestra cada libro con portada o sustituto, título, autoría, ISBN cuando
  exista, badge de estado y acciones "Editar" y "Eliminar".
- RF-11: CUANDO se activa una fila, EL SISTEMA abre su ficha; las acciones de fila no disparan la
  navegación.
- RF-12: CUANDO se envía una búsqueda, EL SISTEMA consulta el catálogo por título, autoría o ISBN y
  muestra solo las coincidencias. La búsqueda se envía con una acción explícita y nunca en cada
  pulsación.
- RF-13: SI la búsqueda no tiene resultados, ENTONCES EL SISTEMA muestra un estado de "sin
  resultados" con la opción de limpiar la búsqueda y los filtros, distinto del catálogo vacío.
- RF-14: EL SISTEMA permite filtrar por los cuatro estados de validación y por "todos", y ordenar
  por los criterios admitidos por el contrato.
- RF-15: CUANDO cambian la búsqueda, el filtro o el orden, EL SISTEMA vuelve a la primera página.
- RF-16: EL SISTEMA muestra un contador con el rango visible y el total, y controles "Anterior" y
  "Siguiente" deshabilitados cuando no aplican.
- RF-17: EL SISTEMA refleja búsqueda, estado, orden y página en la URL; al recargar o usar atrás y
  adelante se restaura el mismo estado.
- RF-18: SI la URL contiene parámetros inválidos, ENTONCES EL SISTEMA los descarta y usa los
  valores por defecto sin romper la pantalla. SI la página solicitada supera la última disponible,
  EL SISTEMA muestra la última página.
- RF-19: MIENTRAS se carga el listado, EL SISTEMA muestra esqueletos planos con la altura de las
  filas reales, sin shimmer.
- RF-20: SI el catálogo está vacío, ENTONCES EL SISTEMA muestra un estado vacío que invita a añadir
  el primer libro.
- RF-21: SI la consulta falla, ENTONCES EL SISTEMA muestra qué pasó y un botón "Reintentar" que
  repite la misma consulta.
- RF-22: CUANDO se borra un libro desde el listado, EL SISTEMA pide confirmación, actualiza la lista
  y anuncia el resultado sin recargar la página completa.

### Ficha

- RF-23: CUANDO se abre la ficha de un libro existente, EL SISTEMA muestra portada, título,
  autoría, ISBN, año, editorial, sinopsis, estado de validación y fechas de alta y modificación.
- RF-24: EL SISTEMA presenta el aviso de validación con badge, fecha de comprobación y diferencias
  cuando el estado es `verified` o `mismatch`, y con el motivo declarado cuando es `no_isbn`.
- RF-25: EL SISTEMA presenta las diferencias como pares etiqueta/valor con el dato enviado y el dato
  del registro, sin tabla con scroll horizontal en móvil.
- RF-26: EL SISTEMA muestra la sinopsis como texto plano, conservando los saltos de párrafo y sin
  interpretar HTML.
- RF-27: EL SISTEMA ofrece las acciones "Editar" y "Eliminar"; el borrado exige confirmación y, al
  completarse, vuelve al listado.
- RF-28: SI el libro no existe, ENTONCES EL SISTEMA muestra un estado de no encontrado con enlace
  al listado.
- RF-29: MIENTRAS se carga la ficha, EL SISTEMA muestra esqueletos con las medidas de la portada y
  del bloque de texto; si falla, muestra el error y "Reintentar".

### Formulario de alta y edición

- RF-30: EL SISTEMA ofrece un formulario con título obligatorio, autoría como lista editable,
  ISBN, año, editorial, portada, sinopsis y la opción de indicar que el libro no tiene ISBN.
- RF-31: EL SISTEMA valida en el navegador con los mismos esquemas del contrato y muestra cada error
  junto a su campo; al enviar, coloca el foco en el primer campo inválido.
- RF-32: EL SISTEMA presenta el ISBN como campo principal del alta y explica que la comprobación es
  de mejor esfuerzo, sin prometer un "ISBN oficial".
- RF-33: CUANDO el usuario solicita comprobar el ISBN, EL SISTEMA consulta la validación a través de
  la API una sola vez por acción, muestra el estado y anuncia el resultado con `aria-live`. La
  comprobación exige ISBN y título, porque el contrato los usa para comparar. Nunca consulta por
  pulsación ni llama a proveedores externos.
- RF-34: SI la comprobación devuelve `verified`, ENTONCES EL SISTEMA muestra el registro encontrado y
  permite completar con sus datos los campos vacíos.
- RF-35: SI la comprobación devuelve `mismatch`, ENTONCES EL SISTEMA muestra las diferencias y deja
  elegir entre conservar los datos escritos o usar los del registro. Nunca sustituye datos sin
  confirmación.
- RF-36: SI la comprobación devuelve `not_found`, ENTONCES EL SISTEMA muestra hasta cinco candidatos
  ordenados por puntuación y permite elegir uno para completar solo los campos vacíos; la elección
  no cambia el ISBN escrito ni sobrescribe datos ya introducidos.
- RF-37: SI la comprobación devuelve `invalid_isbn`, ENTONCES EL SISTEMA marca el campo ISBN y no
  permite guardar hasta corregirlo.
- RF-38: SI la comprobación devuelve `providers_unavailable` o un error de red, ENTONCES EL SISTEMA
  conserva lo escrito, explica que la comprobación no está disponible y permite reintentar o
  guardar solo cuando el contrato lo permita.
- RF-39: CUANDO el formulario de alta se envía, EL SISTEMA guarda el libro con `mismatch`,
  `not_found` o `no_isbn` si el usuario confirma, y navega a la ficha del libro creado.
- RF-40: SI el alta devuelve un ISBN duplicado, ENTONCES EL SISTEMA muestra el aviso junto al campo
  ISBN, conserva todos los datos y no crea un segundo libro.
- RF-41: SI una escritura falla por validación, límite de peticiones o servicio no disponible,
  ENTONCES EL SISTEMA conserva el formulario, explica qué pasó y ofrece reintentar.
- RF-42: EL SISTEMA impide envíos duplicados mientras una escritura está en curso.
- RF-43: CUANDO se edita un libro, EL SISTEMA parte de sus datos y envía solo los campos
  modificados; si cambia el ISBN, avisa de que se descartarán los datos del registro anterior y
  muestra la nueva validación al guardar.
- RF-44: CUANDO se quita el ISBN, EL SISTEMA exige un motivo y avisa de que se descartarán los datos
  del registro; sin motivo no se puede guardar.
- RF-45: CUANDO se activa "Este libro no tiene ISBN", EL SISTEMA oculta el campo ISBN y muestra los
  motivos `self_published`, `old` y `unknown` con etiquetas en español; sin motivo no se puede
  guardar.
- RF-46: EL SISTEMA no permite enviar un ISBN y un motivo de ausencia a la vez.
- RF-47: EL SISTEMA limita la sinopsis a 4.000 caracteres visibles, muestra un contador y no
  interpreta su contenido como HTML.
- RF-48: EL SISTEMA valida que la portada sea una URL `https` y muestra el error junto al campo si
  no lo es.
- RF-49: SI el formulario tiene cambios sin guardar y el usuario intenta salir, ENTONCES EL SISTEMA
  pide confirmación antes de abandonar.
- RF-50: EL SISTEMA permite cancelar el formulario y volver a la pantalla anterior sin escribir
  nada.

### Errores, accesibilidad y presentación

- RF-51: EL SISTEMA traduce los errores del contrato a mensajes en español que dicen qué pasó y cómo
  seguir, sin mostrar códigos internos, trazas ni detalles del servidor.
- RF-52: EL SISTEMA anuncia con `aria-live="polite"` el resultado de la validación, el resultado del
  borrado y los cambios de página o de resultados.
- RF-53: EL SISTEMA usa exclusivamente los tokens del sistema visual: sin hex, tamaños ni espaciados
  sueltos, sin sombras, degradados, glassmorphism, colores de acento ni modo oscuro.
- RF-54: EL SISTEMA distingue los estados de validación por icono y texto, nunca solo por color.
- RF-55: EL SISTEMA garantiza foco visible en todos los elementos interactivos, etiquetas visibles
  en los campos y objetivos táctiles de al menos 40 × 40 px.
- RF-56: EL SISTEMA respeta `prefers-reduced-motion` y limita el movimiento a respuestas de 150–200
  ms.
- RF-57: EL SISTEMA se adapta a 375 px y 1280 px sin scroll horizontal; el listado pasa a filas
  apiladas y las diferencias a pares etiqueta/valor.
- RF-58: EL SISTEMA usa el halo radial únicamente detrás de la cabecera del listado.
- RF-59: EL SISTEMA no realiza ninguna petición a Open Library ni a Google Books; toda la red sale
  hacia la API configurada.

## Requisitos no funcionales

- **Rendimiento**: una acción del usuario produce como máximo una petición; el listado y la ficha se
  reutilizan de la caché de consultas mientras no cambien; no hay cascadas de peticiones para pintar
  una pantalla.
- **Accesibilidad**: contraste AA, navegación completa por teclado, orden de foco igual al visual,
  textos alternativos en portadas y estados anunciados.
- **Idioma**: toda la interfaz en español, sentence case; códigos y valores de estado en inglés.
- **Compatibilidad**: navegadores modernos de escritorio y móvil; puntos de control 375, 768 y
  1280 px.
- **Diseño**: los valores salen de `tokens.css`; la referencia funcional es `DESIGN.md`.
- **Contratos**: los formularios y las respuestas se validan con los esquemas compartidos; no se
  duplican umbrales ni estados en el frontend.
- **Dependencias**: solo las del stack aprobado; ninguna librería nueva sin autorización.
- **Tests**: lógica de presentación y componentes con pruebas automatizadas; flujo manual con
  navegador al cerrar la spec.
- **Seguridad**: la interfaz no guarda secretos ni tokens, no persiste datos sensibles en el
  navegador y no renderiza HTML de usuario.
- **Observabilidad**: los errores de red se muestran al usuario y se registran en consola sin
  cuerpos completos ni datos personales.

## Casos límite

- Catálogo vacío: estado vacío con acción "Añadir el primer libro".
- Búsqueda sin coincidencias: estado de sin resultados con "Limpiar búsqueda".
- API caída al abrir el listado o la ficha: error con "Reintentar" y sin datos a medias.
- Límite de peticiones (`429`): mensaje específico y opción de reintentar más tarde.
- Libro borrado en otra pestaña y abierto en la ficha: estado de no encontrado.
- ID con formato inválido en la URL: estado de no encontrado o error de validación, nunca pantalla
  en blanco.
- Página no numérica o menor que 1: se descarta y se usa la primera página. Página posterior a la
  última: se corrige a la última disponible.
- Búsqueda con acentos, mayúsculas o signos: la API devuelve las mismas coincidencias; la interfaz
  no normaliza por su cuenta.
- Alta sin ISBN sin motivo: error junto al grupo de motivos y no se envía.
- Alta con ISBN y motivo a la vez: el formulario impide el estado y el servidor lo rechaza igual.
- ISBN con checksum inválido: campo marcado y guardado bloqueado.
- ISBN duplicado: aviso junto al campo, datos conservados.
- Proveedores caídos durante la comprobación: aviso de no disponible, sin inventar un estado.
- `mismatch` o `not_found` confirmados: el libro se guarda y la ficha muestra el estado real.
- Cambio de ISBN en edición: se avisa del descarte y se muestra la nueva validación.
- Quitar el ISBN sin motivo: no se guarda.
- Sinopsis de más de 4.000 caracteres: el contador avisa y no se permite seguir escribiendo.
- Portada con `http`, `javascript:` o texto: error de validación; nunca se pinta como imagen.
- Portada que no carga: se muestra el sustituto con el título, sin romper la fila.
- Autoría vacía: se muestra "Autoría desconocida" en la ficha y en el listado.
- Sinopsis ausente: se omite el bloque, sin hueco vacío.
- Fechas: se muestran en formato local español a partir del instante UTC del contrato.
- Doble clic en guardar: solo se envía una escritura.
- Navegación rápida entre páginas o libros: la respuesta antigua no sobrescribe la pantalla actual.
- Cambios sin guardar y recarga o atrás: se pide confirmación.
- Ventana estrecha con diferencias largas: se apilan, sin scroll horizontal.
- Movimiento reducido: sin transiciones no esenciales.

## Fuera de alcance

- Autenticación, cuentas, permisos y multiusuario.
- Modo oscuro, selector de tema y personalización visual.
- Internacionalización; la interfaz es solo en español.
- PWA, uso sin conexión, sincronización en segundo plano y notificaciones.
- Escaneo de códigos de barras, importación o exportación masiva y edición por lotes.
- Préstamos, valoraciones, etiquetas, listas, estadísticas y recomendaciones.
- Subida de imágenes; la portada sigue siendo una URL externa `https`.
- Papelera, deshacer y borrado lógico.
- Edición en línea de la sinopsis desde la ficha.
- Cambios en la API, en los contratos compartidos o en OpenAPI.
- Despliegue, e2e con navegador automatizado y backups (spec posterior).

## Nota de seguridad

- **Sin secretos en el cliente**: la interfaz solo conoce la URL pública de la API; no hay claves,
  tokens ni cadenas de conexión.
- **A01**: no hay autorización porque existe una única biblioteca; la interfaz no inventa
  propietarios ni confía en identificadores para decidir permisos.
- **A03**: los datos se envían a la API, que valida con Zod; la interfaz no construye consultas ni
  interpreta respuestas fuera del contrato.
- **A04**: se respetan los límites del contrato (búsqueda de 100 caracteres, sinopsis de 4.000,
  página máxima); los formularios no permiten superarlos.
- **A05/A07**: la API mantiene helmet, CORS restringido y rate limit; la interfaz muestra el `429`
  sin reintentar en bucle.
- **A09**: no se registran cuerpos completos, ISBN de usuarios ni datos personales; los errores se
  muestran sin trazas ni detalles internos.
- **A10/SSRF**: el navegador solo llama a la API de BookVault. Las portadas se aceptan únicamente
  con `https` y nunca se usan para peticiones desde el servidor.
- **XSS**: la interfaz escapa el texto por defecto y prohíbe insertar HTML crudo; la portada se
  valida antes de usarla como imagen.
- **Enlaces externos**: si se muestran, usan `rel="noopener noreferrer"` y no abren ventanas sin
  acción del usuario.

## Criterios de finalización

- Todos los RF con al menos una prueba automatizada o una comprobación manual documentada.
- Flujo completo verificado: listado vacío, alta con ISBN `verified`, alta con `mismatch`, alta con
  `not_found` y candidato, alta sin ISBN, búsqueda, filtro, orden, paginación, ficha, edición con
  cambio de ISBN, borrado con confirmación y reintento tras error.
- Estados de carga, vacío, sin resultados y error presentes en listado y ficha.
- Consola del navegador sin errores y sin peticiones a Open Library o Google Books.
- Responsive comprobado a 375 px y 1280 px sin scroll horizontal.
- Navegación por teclado y foco visible comprobados.
- `pnpm test`, `pnpm check` y `pnpm build` en verde.
- `MEMORY.md` y `HANDOFF.md` actualizados; cambios sin commitear.

## Decisiones de clarificación

Tomadas con el mantenedor el 30/11/2026:

| Duda | Decisión |
| --- | --- |
| Flujo del ISBN | Botón explícito "Comprobar ISBN" antes de guardar; una sola petición por acción y nunca por pulsación. Exige título, porque el contrato lo usa para comparar. El servidor vuelve a validar al guardar. |
| Resolución de `mismatch` | Elegir por bloques entre "Usar datos del registro" y "Mantener los míos"; nunca se sustituye sin confirmación. |
| Candidatos de `not_found` | Se muestran hasta cinco; elegir uno completa solo los campos vacíos y no cambia el ISBN escrito. |
| Edición | `PATCH` con únicamente los campos modificados. |
| Controles del listado | Buscador, filtro por estado, orden, paginación anterior/siguiente y contador; todo reflejado en la URL. |
| Confirmación de borrado | En línea: "Eliminar" se transforma en "Confirmar eliminación / Cancelar" en el mismo sitio. |
| Alta sin ISBN | Interruptor "Este libro no tiene ISBN" que oculta el ISBN y revela los tres motivos. |
| Cambios sin guardar | Se pide confirmación antes de abandonar el formulario. |
| Pruebas | Testing Library y lógica de presentación en esta spec; Playwright se reserva para la spec de despliegue/e2e. La verificación visual se hace con Chrome DevTools. |
| Dependencias | Se autoriza crear `apps/web` con el stack aprobado: React 19, Vite, React Router 7, TanStack Query 5, react-hook-form con el adaptador de Zod, CSS Modules, Geist y Lucide, más Vitest, Testing Library y jsdom. |

## Dudas abiertas

Ninguna.
