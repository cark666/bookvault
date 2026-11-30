# Plan NNN — <Nombre de la funcionalidad>

Spec: [spec.md](./spec.md) · Estado: borrador | aprobada | implementada

## Alcance

<Qué RF cubre este plan, en qué orden y qué queda para otra spec.>

## Contratos y datos

<Solo si aplica. Orden obligatorio: `packages/shared` → OpenAPI → API → web.>

- `packages/shared`: esquemas Zod que cambian y qué campos o estados añaden.
- OpenAPI: rutas, params, respuestas de éxito y errores (`400`, `404`, `409`, `429`, `503`).
- MongoDB: colecciones, campos e índices afectados; migración y copia si hay datos.

## Archivos y responsabilidades

| Archivo | Responsabilidad | RF |
| --- | --- | --- |
|  |  |  |

## Lógica pura

<Funciones, entradas y salidas. Si dependen del tiempo, `hoy` es un parámetro. Sin efectos
secundarios y sin Mongoose ni React.>

## Algoritmo (pseudocódigo)

```
<Pasos del caso principal y de los casos límite.>
```

## Interfaz

<Pantallas o endpoints. En UI: estados de carga, vacío y error; textos en español; tokens de
`tokens.css`; foco visible y responsive a 375 px y 1280 px.>

## Decisiones y alternativas descartadas

| Decisión | Por qué | Alternativa descartada |
| --- | --- | --- |
|  |  |  |

## Seguridad (OWASP)

<A01 control de acceso · A02 secretos · A03 inyección y Zod · A04 límites y timeouts ·
A05 helmet/CORS/Swagger · A07 rate limit · A09 logs sin datos · A10 SSRF. Solo lo relevante.>

## Estrategia de tests

<Vitest para lógica pura y checksum, Supertest para endpoints, Testing Library para
componentes, Playwright para el flujo e2e. Sin dependencias nuevas.>

## Riesgos y pendientes

<Qué puede fallar, qué se decide más adelante y qué depende del mantenedor.>
