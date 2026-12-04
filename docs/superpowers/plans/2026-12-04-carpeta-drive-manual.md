# Carpeta de Drive (fase 1: manual) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Guardar en la base de datos la carpeta de Drive de cada usuario y, tras cada descarga del DOF, ofrecer un acceso a esa carpeta con un mini tutorial (GIF) que se puede descartar y volver a abrir con «?».

**Architecture:** Dos columnas nuevas en `users` expuestas por `GET /api/auth/me` y editables con `PATCH /api/auth/me/preferences`. En el frontend, un hook `useDrivePreferences` lee/escribe esas preferencias; un componente `DriveFolderAccess` (con `DriveTutorial`: popover en escritorio, `Sheet` inferior en móvil) se monta en las tres descargas de `DOF.tsx`. Perfil pasa a leer/guardar la carpeta en el servidor y oculta las entregas automáticas.

**Tech Stack:** FastAPI + SQLAlchemy async + Alembic + pytest (sqlite en tests); React 18 + Vite + Radix (shadcn `ui/popover`, `ui/sheet`) + vitest/Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-04-carpeta-drive-manual-design.md`

## Global Constraints

- Todo el texto de UI y los mensajes de error en español.
- No pedir ningún permiso de Google nuevo (sin Drive API, sin Picker, sin scopes).
- Link válido: `https://drive.google.com/drive/folders/<id>`, con `/u/<n>/` opcional y query string opcional; se recorta espacio en blanco; vacío o `null` borra la carpeta.
- `drive_tutorial_dismissed` y `drive_folder_url` viven en la base de datos, nunca en localStorage.
- Invitados (`localStorage.userType === "guest"`) no ven nada de Drive y no llaman a `/api/auth/me`.
- GIF en `public/drive-tutorial.gif`, ≈ 600 px de ancho, < 2 MB.
- Tutorial: popover si `useIsMobile()` es falso; `Sheet` con `side="bottom"` si es verdadero.
- Textos fijos: «Ir a mi carpeta de Drive», «Configura tu carpeta de Drive», «Abrir mi carpeta», «No volver a mostrar», botón «?» con `aria-label="¿Cómo guardo el archivo en Drive?"`, título del tutorial «Guarda el archivo en tu carpeta», texto «Arrastra el archivo desde tus Descargas a tu carpeta de Drive.»

## Review Focus

- Links reales copiados de Drive (`…/folders/ID?usp=sharing`, `…/drive/u/1/folders/ID`, con espacios) → se aceptan y se guardan recortados. (Task 1)
- Link de un archivo (`/file/d/…`) o de otro sitio → 422 con mensaje claro, Perfil lo muestra sin borrar lo escrito. (Tasks 1 y 5)
- Sesión expirada pero `userType === "registered"` en localStorage → `/me` responde 401: `DriveFolderAccess` no muestra nada (ni «Configura…») y no rompe la página. (Tasks 3 y 4)
- Bloqueadores de pop-ups: abrir Drive debe ser un `<a href target="_blank" rel="noopener noreferrer">` que el usuario toca, nunca `window.open` tras un `await`. (Task 4)
- Guardar `drive_tutorial_dismissed` falla (sin red) → Drive igual se abre; el tutorial reaparece la próxima vez. (Task 4)

---

### Task 1: Backend — columnas, `/me` y `PATCH /api/auth/me/preferences`

**Files:**
- Modify: `backend/models.py` (clase `User`)
- Create: `backend/alembic/versions/<rev>_add_drive_preferences.py` (`down_revision = "62c7bacc1c95"`)
- Modify: `backend/auth/schemas.py` (`UserResponse`, nuevo `PreferencesUpdate`)
- Modify: `backend/routers/auth.py` (nuevo endpoint)
- Test: `backend/tests/test_auth_preferences.py`

**Interfaces:**
- Produces: `User.drive_folder_url: str | None`, `User.drive_tutorial_dismissed: bool` (server_default `false`).
- Produces: `UserResponse` gana `drive_folder_url: str | None = None` y `drive_tutorial_dismissed: bool = False` (lo devuelven register/login/google/me).
- Produces: `PATCH /api/auth/me/preferences`, body `PreferencesUpdate {drive_folder_url?: str | None, drive_tutorial_dismissed?: bool}`; solo actualiza los campos presentes (`model_fields_set`); responde `UserResponse`; 401 sin sesión; 422 con `detail` que contenga «carpeta de Google Drive» si el link no es válido.

