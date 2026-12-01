# SPEC — contrato del proyecto

**Estado:** v0.7 — specs 001–006 implementadas; siguiente, mantenimiento y despliegue
**Fuente de verdad detallada:** [`../specs/001-base/spec.md`](../specs/001-base/spec.md)
**Módulo ISBN (implementado):** [`../specs/002-isbn/spec.md`](../specs/002-isbn/spec.md)
**Catálogo de libros (implementado):** [`../specs/003-books/spec.md`](../specs/003-books/spec.md)
**Interfaz (implementada):** [`../specs/004-frontend/spec.md`](../specs/004-frontend/spec.md)
**Descubrimiento (implementado):** [`../specs/006-discovery-search/spec.md`](../specs/006-discovery-search/spec.md)

BookVault gestiona una biblioteca personal de libros con validación por ISBN contra Open
Library y Google Books. Un solo usuario, sin cuentas. El catálogo debe ser fiable: cada libro
queda marcado como verificado, con discrepancia, no encontrado o sin ISBN.

## Requisitos de la base (RF-01 a RF-06)

| ID | Requisito | Criterio de aceptación |
| --- | --- | --- |
| RF-01 | Salud del servicio | Con Mongo accesible, `GET /health` responde `200 {"status":"ok","db":"up"}` |
| RF-02 | Salud degradada | Si Mongo falla o tarda, `503 {"status":"degraded","db":"down"}` sin detalles internos |
| RF-03 | Entorno validado | Al arrancar, una variable ausente o inválida detiene el proceso sin mostrar su valor |
| RF-04 | Orden única de verificación | `pnpm test` y `pnpm check` fallan si algo falla en cualquier paquete |
| RF-05 | Contratos únicos | Servidor y cliente comparten los tipos de `@bookvault/shared`; sin `any` |
| RF-06 | Datos persistentes | Mongo en Docker conserva los datos tras reiniciar el servicio |

## Fuera de alcance de la base

Autenticación, CRUD de libros, proveedores ISBN, interfaz de usuario y despliegue.

## Requisitos futuros (resumen)

- **RF-10** Alta, consulta, edición y borrado de libros (spec 003, implementada).
- **RF-11** Checksum ISBN obligatorio y normalización (implementado, spec 002).
- **RF-12** Validación contra proveedores con caché de 30 días (implementado, spec 002).
- **RF-13** Interfaz monocroma con estados de validación, listado, ficha, formulario, guardia de
  cambios sin guardar, accesibilidad y responsive (spec 004, implementada).
- **RF-14** Búsqueda externa por título, autoría o ISBN y alta directa desde resultados (spec 006,
  implementada).

Cada uno tendrá su propia spec en `specs/NNN-*/`; este archivo solo resume el contrato.

## Preguntas abiertas

Ninguna para la base. Las de despliegue (Hetzner, Mongo propio o Atlas) se resolverán en su spec.
