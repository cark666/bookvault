# Spec NNN — <Nombre de la funcionalidad>

Estado: borrador | aprobada | implementada

## Contexto y objetivo

<Qué problema resuelve y por qué merece la pena. Un párrafo.>

## Usuarios / actores

<Quién lo usa.>

## Historias de usuario

- HU-1. Como <rol>, quiero <acción> para <beneficio>.

## Definiciones

<Solo si hay términos que puedan interpretarse de varias formas. Si no, se elimina la sección.>

## Requisitos funcionales (EARS)

- RF-1: CUANDO <evento>, EL SISTEMA <respuesta>.
- RF-2: SI <condición no deseada>, ENTONCES EL SISTEMA <respuesta>.
- RF-3: MIENTRAS <estado>, EL SISTEMA <respuesta>.
- RF-4: EL SISTEMA <comportamiento permanente>.

Cada RF debe ser verificable: nada de "rápido", "intenso" o "bonito" sin un criterio medible.

## Requisitos no funcionales

<Solo los que apliquen: rendimiento, seguridad, plataformas, idioma, accesibilidad.>

## Casos límite

<Vacíos, duplicados, datos corruptos, límites, concurrencia.>

## Fuera de alcance

<Lo que explícitamente NO se hace en esta iteración.>

## Nota de seguridad

<Validación en backend, datos expuestos, autorización, secretos y logs. Obligatoria en toda
spec nueva.>

## Criterios de finalización

<Todos los RF con test en verde + demo manual del flujo principal + `pnpm test` y `pnpm check`
en verde.>

## Dudas abiertas

- [NECESITA ACLARACIÓN] <duda>
