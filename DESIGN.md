# DESIGN.md — BookVault

Sistema visual de la aplicación. Referencia de tono: ElevenLabs. Minimalismo funcional,
monocromo, alto contraste y light mode estricto. La jerarquía se construye con tipografía y
espaciado, no con color ni sombras.

`AGENTS.md` fija las reglas; este documento fija los valores. Los tokens viven en
`apps/web/src/styles/tokens.css` y son el único origen de verdad: ningún componente escribe
hex, tamaños de fuente ni espaciados a mano.

## 1. Principios

1. **Menos, pero alineado.** Si un elemento no aporta información, se elimina. Lo que queda se
   alinea a una retícula de 12 columnas.
2. **El aire es del layout, no de los datos.** Cabeceras y secciones respiran; las filas del
   catálogo mantienen densidad para poder trabajar con cientos de libros.
3. **Un solo protagonista por pantalla.** En el home es la cabecera con su halo; en el detalle,
   la portada; en el formulario, el campo de ISBN.
4. **El color lo ponen los libros.** La interfaz es gris y negro; las portadas son el único
   color y no se filtran ni se atenúan.
5. **El estado nunca depende solo del color.** Validación, error y foco se comunican con
   icono, texto y forma.

## 2. Color

| Token | Valor | Uso |
| --- | --- | --- |
| `--bg` | `#FFFFFF` | Fondo de la aplicación |
| `--surface` | `#FAFAFA` | Tarjetas, secciones alternas, cabecera de tabla |
| `--surface-hover` | `#F5F5F5` | Hover de filas, botones secundarios y ghost |
| `--surface-active` | `#EFEFF1` | `:active` y elementos seleccionados |
| `--text` | `#0F0F10` | Títulos, cuerpo, botón primario |
| `--text-muted` | `#6B7280` | Texto secundario, metadatos, ayudas |
| `--text-subtle` | `#9CA3AF` | Solo placeholders y elementos no informativos |
| `--border` | `rgba(0, 0, 0, 0.08)` | Bordes de 1px y divisores |
| `--border-strong` | `rgba(0, 0, 0, 0.14)` | Hover de tarjetas e inputs, bordes de error |
| `--focus-ring` | `rgba(15, 15, 16, 0.40)` | Anillo de foco |
| `--skeleton` | `#F0F0F2` | Bloques de carga |
| `--halo` | `radial-gradient(closest-side, rgba(15, 15, 16, 0.10), rgba(15, 15, 16, 0.04) 55%, transparent 100%)` | Solo detrás de la cabecera del home |

Reglas:

- Sin color de acento. Ningún verde, ámbar, azul ni rojo, tampoco en estados de validación.
- El halo es el único recurso cromático de la interfaz: va detrás de la cabecera del home,
  con `blur` o degradado radial, opacidad máxima `0.10` y `pointer-events: none`. En ninguna
  otra pantalla.
- Contraste mínimo AA: `--text` sobre `--bg` ≈ 19:1 y `--text-muted` sobre `--bg` ≈ 4,8:1.
  `--text-subtle` no se usa para información necesaria.
- Sin modo oscuro, sin selector de tema y sin `prefers-color-scheme`.

## 3. Tipografía

- **Geist Sans variable** (`@fontsource-variable/geist`) para toda la interfaz.
- **Geist Mono variable** (`@fontsource-variable/geist-mono`) solo para ISBN y cifras técnicas.
- Pesos: 400 cuerpo, 500 controles y títulos de tarjeta, 600 títulos de sección y display.
  Nunca 700 ni superiores.
- `font-variant-numeric: tabular-nums` en ISBN, fechas y contadores.
- Sentence case siempre. Las mayúsculas sostenidas no se usan como etiqueta.
- Cursiva permitida solo en títulos de obras dentro de texto corrido.
- Ancho máximo de lectura: `68ch` en párrafos y subtítulos.

Escala (token · tamaño/interlineado · tracking · uso):

| Token | Medida | Tracking | Uso |
| --- | --- | --- | --- |
| `--text-display` | 40/44 (móvil 32/36) | -0.03em | Título del home |
| `--text-h1` | 28/34 | -0.02em | Título de página y de libro |
| `--text-h2` | 20/26 | -0.01em | Secciones y cabeceras de bloque |
| `--text-body` | 15/24 | 0 | Cuerpo, inputs, filas |
| `--text-small` | 13/20 | 0 | Metadatos, ayudas, pie de tarjeta |
| `--text-badge` | 12/16 | 0.01em | Badges y contadores |

## 4. Espaciado y retícula