- [ ] **Step 1: Write the failing tests** en `test_auth_preferences.py` (reusa el helper `_register` de `test_auth_me_logout.py`, copiándolo):
  - `test_me_includes_drive_defaults`: tras registrar, `/me` trae `drive_folder_url is None` y `drive_tutorial_dismissed is False`.
  - `test_save_folder_url`: PATCH `{"drive_folder_url": "https://drive.google.com/drive/folders/1AbC_d-9"}` → 200 y `/me` devuelve ese valor.
  - `test_accepts_real_world_links` (parametrizado): `".../drive/folders/1AbC?usp=sharing"`, `".../drive/u/1/folders/1AbC"`, `"  https://drive.google.com/drive/folders/1AbC  "` → 200; el último se guarda sin espacios.
  - `test_rejects_non_folder_links` (parametrizado): `"https://drive.google.com/file/d/1AbC/view"`, `"https://example.com/folders/1AbC"`, `"drive.google.com/drive/folders/1AbC"` → 422 y `"carpeta de Google Drive"` en el texto de la respuesta.
  - `test_empty_or_null_clears_folder`: guarda un link y luego PATCH `{"drive_folder_url": ""}` → `/me` da `None`; igual con `null`.
  - `test_dismiss_tutorial_keeps_folder`: guarda link, PATCH `{"drive_tutorial_dismissed": true}` → `/me` conserva el link y trae `true`.
  - `test_preferences_requires_session`: PATCH sin cookie → 401.

- [ ] **Step 2: Run to verify they fail**
  Run: `cd backend && python -m pytest tests/test_auth_preferences.py -q`
  Expected: FAIL (404 en el endpoint / KeyError en los campos).

- [ ] **Step 3: Implement**
  - `models.User`: `drive_folder_url = Column(String, nullable=True)`, `drive_tutorial_dismissed = Column(Boolean, nullable=False, server_default=sa.false())`.
  - Migración a mano (`op.add_column` ×2, `server_default=sa.false()` para el booleano; `downgrade` con `op.drop_column` ×2). Generar el id con `alembic revision -m "add drive preferences"` y rellenar.
  - `PreferencesUpdate` con `field_validator("drive_folder_url")`: `strip()`; `""` → `None`; si no casa con `^https://drive\.google\.com/drive/(u/\d+/)?folders/[A-Za-z0-9_-]+/?(\?.*)?$` → `ValueError("Pega el link de una carpeta de Google Drive (https://drive.google.com/drive/folders/...).")`.
  - Endpoint en `routers/auth.py`: depende de `get_current_user` y `get_db`; aplica `setattr` por cada campo de `payload.model_fields_set`; `commit` + `refresh`; devuelve el usuario. FastAPI reutiliza la misma sesión de `get_db` dentro de la petición, así que el usuario de `get_current_user` se puede modificar y hacer `commit` con `db`.

- [ ] **Step 4: Run to verify they pass, plus the whole suite**
  Run: `cd backend && python -m pytest -q`
  Expected: todos PASS (26 previos + nuevos).

- [ ] **Step 5: Verify the migration on Postgres**
  Run: `docker run -d --rm --name kof-mig -e POSTGRES_PASSWORD=x -e POSTGRES_USER=kof -e POSTGRES_DB=kof -p 15432:5432 postgres:16-alpine`, esperar `pg_isready`, luego en `backend/`: `DATABASE_URL=postgresql+asyncpg://kof:x@localhost:15432/kof alembic upgrade head && ... alembic downgrade -1 && ... alembic upgrade head`; `docker stop kof-mig`.
  Expected: las tres órdenes sin error.

- [ ] **Step 6: Commit**
  `git add backend/ && git commit -m "feat(auth): store Drive folder and tutorial preference per user"`

---

### Task 2: `authApi` — `me()` y `updatePreferences()`

**Files:**
- Modify: `src/app/lib/authApi.ts`
- Test: `src/app/lib/authApi.test.ts`

**Interfaces:**
- Consumes: endpoints de Task 1.
- Produces: `AuthUser` gana `drive_folder_url: string | null` y `drive_tutorial_dismissed: boolean`.
- Produces: `me(): Promise<AuthUser>` (GET `/api/auth/me`), `updatePreferences(input: { drive_folder_url?: string | null; drive_tutorial_dismissed?: boolean }): Promise<AuthUser>` (PATCH `/api/auth/me/preferences`). Errores: `Error` con el `detail` del servidor; si `detail` es la lista de errores de validación de FastAPI, usar el `msg` del primero sin el prefijo `"Value error, "`.

