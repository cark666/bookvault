# Informe — T1: núcleo ISBN en `@bookvault/shared`

**Fecha:** 30/11/2026 · **Spec:** `002-isbn` · **Tarea:** T1

## 1. Qué problema resolvía la tarea

Antes de consultar proveedores hacía falta una base determinista: saber si un ISBN es válido,
limpiar lo que pega el usuario y convertirlo a una forma única. Sin esto, el mismo libro podría
guardarse con dos identificadores o aceptarse con un checksum incorrecto.

## 2. Archivos tocados y para qué sirve cada uno

| Archivo | Para qué |
| --- | --- |
| `packages/shared/src/isbn/checksum.ts` | módulo 11 del ISBN-10, módulo 10 del ISBN-13 y conversión a ISBN-13 |
| `packages/shared/src/isbn/normalize.ts` | quita guiones/espacios, unifica la `x` y devuelve el `isbn13` canónico |
| `packages/shared/src/isbn/isbn.test.ts` | 13 tests de checksum, conversión, ceros y entradas inválidas |
| `packages/shared/src/index.ts` | exporta las funciones para API y futura web |

## 3. Qué se hizo paso a paso y en orden

1. Escribir primero los tests con los casos de la spec: ISBN-10 válido, su ISBN-13, `X`, `x`
   minúscula, ceros a la izquierda, dígito cambiado, prefijo “ISBN”, puntos, barras y longitudes
   incorrectas.
2. Ejecutar `pnpm --filter @bookvault/shared test` y confirmar el rojo: los módulos todavía no
   existían.
3. Implementar `checksum.ts` con dos validaciones y la conversión.
4. Implementar `normalize.ts` reutilizando las validaciones y conservando el ISBN como texto.
5. Exportar las funciones desde `index.ts`.
6. Pasar tests, typecheck, lint y build del paquete.

## 4. Conceptos técnicos que aparecieron

- **Checksum**: dígito de control. El ISBN-10 usa módulo 11 y el ISBN-13 módulo 10; un error de
  tecleo cambia la suma y se detecta sin red.
- **Pesos alternos**: en ISBN-13 se multiplica por 1 y por 3 de forma alterna; en ISBN-10 por
  10, 9, 8… hasta 1.
- **Normalización**: convertir todas las formas de escribir un ISBN a un único `isbn13`.
- **Texto, no número**: los ceros a la izquierda se perderían si se usara `number`; por eso todo
  se maneja como `string`.
- **Función pura**: misma entrada, misma salida, sin red ni reloj; se puede probar en milisegundos.

## 5. Comparación mental con Python

- Validar un ISBN es como validar el dígito de control de un DNI con una función pura.
- `normalizeIsbn` se parece a una función que recibe `"0-306-40615-2"` y devuelve un diccionario
  con la forma canónica.
- El patrón `return null` para una entrada inválida equivale a devolver `None` en Python; el
  llamador decide el mensaje y el código HTTP.

## 6. Cómo verificar que funciona

```bash
pnpm --filter @bookvault/shared test
pnpm --filter @bookvault/shared typecheck
pnpm --filter @bookvault/shared lint
pnpm --filter @bookvault/shared build
```

Resultado esperado: 18 tests en verde en `shared` (5 de salud + 13 de ISBN), typecheck y lint sin
errores. En el monorepo, `pnpm test` suma 45 tests y `pnpm check` sigue en verde.

Casos concretos que deben cumplirse:

- `normalizeIsbn('0-306-40615-2')` → `isbn13: '9780306406157'`.
- `normalizeIsbn('978-0-306-40615-7')` → el mismo `isbn13`.
- `normalizeIsbn('0-8044-2957-x')` → `isbn13: '9780804429573'`.
- `normalizeIsbn('978.0.306.40615.7')` → `null`.

## 7. Qué queda pendiente y por qué

- **T2**: contratos Zod, constantes, similitud de título, comparación de autoría y puntuación de
  candidatos.
- **T3–T10**: entorno, proveedores, caché, service, endpoint, OpenAPI y validación final.
- La integración con el CRUD y la UI se validará en las specs 003 y 004; T1 solo deja la base
  pura y compartida.
