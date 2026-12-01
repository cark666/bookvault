# 05 — Errores y soluciones

Errores reales de la sesión del 30/11/2026, con causa raíz y pasos reproducibles.

---

## Error #1: `zodSchema.openapi is not a function`

**Fecha:** 30/11/2026

### 1. Contexto
Generar OpenAPI 3.1 desde Zod con `@asteasolutions/zod-to-openapi` en `apps/api/src/docs/openapi.ts`, tras añadir el registro de `/health`.

### 2. Qué falló (lo que se ve)
```
TypeError: zodSchema.openapi is not a function
 Test Files  2 failed (2)
```

### 3. Por qué se originó
La librería no modifica `zod` automáticamente. Para adjuntar metadatos (`openapi`) a cada esquema necesita **extender** el objeto `z`; sin esa extensión, cada esquema no tiene el método y el generador falla al construir el documento.

### 4. Cómo se solucionó
1. Abre `apps/api/src/docs/openapi.ts`.
2. Importa `extendZodWithOpenApi` y ejecútalo **antes** de crear el registro:

```ts
import {
  extendZodWithOpenApi,
  OpenApiGeneratorV31,
  OpenAPIRegistry,
} from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';

extendZodWithOpenApi(z); // debe ir antes de usar el registro

const registry = new OpenAPIRegistry();
```

### 5. Cómo comprobar que funcionó
`pnpm --filter @bookvault/api test` → `openapi.test.ts` en verde y `/openapi.json` con `openapi: "3.1.0"`. Si sigue fallando, verás otra vez `openapi is not a function` y el import estará mal colocado.

### 6. Qué aprendimos
Antes de estrenar una API de librería, consultar su documentación (Context7) evita ciclos de prueba y error. Fue el error que motivó esa regla.

---

## Error #2: TS2742, tipo inferido no portable

**Fecha:** 30/11/2026

### 1. Contexto
`pnpm --filter @bookvault/api typecheck` sobre `buildOpenApiDocument()`.

### 2. Qué falló
```
src/docs/openapi.ts(36,17): error TS2742: The inferred type of 'buildOpenApiDocument' cannot be named without a reference to '.pnpm/openapi3-ts@4.6.2/node_modules/openapi3-ts/oas31'.
```

### 3. Por qué se originó
TypeScript deduce el tipo de retorno, pero ese tipo vive en `openapi3-ts`, una dependencia **interna** de `zod-to-openapi`. Al no ser dependencia directa del paquete, la ruta no es estable entre instalaciones; el compilador exige nombrar el tipo a mano.

### 4. Cómo se solucionó
1. Abre `apps/api/src/docs/openapi.ts`.
2. Anota el retorno con un tipo que sí existe en el paquete:

```ts
export function buildOpenApiDocument(): object {
  return new OpenApiGeneratorV31(registry.definitions).generateDocument({ /* … */ });
}
```

### 5. Cómo comprobar que funcionó
`pnpm --filter @bookvault/api typecheck` termina sin errores y los tests de OpenAPI siguen verdes.

### 6. Qué aprendimos
Si un tipo inferido viene de una dependencia transitiva, hay dos salidas: anotar con un tipo propio o añadir la dependencia. Anotar `object` es aceptable **si** los tests validan el contenido.

---

## Error #3: CORS enviaba la cabecera a cualquier origen

**Fecha:** 30/11/2026

### 1. Contexto
Test de seguridad con `cors({ origin: 'https://biblioteca.example' })`.

### 2. Qué falló
```
AssertionError: expected 'https://biblioteca.example' to be undefined
```
El origen ajeno también recibía `Access-Control-Allow-Origin`.

### 3. Por qué se originó
Con una **cadena fija**, el middleware pone esa cabecera en todas las respuestas. El navegador compara la cadena con el origen de la petición y bloquea si no coincide, pero la API sigue emitiendo la cabecera. El test (correcto) exigía no emitirla.

### 4. Cómo se solucionó
1. En `apps/api/src/app.ts`, cambia la cadena por una función:

```ts
app.use(
  cors({
    origin: (origin, callback) => {
      // sin Origin (curl, mismo origen) permitido; solo el configurado recibe cabecera
      callback(null, !origin || origin === corsOrigin);
    },
  }),
);
```

### 5. Cómo comprobar que funcionó
`pnpm --filter @bookvault/api test` → `security.test.ts` con 4 tests verdes; el origen ajeno no
lleva cabecera.

### 6. Qué aprendimos
"El navegador lo bloquea" no es lo mismo que "el servidor no lo permite". En seguridad, cuanto
antes se corta, mejor.

---

## Error #4: Docker Desktop no respondía (500) y el instalador fallaba con exit 1

**Fecha:** 30/11/2026

### 1. Contexto
`docker ps` se quedaba colgado y `docker info` devolvía `500`. Se decidió desinstalar y reinstalar Docker Desktop.

### 2. Qué falló
- Motor: `request returned 500 Internal Server Error ... /v1.56/info`.
- Logs: `still waiting for init control API to respond after 5m8s`.
- Tras desinstalar, el instalador salía con **exit 1 sin escribir log**.
- Al ejecutarlo a mano: `unable to create a log file ... mkdir C:\Users\<usuario>\AppData\Local\Docker: No se puede crear un archivo que ya existe`.

### 3. Por qué se originó
Encadenado: el Docker original se instaló en `D:\Docker` → `LocalAppData\Docker` era un **junction** (acceso directo de carpeta) a `D:\Docker\data` → el desinstalador borró `D:\Docker` pero dejó el junction → al crear su carpeta de logs, el instalador encontraba un enlace roto y abortaba con exit 1.

### 4. Cómo se solucionó
1. Comprueba si es un enlace y a dónde apunta:
```powershell
Get-Item "$env:LOCALAPPDATA\Docker" | Format-List FullName,Attributes,LinkType,Target
# Attributes: Directory, ReparsePoint · LinkType: Junction · Target: D:\Docker\data
```
2. Elimina **solo el enlace** (no sigue al destino): `cmd /c rmdir "$env:LOCALAPPDATA\Docker"`.
3. Descarga el instalador oficial y ejecútalo con permisos de administrador:
```powershell
curl.exe -L --fail -o "$env:TEMP\DockerDesktopInstaller.exe" "https://desktop.docker.com/win/main/amd64/Docker%20Desktop%20Installer.exe"
Start-Process "$env:TEMP\DockerDesktopInstaller.exe" -ArgumentList 'install','--accept-license','--backend=wsl-2','--quiet' -Verb RunAs -Wait
```
4. Verifica: `docker version --format "{{.Server.Version}}"` → `29.10.1` en esta sesión.

### 5. Cómo comprobar que funcionó
`docker version` responde con cliente y servidor; `Get-Item $env:LOCALAPPDATA\Docker` ya no es un `ReparsePoint`.

### 6. Qué aprendimos
Un `exit 1` sin log casi siempre significa que el programa no llegó a inicializarse. Ejecutarlo sin `--quiet` y leer el error literal ahorra horas.

---

## Error #5: `docker-credential-desktop` no encontrado

**Fecha:** 30/11/2026

### 1. Contexto
Tras reinstalar Docker, `docker compose up -d` descargaba `mongo:7` y falló al autenticar.

### 2. Qué falló
```
error getting credentials - err: exec: "docker-credential-desktop": executable file not found in %PATH%
```

### 3. Por qué se originó
El binario existe en `C:\Program Files\Docker\Docker\resources\bin`, pero la terminal abierta antes de la instalación conserva el `PATH` antiguo (apuntaba a `D:\Docker`). Windows no actualiza el entorno de procesos ya abiertos.

### 4. Cómo se solucionó
1. En esa misma terminal, antepón la carpeta nueva:
```powershell
$env:PATH = "C:\Program Files\Docker\Docker\resources\bin;" + $env:PATH
```
2. Repite `docker compose up -d`.
3. Solución permanente: cerrar y abrir la terminal (o reiniciar).