- [ ] **Step 1: Write the failing tests**
  - `me performs a GET with credentials`: `fetch` llamado con `"/api/auth/me"` y `expect.objectContaining({ method: "GET", credentials: "include" })`, devuelve el usuario.
  - `updatePreferences sends a PATCH with the body`: método `"PATCH"`, body `JSON.stringify({ drive_folder_url: "https://drive.google.com/drive/folders/X" })`.
  - `updatePreferences surfaces the validation message`: respuesta 422 con `{ detail: [{ msg: "Value error, Pega el link de una carpeta de Google Drive (https://drive.google.com/drive/folders/...)." }] }` → rechaza con `Error` cuyo `message` empieza con `"Pega el link de una carpeta de Google Drive"`.

- [ ] **Step 2: Run to verify they fail**
  Run: `pnpm exec vitest run src/app/lib/authApi.test.ts`
  Expected: FAIL (`me`/`updatePreferences` no existen).

- [ ] **Step 3: Implement** — generalizar `request<T>(path, body?, method = "POST")` (sin body en GET) y extraer el mensaje de error como se describe arriba; los exports existentes no cambian.

- [ ] **Step 4: Run all frontend tests**
  Run: `pnpm test`
  Expected: PASS.

- [ ] **Step 5: Commit**
  `git add src/app/lib/authApi.ts src/app/lib/authApi.test.ts && git commit -m "feat(frontend): authApi me() and updatePreferences()"`

---

### Task 3: Hook `useDrivePreferences`

**Files:**
- Create: `src/app/lib/useDrivePreferences.ts`
- Test: `src/app/lib/useDrivePreferences.test.tsx`

**Interfaces:**
- Consumes: `authApi.me`, `authApi.updatePreferences` (Task 2).
- Produces:
  ```ts
  type DrivePrefsStatus = "guest" | "loading" | "ready" | "error";
  function useDrivePreferences(): {
    status: DrivePrefsStatus;
    folderUrl: string | null;
    tutorialDismissed: boolean;
    saveFolderUrl(url: string): Promise<void>;     // lanza Error con mensaje del servidor
    dismissTutorial(): Promise<void>;             // optimista; si falla, revierte sin lanzar
  };
  ```
  `status === "guest"` cuando `localStorage.userType !== "registered"` (no llama a `me`). `"error"` cuando `me()` rechaza (incluye 401).

- [ ] **Step 1: Write the failing tests** (con `renderHook`, `vi.mock("./authApi")`):
  - `guest never calls the API`: `userType = "guest"` → `status "guest"`, `me` no llamado.
  - `loads preferences for registered users`: `me` resuelve `{drive_folder_url: "https://drive.google.com/drive/folders/X", drive_tutorial_dismissed: true, ...}` → `status "ready"`, valores expuestos.
  - `expired session yields error`: `me` rechaza → `status "error"`.
  - `saveFolderUrl updates state and propagates errors`: éxito actualiza `folderUrl`; rechazo con `Error("Pega el link…")` hace que `saveFolderUrl` rechace con ese mensaje y `folderUrl` no cambie.
  - `dismissTutorial reverts on failure`: `updatePreferences` rechaza → `tutorialDismissed` vuelve a `false` y la promesa resuelve.

- [ ] **Step 2: Run to verify they fail**
  Run: `pnpm exec vitest run src/app/lib/useDrivePreferences.test.tsx`
  Expected: FAIL (módulo no existe).

- [ ] **Step 3: Implement** `useDrivePreferences` con `useState`/`useEffect` (sin librerías nuevas); ignora respuestas que lleguen tras desmontar.

- [ ] **Step 4: Run all frontend tests** — `pnpm test` → PASS.

- [ ] **Step 5: Commit**
  `git add src/app/lib/useDrivePreferences.* && git commit -m "feat(frontend): useDrivePreferences hook"`

---

### Task 4: `DriveFolderAccess` + `DriveTutorial`

**Files:**
- Create: `src/app/components/drive/DriveFolderAccess.tsx`
- Create: `src/app/components/drive/DriveTutorial.tsx`
- Create: `public/drive-tutorial.gif` (placeholder temporal: cualquier GIF pequeño válido; Task 7 lo reemplaza)
- Test: `src/app/components/drive/DriveFolderAccess.test.tsx`

