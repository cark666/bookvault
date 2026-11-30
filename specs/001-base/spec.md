# Spec 001 — Base ejecutable del proyecto

Estado: implementada

## Contexto y objetivo

BookVault no tiene todavía código: solo gobernanza y diseño. Antes de implementar el catálogo
hace falta una base mínima que arranque, hable con la base de datos, responda una comprobación
de salud y tenga contratos y pruebas compartidas. Sin esa base, cada funcionalidad posterior
volvería a decidir arranque, configuración y testing, y el catálogo se construiría sobre arena.

## Usuarios / actores

- Mantenedor: necesita un entorno reproducible para desarrollar y verificar.
- Desarrollador/agente: necesita órdenes únicas y contratos compartidos que no haya que redecidir.
- Usuario final: todavía no interactúa con esta spec.

## Historias de usuario

- HU-1. Como mantenedor, quiero arrancar la aplicación con una orden para comprobar que el
  entorno está sano antes de escribir funcionalidades.
- HU-2. Como desarrollador, quiero contratos y validaciones compartidas con tests para no
  duplicar reglas entre servidor y cliente.
- HU-3. Como mantenedor, quiero una única orden que ejecute tests, tipos y lint para saber si
  el proyecto está en verde.

## Definiciones

- **Verde**: tests, typecheck y lint terminan con código 0 en todos los paquetes.
- **Salud**: estado que indica si el servicio está vivo y si alcanza la base de datos.

## Requisitos funcionales (EARS)

- RF-1: CUANDO se solicita la comprobación de salud con la base de datos accesible, EL SISTEMA
  responde 200 con estado global "ok" y el estado de la base de datos.
- RF-2: SI la base de datos no responde al pedir la salud, ENTONCES EL SISTEMA responde 503 con
  estado global "degraded" y sin detalles internos.
- RF-3: CUANDO arranca el servicio, EL SISTEMA valida toda la configuración de entorno y termina
  con un error legible si falta o es inválida, sin mostrar secretos.
- RF-4: CUANDO se ejecuta la orden única de verificación, EL SISTEMA ejecuta tests, typecheck y
  lint de todos los paquetes y devuelve fallo si alguno falla.
- RF-5: EL SISTEMA mantiene un único conjunto de contratos validados compartido por servidor y
  cliente, sin tipos duplicados ni `any`.
- RF-6: CUANDO se levanta el entorno local, EL SISTEMA deja disponible una base de datos
  persistente entre reinicios del servicio.

## Requisitos no funcionales

- TypeScript estricto en todos los paquetes, sin supresiones de tipos.
- Configuración por variables de entorno; `.env.example` versionado y sin secretos en el repo.
- La comprobación de salud responde en menos de 200 ms con la base accesible en local.
- Arranque reproducible con las mismas órdenes documentadas en Windows, macOS y Linux.
- MongoDB se ejecuta en Docker con volumen persistente; la API y las herramientas corren en
  local. La paridad Windows/Linux se verifica en las órdenes documentadas, sin CI en esta spec.

## Casos límite

- Base de datos caída al arrancar: el servicio no entra en bucle de reinicio ni filtra la cadena
  de conexión en los logs.
- Base de datos caída o lenta: ambos casos se tratan igual, 503 "degraded", sin distinguir ni
  añadir estados.
- Variable de entorno ausente o con formato inválido: falla al arrancar, no en la primera petición.
- Base vacía: la comprobación de salud responde igualmente "ok".
- Dos verificaciones simultáneas: no comparten estado ni corrompen artefactos.

## Fuera de alcance

- Autenticación, usuarios y permisos.
- Modelos de libro, CRUD y búsqueda por ISBN.
- Interfaz de usuario y despliegue en producción.
- Datos de ejemplo y migraciones.

## Nota de seguridad

- Validación de entorno en el arranque con Zod; los errores no incluyen valores secretos.
- La comprobación de salud no revela versión, rutas internas ni detalles de la conexión.
- CORS restringido por configuración y cabeceras de seguridad activas desde la base.
- Logs sin cadenas de conexión, tokens ni cuerpos completos.

## Criterios de finalización

- RF-1 a RF-6 verificados con tests automatizados y demo manual del arranque.
- `pnpm test` y `pnpm check` en verde en el monorepo.
- `.env.example` completo y documentación de la API accesible solo en desarrollo.
- `MEMORY.md` actualizado y cambios sin commitear.

## Dudas abiertas

- Ninguna. Resueltas: base caída o lenta → 503 sin distinguir; MongoDB en Docker con volumen
  persistente y procesos en local; paridad Windows/Linux verificada en las órdenes
  documentadas, sin CI en esta spec.