- Escala: `4, 8, 12, 16, 24, 32, 48, 64, 96, 128` (`--space-1` … `--space-10`).
- Contenedor: `1120px` máximo, padding lateral `24px` (16px por debajo de 768px).
- Retícula de 12 columnas con `gap` de `24px` (16px en móvil). Bento asimétrico: las piezas
  pueden ocupar 4, 6 u 8 columnas, pero siempre empiezan y terminan en una columna.
- Ritmo vertical: secciones `96–128px` en desktop, `48–64px` en móvil. Nunca dos bloques
  consecutivos con el mismo peso visual.
- Filas de catálogo: `56–64px` de alto, separadas por `1px` de `--border`.
- Tablas y listas de diferencias: filas de `40–48px`, sin bordes verticales.
- Formularios: columna única de `560px` máximo, separación de `24px` entre campos y de `40px`
  entre grupos.

## 5. Bordes y elevación

- Radios: `8px` botones, inputs y chips; `14px` tarjetas y contenedores; `pill` badges.
- Un solo borde de `1px` `--border` por elemento. No se anidan bordes ni se duplican divisores.
- **Sin sombras** (`box-shadow` prohibido), también en hover, focos y modales. La elevación se
  expresa con `--surface`, `--border-strong` y orden de apilado.
- Sin `backdrop-filter`, sin glassmorphism y sin degradados fuera del halo del home.

## 6. Componentes

### Barra superior

- Alto `64px`, borde inferior `1px`, fondo `--bg`, posición sticky.
- Izquierda: marca ("BookVault") en `500`, `15px`, enlazada a `/`.
- Centro/derecha: enlace "Biblioteca" en `--text-muted` que pasa a `--text` al activo.
- Derecha: botón primario "Añadir libro".
- En móvil se mantiene marca + botón; el enlace "Biblioteca" desaparece porque la marca ya
  lleva al listado. Sin menú hamburguesa.

### Cabecera del home

- `padding-top: 96px` (móvil 64px), título `--text-display`, subtítulo de una línea en
  `--text-muted` con `68ch` máximo.
- Debajo, tres acciones: primaria "Añadir libro", secundaria "Buscar en fuentes" y secundaria
  "Buscar en el catálogo"; se envuelven en móvil sin scroll horizontal.
- El halo se coloca detrás del bloque de título, centrado, con `360–480px` de ancho y
  `pointer-events: none`, sin afectar al contraste del texto.
- El buscador y el contador del catálogo cierran la cabecera.

### Búsqueda en fuentes

- Ruta `/discover`, sin halo; el halo sigue siendo exclusivo del home.
- Cabecera con título `--text-h1` y subtítulo de una línea a `68ch`.
- Formulario en una fila (select de modo, campo y botón) que se apila en móvil. Label visible,
  botón primario "Buscar" y envío solo con acción explícita.
- Resultados como filas de `56–64px`: portada `40×60`, título, autoría, año y editorial, ISBN en
  Geist Mono, fuente(s) en `--text-badge` y badge pill "Ya en tu biblioteca" con icono.
- Alta directa: botón secundario "Añadir" o "Añadir sin ISBN"; campo de motivos inline con
  `fieldset` y radios. El estado añadido muestra mensaje y enlace "Ver ficha".
- Avisos de truncado y degradado en tarjetas `--surface` con borde de `1px`; estados de carga
  con esqueletos planos, vacío, sin resultados y error con "Reintentar".
- Contador y paginación anterior/siguiente con el mismo patrón del catálogo.

### Botones

| Variante | Alto | Padding | Fondo | Borde | Texto |
| --- | --- | --- | --- | --- | --- |
| Primario | 40 | 0 16 | `--text` | ninguno | `--bg` |
| Secundario | 40 | 0 16 | `--bg` | 1px `--border` | `--text` |
| Ghost | 40 | 0 8 | transparente | ninguno | `--text-muted` |

- Radio `8px`, `--text-body` con peso `500`, `gap` de `8px` si lleva icono.
- Hover: primario `#1A1A1C`, secundario y ghost `--surface-hover`. Sin escalado ni glow.
- `:active`: `--surface-active` en secundario y ghost; primario `#000000`.
- Deshabilitado: fondo `--surface`, texto `--text-muted`, `cursor: not-allowed`, sin hover.
- Foco: anillo de `2px` `--focus-ring` con `outline-offset: 2px`.
- Texto con verbo y sentence case: "Guardar libro", "Reintentar", "Eliminar".

### Inputs y selects

- Alto `40px`, radio `8px`, borde `1px --border`, padding `0 12px`, fondo `--bg`.
- Label visible arriba, `--text-small` en `500`, separación de `8px`.
- Ayuda en `--text-small` `--text-muted`; error con icono de aviso y texto en `--text`,
  borde `--border-strong`. Nunca solo color y nunca solo placeholder.