**Interfaces:**
- Consumes: `useDrivePreferences` (Task 3), `useIsMobile` (`ui/use-mobile`), `ui/popover`, `ui/sheet`.
- Produces: `<DriveFolderAccess />` (sin props) y `<DriveTutorial open onOpenChange folderUrl trigger? onDismiss />` (el padre controla `open`; `onDismiss()` se llama al marcar «No volver a mostrar»).

Comportamiento (de la spec): `guest`/`loading`/`error` → no renderiza nada. `ready` sin carpeta → enlace «Configura tu carpeta de Drive» a `/profile` (con `useNavigate`). `ready` con carpeta y tutorial no descartado → botón «Ir a mi carpeta de Drive» que abre `DriveTutorial`. Descartado → `<a>` «Ir a mi carpeta de Drive» con `href={folderUrl} target="_blank" rel="noopener noreferrer"`. Con carpeta, siempre un botón «?» (`aria-label="¿Cómo guardo el archivo en Drive?"`) que abre `DriveTutorial`. Dentro del tutorial: título y texto fijos, `<img src="/drive-tutorial.gif" alt="Animación: arrastrar el archivo desde Descargas a la carpeta de Drive">`, `<a>` «Abrir mi carpeta» (mismos atributos que arriba) y casilla «No volver a mostrar».

- [ ] **Step 1: Write the failing tests** (mock de `../../lib/useDrivePreferences`, de `react-router` y de `../ui/use-mobile`):
  - `renders nothing for guests, loading and errors` (tres casos) → `container` vacío.
  - `asks to configure when there is no folder` → enlace «Configura tu carpeta de Drive»; al tocarlo, `navigate("/profile")`.
  - `first time opens the tutorial with the folder link` → tocar «Ir a mi carpeta de Drive» muestra «Guarda el archivo en tu carpeta», la imagen con `src="/drive-tutorial.gif"` y un link «Abrir mi carpeta» con el `href` de la carpeta, `target="_blank"` y `rel="noopener noreferrer"`.
  - `dismissing calls dismissTutorial` → marcar «No volver a mostrar» llama `dismissTutorial` una vez.
  - `after dismissing the main button links straight to Drive` → con `tutorialDismissed: true`, «Ir a mi carpeta de Drive» es un `link` con el `href` de la carpeta.
  - `question button always reopens the tutorial` → con `tutorialDismissed: true`, tocar el botón «¿Cómo guardo el archivo en Drive?» muestra el tutorial.
  - `uses a bottom sheet on mobile` → con `useIsMobile` en `true`, el tutorial se renderiza dentro de un `role="dialog"`.

- [ ] **Step 2: Run to verify they fail**
  Run: `pnpm exec vitest run src/app/components/drive`
  Expected: FAIL.

- [ ] **Step 3: Implement** ambos componentes con los estilos de la app (verdes `rgba(79,119,45,0.85)`, `var(--evergreen)`, bordes redondeados como los botones de `DOF.tsx`). En escritorio el `PopoverAnchor`/trigger es el botón principal; el «?» abre el mismo tutorial.

- [ ] **Step 4: Run all frontend tests** — `pnpm test` → PASS.

- [ ] **Step 5: Commit**
  `git add src/app/components/drive public/drive-tutorial.gif && git commit -m "feat(frontend): Drive folder access with tutorial"`

---

### Task 5: Perfil — carpeta en el servidor y sin entregas automáticas

**Files:**
- Modify: `src/app/components/Profile.tsx`
- Test: `src/app/components/Profile.test.tsx`

**Interfaces:**
- Consumes: `useDrivePreferences` (Task 3).

- [ ] **Step 1: Write the failing tests** (añadir a `Profile.test.tsx`; mock de `../lib/useDrivePreferences`):
  - `shows the saved folder from the server` → el input trae `folderUrl`.
  - `saves the folder and confirms inline` → escribir un link y tocar «Guardar» llama `saveFolderUrl(link)` y aparece «Carpeta guardada.»; `window.alert` no se llama.
  - `shows the server validation error and keeps the text` → `saveFolderUrl` rechaza con `Error("Pega el link de una carpeta de Google Drive …")` → se muestra ese mensaje y el input conserva lo escrito.
  - `hides automatic deliveries` → no existe el texto «Entrega automática del DOF» ni botones de pausar/reanudar.
  - Los dos tests de logout existentes siguen pasando.

- [ ] **Step 2: Run to verify they fail**
  Run: `pnpm exec vitest run src/app/components/Profile.test.tsx`
  Expected: FAIL.