### 5. Cómo comprobar que funcionó
`docker compose up -d` descarga la imagen sin el error de credenciales y `docker compose ps` muestra el contenedor.

### 6. Qué aprendimos
Después de instalar una herramienta, las terminales viejas mienten. Si el comando existe pero "no se encuentra", sospecha del `PATH`.

---

## Error #6: el puerto 27017 estaba ocupado por un `mongod` elevado

**Fecha:** 30/11/2026

### 1. Contexto
Antes de levantar Mongo en Docker, `docker compose up` habría chocado con el puerto.

### 2. Qué falló
`Get-NetTCPConnection -LocalPort 27017` mostraba un `mongod` escuchando; `Stop-Process` devolvía `Acceso denegado`.

### 3. Por qué se originó
El proceso se había iniciado con permisos de administrador. Un proceso sin privilegios no puede terminarlo, aunque sea del mismo usuario.

### 4. Cómo se solucionó
1. Abrir una terminal **como administrador**.
2. Ejecutar `taskkill /F /PID <pid>` (o `Stop-Process -Id <pid> -Force`).
3. Comprobar que el puerto queda libre:
```powershell
Get-NetTCPConnection -LocalPort 27017 -State Listen -ErrorAction SilentlyContinue
```

### 5. Cómo comprobar que funcionó
El comando anterior no devuelve nada y `docker compose up -d` puede publicar el puerto.

### 6. Qué aprendimos
Antes de publicar un puerto en Docker, comprobar quién lo ocupa. `Acceso denegado` al matar un proceso casi siempre significa "se lanzó como administrador".

> **Actualización (misma sesión):** tras reiniciar, el `mongod` volvió porque es el **servicio de
> Windows `MongoDB` 9.0** con arranque automático, no un proceso suelto. Por eso el proyecto pasó
> a publicar el contenedor en **27018** (`MONGODB_URI=mongodb://localhost:27018/bookvault`) en vez
> de desactivar el servicio del sistema.

## Error #7: el anillo de foco del `h1` aparecía al cargar

**Fecha:** 01/12/2026

### 1. Contexto
Al abrir cualquier pantalla, el shell enfoca el `h1` para que el lector de pantalla anuncie el
contexto. En Chrome se veía un anillo de 2 px alrededor del título aunque nadie hubiera usado el
teclado.

### 2. Qué falló (lo que se ve)
El título «Tu biblioteca» aparecía con un rectángulo de foco al cargar la página.

### 3. Por qué se originó
`:focus-visible` intenta adivinar si el foco vino del teclado. Cuando un script enfoca un elemento no
interactivo, Chrome puede considerarlo visible y pinta el anillo. El `h1` no es interactivo: el
anillo no aporta nada y distrae.

### 4. Cómo se solucionó
1. En `apps/web/src/styles/global.css`, añadir una excepción solo para títulos enfocados por script:

```css
h1[tabindex='-1']:focus,
h1[tabindex='-1']:focus-visible {
  outline: none; /* el título no es interactivo; los controles conservan su anillo */
}
```

### 5. Cómo comprobar que funcionó
Con Chrome DevTools, inspeccionar el `h1` tras cargar `/`: `getComputedStyle(h1).outlineStyle`
devuelve `none` y `document.activeElement` sigue siendo el `h1`. Un botón enfocado con Tab sí
muestra anillo.

### 6. Qué aprendimos
El foco visible es obligatorio para lo interactivo, no para los títulos que reciben foco
programático. La excepción debe ser lo más estrecha posible.

## Error #8: el foco se perdía al entrar en la ficha

**Fecha:** 01/12/2026

### 1. Contexto
La ficha carga el libro con TanStack Query. Mientras llega la respuesta se muestran esqueletos; el
`h1` real se pinta después.

### 2. Qué falló (lo que se ve)
Al abrir `/books/:id` con teclado, el foco se quedaba en el `body`; el lector de pantalla no
anunciaba el título.

