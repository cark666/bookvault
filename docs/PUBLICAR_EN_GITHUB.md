# Publicar BookVault en GitHub

Guía para el mantenedor. Cuenta destino: **https://github.com/cark666**.
Nombre de repositorio propuesto: **`bookvault`** (cámbialo si prefieres otro).

> Los agentes no ejecutan `git add`, `git commit` ni `git push`. Estos comandos los lanza el
> mantenedor desde la raíz del proyecto.

## 0. Comprobar la cuenta correcta

Ahora mismo `gh` tiene dos cuentas y la activa no es `cark666`:

```powershell
gh auth switch --user cark666
gh auth status
```

Comprueba que la línea marcada como `Active account: true` es `cark666`.

Revisa también la identidad de los commits:

```powershell
git config --global user.name
git config --global user.email
```

Si no coincide con tu cuenta, configúrala (sin escribir el correo en la documentación):

```powershell
git config --global user.name "cark666"
git config --global user.email "tu-correo-de-github@ejemplo.com"
```

## 1. Inicializar el repositorio local

```powershell
git init
git branch -M main
```

## 2. Verificar que los secretos están ignorados

```powershell
git check-ignore -v apps/api/.env opencode.json
```

Debe mostrar una línea para cada archivo. Si alguno no aparece, **no continúes**: revisa
`.gitignore` antes de añadir nada.

Archivos que nunca deben subirse:

- `apps/api/.env` (variables reales y posibles claves).
- `opencode.json` (configuración local con la clave de Context7).
- Certificados, claves privadas, tokens y cadenas de conexión reales.

`opencode.example.json` sí se versiona: es la plantilla sin secretos.

## 3. Preparar y revisar el commit

```powershell
git add .
git status
git diff --cached --stat
```

Antes de confirmar, comprueba que no se cuela nada sensible:

```powershell
git diff --cached --name-only | Select-String -Pattern '\.env$|opencode\.json$|\.pem$|\.key$|\.p12$|\.pfx$'
```

Sin resultados = correcto. Si aparece `apps/api/.env` u `opencode.json`, quita ese archivo del
índice (`git restore --staged <archivo>`) y revisa `.gitignore`. No uses `git add -f`.

Commit inicial sugerido:

```powershell
git commit -m "feat: bootstrap BookVault with ISBN validation core"
```

## 4. Crear el repositorio y subirlo

Con GitHub CLI, en un solo paso:

```powershell
gh repo create bookvault --public --source=. --remote=origin --push `
  --description "Biblioteca personal de libros con validación ISBN"
```

Para un repositorio privado, cambia `--public` por `--private`.

### Alternativa sin `gh repo create`

Crea el repositorio vacío en GitHub (sin README, sin `.gitignore` y sin licencia), y después:

```powershell
git remote add origin https://github.com/cark666/bookvault.git
git push -u origin main
```

## 5. Verificar el resultado

```powershell
gh repo view cark666/bookvault --web
git status
git log --oneline -1
```

Debe abrirse `https://github.com/cark666/bookvault` y `git status` debe indicar que la rama está
al día con `origin/main`.

## Si algo falla

- **`gh repo create` dice que el nombre ya existe**: usa otro nombre o crea el remoto a mano con
  la alternativa del paso 4.
- **`remote origin already exists`**:
  ```powershell
  git remote set-url origin https://github.com/cark666/bookvault.git
  ```
- **Se subió un secreto por error**: considera la clave comprometida, rótala en el proveedor y
  elimínala del historial antes de seguir. No basta con borrar el archivo en un commit nuevo.
- **PowerShell no reconoce `gh`**: abre una terminal nueva o añade GitHub CLI al `PATH`.

## Recordatorio

- `apps/api/.env.example` y `opencode.example.json` son los únicos archivos de configuración que
  se versionan.
- Si añades una variable nueva, actualiza el `.example` correspondiente sin poner valores reales.
- El primer push debe revisarse con calma: es el momento más fácil para colar un secreto.