- Foco: borde `--border-strong` + anillo de `2px`.
- `textarea` con el mismo estilo, `padding: 12px`.

### Badge de estado

- Pill de `22px` de alto, `0 8px` de padding, `--text-badge`, borde `1px`, icono de `12px`.
- Fondo `--surface`. Se distinguen por icono y texto:
  - verificado → check,
  - discrepancia → aviso,
  - no encontrado → lupa tachada o interrogación,
  - sin ISBN → guion.
- El texto del badge es corto ("Verificado", "Discrepancia", "No encontrado", "Sin ISBN").
  El detalle largo va fuera del badge, en `--text-small`.

### Tarjeta y fila de libro

- Fila: `56–64px`, padding `12px 16px`, borde inferior `1px`, hover `--surface-hover`.
- Portada `40×60` (2:3), radio `4px`, borde `1px`; si falta, bloque `--surface` con el título
  abreviado. La portada no se filtra.
- Título en `--text-body` `500` y una línea con `text-overflow: ellipsis`; autor en
  `--text-small` `--text-muted`.
- Acciones de fila: ghost de `40px` con icono y `aria-label` ("Editar", "Eliminar").
- Tarjeta suelta (detalle, Bento): fondo `--surface`, radio `14px`, borde `1px`, padding `24px`.
  Hover solo con `--border-strong`, sin desplazamiento.

### Detalle de libro

- Portada `160×240` a la izquierda, bloque de texto a la derecha con `gap` de `32px`; en móvil
  se apila con la portada a `120×180`.
- Título `--text-h1`, autoría en `--text-muted`, ISBN en Geist Mono `--text-small`.
- Bloque de validación: badge + fecha `checkedAt` + diferencias en filas de `40–48px`.
- Acciones al final, separadas por borde superior: secundaria "Editar" y ghost "Eliminar".

### Estados de pantalla

- **Carga**: skeleton con `--skeleton`, radio `8px`, sin shimmer y sin pulso. Cada bloque
  conserva el tamaño del contenido real para evitar saltos.
- **Vacío**: contenedor de `480px` máximo, título `--text-h2`, una línea en `--text-muted` y
  acción primaria. Ejemplo: "Tu biblioteca está vacía" + "Añadir el primer libro".
- **Error**: mismo contenedor, icono de aviso, qué pasó y botón "Reintentar". Sin rojo y sin
  disculpas vacías.

## 7. Movimiento

- `--ease: cubic-bezier(0.2, 0, 0, 1)`; `150ms` en hover y foco, `200ms` en aperturas,
  cierres y cambios de estado.
- El movimiento responde a una acción. No hay animaciones de entrada por sección, ni
  parallax, ni autoplay.
- `prefers-reduced-motion: reduce` desactiva transiciones no esenciales y el halo animado si
  lo hubiera.

## 8. Accesibilidad

- Contraste AA en texto, iconos con significado y bordes de foco.
- Foco visible en todo elemento interactivo; nunca `outline: none` sin sustituto.
- Objetivos táctiles de `40×40px` mínimo.
- El resultado de la validación ISBN se anuncia con `aria-live="polite"`.
- Los estados se comunican con texto además de icono y color.
- Navegación completa por teclado y orden de tabulación igual al orden visual.

## 9. Copy

- Español, sentence case, verbos activos y sin relleno. "Guardar libro", no "Enviar".
- Un elemento, una función: el título explica, el subtítulo ubica, el botón actúa.
- Los errores dicen qué pasó y cómo seguir; no se disculpan ni usan jerga interna.
- El vacío es una invitación, no un lamento.
- Sin promesas de "ISBN oficial": la validación es de mejor esfuerzo.

## 10. Responsive

- Puntos de control: `375px`, `768px`, `1280px`. Sin scroll horizontal en ninguno.
- Por debajo de `768px`: una columna, secciones a `48–64px`, cabecera del home sin halo o con
  halo reducido, y acciones principales a ancho completo cuando sean la única acción.
- El Bento se apila en orden de lectura; nunca se reordena con CSS de forma que el foco
  contradiga el orden visual.
- Las tablas pasan a listas de pares etiqueta/valor; no se usa scroll horizontal.

## 11. Prohibido

Sombras, degradados decorativos, glassmorphism, colores de acento, tema oscuro, Tailwind,
estilos en línea, hex fuera de `tokens.css`, iconos rellenos, mayúsculas sostenidas como
etiqueta, flechas "→" decorativas, animaciones de entrada, `!important` y `outline: none`
sin sustituto.