### 3. Por qué se originó
El efecto de `AppShell` se ejecuta una vez por cambio de ruta. En ese instante el esqueleto no tiene
`h1`, así que `querySelector` devuelve `null` y el efecto termina. Cuando el `h1` aparece, ya no hay
nadie que lo enfoque.

### 4. Cómo se solucionó
1. En `apps/web/src/components/layout/app-shell.tsx`, intentar enfocar y, si no hay objetivo,
   observar el DOM hasta que aparezca:

```tsx
if (!focusTarget()) {
  observer = new MutationObserver(() => {
    if (focusTarget()) observer?.disconnect();
  });
  observer.observe(main, { childList: true, subtree: true });
}
```

2. Para la edición, marcar el campo de título con `data-route-focus`; el shell lo prefiere al `h1`.

### 5. Cómo comprobar que funcionó
`router.test.tsx` resuelve la ficha y espera a que el `h1` tenga el foco. En el navegador, tras
cargar la ficha, `document.activeElement.tagName === 'H1'`.

### 6. Qué aprendimos
Un efecto de ruta no puede asumir que el contenido asíncrono ya está montado. Observar el DOM es más
robusto que temporizadores.

## Error #9: `useBlocker` rompía los tests y bloqueaba la salida tras guardar

**Fecha:** 01/12/2026

### 1. Contexto
T9 añade la guardia de cambios sin guardar con `useBlocker` de React Router 7. Los tests de
`BookForm` montaban `MemoryRouter` y el guardado navegaba dentro de `onSubmit`.

### 2. Qué falló (lo que se ve)
Los tests lanzaban `useBlocker must be used within a data router`. En el flujo real, la guardia
podía interceptar la navegación posterior a guardar y dejar a la persona atrapada.

### 3. Por qué se originó
`MemoryRouter` no es un router de datos: no tiene bloqueadores. Además, `reset()` actualiza estado
de React de forma asíncrona, así que el blocker registrado aún veía `dirty` cuando se llamaba a
`navigate` en el mismo instante.

### 4. Cómo se solucionó
1. En `apps/web/src/features/books/form/book-form.test.tsx`, montar con `createMemoryRouter` y
   `RouterProvider`.
2. En `book-form.tsx`, permitir la salida con un ref síncrono durante el `navigate`:

```ts
reset();
allowNavigationRef.current = true;
try { onSaved?.(outcome.book); } finally { allowNavigationRef.current = false; }
```

3. Devolver el libro guardado desde la página y navegar **después** de limpiar el formulario.

### 5. Cómo comprobar que funcionó
`pnpm --filter @bookvault/web test` pasa los 203 tests; en el navegador, guardar un alta navega a la
ficha sin mostrar la confirmación de salida.

### 6. Qué aprendimos
El estado de React no es inmediato; para decisiones que ocurren en el mismo tick, un `ref` es la
herramienta correcta.

## Error #10: `prefers-reduced-motion` no desactivaba las transiciones

**Fecha:** 01/12/2026

### 1. Contexto
`global.css` tenía un media query que ponía `transition-duration: 0.01ms` a todos los elementos.

### 2. Qué falló (lo que se ve)
Con Chrome DevTools emulando `prefers-reduced-motion: reduce`, un botón seguía mostrando
`transition-duration: 0.15s`.

### 3. Por qué se originó
La regla universal `*` tiene especificidad cero. Las clases de los CSS Modules (`.button`) tienen
más especificidad y ganaban la batalla, aunque el media query se cargara después. Los media queries
no suman especificidad.

### 4. Cómo se solucionó
1. En `apps/web/src/styles/tokens.css`, redefinir los tokens de duración dentro del media query:

```css
@media (prefers-reduced-motion: reduce) {
  :root {
    --duration-fast: 0.01ms;
    --duration-base: 0.01ms;
  }
}
```

2. Mantener la regla global como red de seguridad para animaciones y `scroll-behavior`.

### 5. Cómo comprobar que funcionó
Emular movimiento reducido y leer `getComputedStyle(button).transitionDuration`: devuelve
`1e-05s, 1e-05s` (0.01 ms).

