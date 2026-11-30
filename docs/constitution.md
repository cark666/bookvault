# Constitución de BookVault
Principios innegociables. Toda spec, plan y tarea debe cumplirlos. 

1. **Stack mínimo**: nada nuevo entra sin aprobación previa; si una funcionalidad exige otra
   dependencia, framework, ORM o servicio, se resuelve con lo que ya hay o no se hace.
2. **La spec precede al código**: `packages/shared` y OpenAPI son la fuente de verdad; todo cambio
   de contrato sigue shared → OpenAPI → API → web, y una spec sin actualizar es un cambio incompleto.
3. **Lógica separada de la interfaz**: las reglas viven en `shared` y en los services; React solo
   presenta y valida con los mismos esquemas, y el navegador nunca calcula ISBN ni llama a proveedores.
4. **Tests con lo instalado**: Vitest, Supertest y Testing Library ya forman parte del stack; no se
   añaden dependencias para probar, y checksum, puntuación y contratos siempre llevan test. Ningún
   paso del proceso avanza con tests en rojo: `pnpm test` y `pnpm check` deben estar en verde.
5. **Datos del usuario protegidos**: nada se borra ni se migra sin copia y aviso; un ISBN con
   checksum inválido no se guarda; secretos y `.env` nunca salen del repo, de los logs ni de la UI.
6. **Inglés para construir, español para usar**: identificadores, archivos y ramas en inglés;
   interfaz, errores y comentarios en español.