- [ ] **Step 3: Implement** — quitar `driveLink`/`cronStatus` de localStorage y su estado; usar el hook; borrar el bloque `{/* Cron Job Settings */}` y los imports de iconos que queden sin uso. El texto de invitado de la línea ~125 deja de mencionar «entregas automáticas del DOF» (queda: «Crea una cuenta para guardar tu carpeta de Drive.»).

- [ ] **Step 4: Run all frontend tests** — `pnpm test` → PASS.

- [ ] **Step 5: Commit**
  `git add src/app/components/Profile.* && git commit -m "feat(frontend): Profile saves Drive folder on the server, hide deliveries"`

---

### Task 6: Montar `DriveFolderAccess` en las tres descargas de `DOF.tsx`

**Files:**
- Modify: `src/app/components/DOF.tsx` (`DiariosView` → `renderEdicion`, `NotasView` → botón «Descargar DOC», `DocumentosView` → `descargar`)
- Test: `src/app/components/DOF.test.tsx`

**Interfaces:**
- Consumes: `<DriveFolderAccess />` (Task 4).

Regla: el acceso aparece **después** de tocar una descarga (estado local `downloaded: boolean` por vista; en `DiariosView`, por edición) y se queda visible.

- [ ] **Step 1: Write the failing tests** (mock de `./drive/DriveFolderAccess` como `<div data-testid="drive-access" />`, `fetch` simulado):
  - `Documentos: shows Drive access after downloading` → entrar a «Documentos», `fetch` resuelve `{ messageCode: 200, diario: { codDiario: 1 } }`, `window.open` espiado; tocar «PDF» → `window.open` llamado con `"/api/documentos/pdf/1"` y aparece `drive-access`. Antes del clic no está.
  - `Documentos: no Drive access when the diary does not exist` → `fetch` resuelve `{ messageCode: 404 }` → se muestra el error y no aparece `drive-access`.
  - `Consultar Diario: shows Drive access after clicking ePub` → `fetch` del listado con una edición Matutina con `codDiario: 7` → tocar el link «ePub» hace aparecer `drive-access` en esa tarjeta.
  - `Notas: shows Drive access after downloading the DOC` → nota seleccionada con `existeDoc: "S"` → tocar «Descargar DOC» hace aparecer `drive-access`.

- [ ] **Step 2: Run to verify they fail**
  Run: `pnpm exec vitest run src/app/components/DOF.test.tsx`
  Expected: FAIL.

- [ ] **Step 3: Implement** — `onClick` en los `<a>` existentes que marca `downloaded` (sin `preventDefault`); en `descargar`, marcar solo tras `window.open`. Renderizar `<DriveFolderAccess />` debajo de los botones correspondientes.

- [ ] **Step 4: Run all frontend tests and build**
  Run: `pnpm test && pnpm build`
  Expected: PASS y build sin errores.

- [ ] **Step 5: Commit**
  `git add src/app/components/DOF.* && git commit -m "feat(frontend): offer Drive folder after every DOF download"`

---

### Task 7: GIF del tutorial y verificación de punta a punta

**Files:**
- Replace: `public/drive-tutorial.gif` (desde el video de Pili)
- Modify: `DEPLOY.md` no cambia; `README.md` solo si menciona la carpeta de Drive en localStorage.

- [ ] **Step 1: Generate the GIF** con ffmpeg (paleta en dos pasadas):
  `ffmpeg -i <video> -vf "fps=10,scale=600:-1:flags=lanczos,palettegen" pal.png && ffmpeg -i <video> -i pal.png -lavfi "fps=10,scale=600:-1:flags=lanczos[x];[x][1:v]paletteuse" public/drive-tutorial.gif`
  Expected: archivo < 2 MB (`ls -l`); si pasa, bajar a `fps=8` o recortar con `-ss/-t`.

- [ ] **Step 2: End-to-end on the production stack locally** — construir ambas imágenes, levantar `docker-compose.prod.yml` con nombre/puerto de prueba (como en el PR #3), comprobar en logs `Running upgrade 62c7bacc1c95 -> <rev>`; con el navegador: registrarse, guardar un link inválido (ver mensaje) y uno válido, ir a Documentos, descargar, ver «Ir a mi carpeta de Drive» → tutorial con GIF → «No volver a mostrar» → recargar → el botón abre Drive directo y «?» reabre el tutorial; probar vista móvil (375 px). Bajar el stack con `down -v`.
  Expected: todo como en la spec, sin errores en consola.

- [ ] **Step 3: Commit**
  `git add public/drive-tutorial.gif && git commit -m "feat(frontend): Drive tutorial animation"`