### 6. Qué aprendimos
Si el diseño usa tokens, el movimiento reducido también debe expresarse con tokens; así se evita
`!important` y se respeta la arquitectura de estilos.

## Error #11: el botón «Eliminar» no recuperaba el foco al cancelar en el listado

**Fecha:** 01/12/2026

### 1. Contexto
La fila del listado sustituye el botón «Eliminar» por «Confirmar eliminación / Cancelar». Al
cancelar, el botón original se vuelve a montar.

### 2. Qué falló (lo que se ve)
Tras pulsar «Cancelar», el foco se quedaba en el `body` en lugar de volver al botón «Eliminar».

### 3. Por qué se originó
El `ref` apuntaba al botón «Eliminar», pero ese botón estaba desmontado mientras se confirmaba. En
el manejador de cancelar, `deleteButtonRef.current` era `null`; el foco se intentaba antes de que
React volviera a montarlo.

### 4. Cómo se solucionó
1. En `delete-book-action.tsx`, guardar la intención y enfocar en un efecto cuando `confirming` pasa
   a `false`:

```tsx
useEffect(() => {
  if (confirming) { confirmButtonRef.current?.focus(); return; }
  if (restoreFocusRef.current) {
    restoreFocusRef.current = false;
    deleteButtonRef.current?.focus(); // ya está montado
  }
}, [confirming]);
```

2. Aplicar el mismo patrón en la ficha (`detail-page.tsx`).

### 5. Cómo comprobar que funcionó
Los tests de listado y ficha esperan a que «Eliminar» tenga el foco tras cancelar; en el navegador,
`document.activeElement.textContent` es «Eliminar».

### 6. Qué aprendimos
No se puede enfocar un elemento que está desmontado; hay que esperar al render que lo vuelve a
crear.

## Error #12: un JSON mal formado devolvía 500 en vez de 400

**Fecha:** 01/12/2026

### 1. Contexto
Petición `POST /api/books` con `Content-Type: application/json` y un cuerpo incompleto:

```json
{ "title": 
```

### 2. Qué falló (lo que se ve)
La API respondía `500 { "error": { "code": "internal_error" } }`, como si hubiera fallado el
servidor.

### 3. Por qué se originó
`express.json()` parsea el cuerpo antes de llegar a los controladores. Al fallar lanza un
`SyntaxError` con `status: 400` y `type: 'entity.parse.failed'`. El handler global solo reconocía
`AppError` y el `413`, así que cualquier otro error caía al `500`. Zod nunca llegaba a ejecutarse.

### 4. Cómo se solucionó
1. En `apps/api/src/shared/errors.ts`, detectar el error del parser:

```ts
function isJsonParseError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const candidate = error as { type?: unknown };
  return candidate.type === 'entity.parse.failed' && httpStatusOf(error) === 400;
}
```

2. En `toErrorResponse`, devolver antes del `413`:

```ts
if (isJsonParseError(error)) {
  return {
    statusCode: 400,
    body: { error: { code: 'invalid_json', message: 'El cuerpo de la petición no es un JSON válido' } },
  };
}
```

3. Añadir el ejemplo `invalidJson` a los `400` de OpenAPI de las rutas con cuerpo.
4. Cubrirlo con un test unitario y un test HTTP en `security.test.ts`.

### 5. Cómo comprobar que funcionó
`curl.exe -s -w "%{http_code}" -X POST http://localhost:4000/api/books -H "Content-Type: application/json" --data-binary "{ \"title\": "`
devuelve `400` y el código `invalid_json`. `GET /openapi.json` incluye el ejemplo. El test HTTP
también comprueba que no aparece `position` ni `Unexpected`.

### 6. Qué aprendimos
Los middlewares que se ejecutan antes de las rutas también lanzan errores que deben mapearse. El
handler global no puede asumir que todo lo desconocido es un 500; hay que distinguir los errores
esperados del parser sin abrir la puerta a filtrar detalles.
