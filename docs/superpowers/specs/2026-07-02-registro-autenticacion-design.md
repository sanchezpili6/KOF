# Diseño: Sistema de autenticación y pantalla de registro

**Fecha:** 2026-07-02
**Estado:** Aprobado para planificación

## Resumen

KOF actualmente simula login/registro guardando flags en `localStorage`, sin backend
real de autenticación. Este diseño cubre el sistema de autenticación completo:
registro con email + contraseña + pregunta de seguridad, login, registro/login con
Google, recuperación de contraseña, y la pantalla que expone todo esto, extendiendo
el componente `Login.tsx` existente.

## Alcance

**Incluido:**
- Registro con email + contraseña + pregunta de seguridad
- Login con email + contraseña
- Registro/login con Google (Google Identity Services, ID token verificado en backend)
- Recuperación de contraseña vía pregunta de seguridad (flujo de 3 pasos)
- Sesión vía JWT en cookie httpOnly
- Pantalla de UI (extiende `Login.tsx`)
- Base de datos PostgreSQL nueva, vía Docker Compose

**Fuera de alcance** (trabajo futuro si se necesita):
- Verificación de email
- Autenticación de dos factores (2FA)
- Refresh tokens / rotación de sesión
- Rate limiting en login/recuperación
- Roles y permisos

## Modelo de datos

Tabla `users` (PostgreSQL):

| Campo | Tipo | Notas |
|---|---|---|
| id | UUID (PK) | |
| email | string, unique, not null | índice único, identifica la cuenta sin importar el método de login |
| name | string, not null | |
| password_hash | string, nullable | NULL si la cuenta es solo-Google |
| security_question | string, nullable | una de la lista predefinida (ver abajo) |
| security_answer_hash | string, nullable | respuesta normalizada (lowercase + trim) y hasheada |
| google_id | string, unique, nullable | `sub` de Google; NULL si no está vinculada |
| created_at | timestamp | |

Reglas:
- `email` siempre requerido y único.
- Registro tradicional: `password_hash`, `security_question`, `security_answer_hash` llenos; `google_id` NULL.
- Registro con Google: `google_id` y `email`/`name` llenos; `password_hash`/`security_question`/`security_answer_hash` quedan NULL (esa cuenta solo puede entrar con Google).
- Si alguien inicia sesión con Google usando un email que ya existía como cuenta tradicional, se vincula `google_id` a esa cuenta existente (no se crea una segunda).

## Backend — Endpoints (FastAPI)

Todos bajo el prefijo `/api/auth`.

**`POST /api/auth/register`**
Body: `{ name, email, password, security_question, security_answer }`
- 409 si el email ya existe
- Password mínimo 8 caracteres
- Hashea `password` y `security_answer` (Argon2, `argon2-cffi`)
- Crea el usuario, genera JWT, lo setea como cookie httpOnly, responde con datos del usuario (sin hashes)

**`POST /api/auth/login`**
Body: `{ email, password }`
- 401 genérico si no coincide o no existe (no filtra si el email existe)
- Si `password_hash` es NULL, responde indicando que esa cuenta usa Google
- Genera JWT y cookie igual que en registro

**`POST /api/auth/google`**
Body: `{ id_token }`
- Verifica el `id_token` contra Google (`google-auth`), extrae `sub`, `email`, `name`
- Si existe usuario con ese `google_id` → login
- Si existe usuario con ese `email` sin `google_id` → lo vincula
- Si no existe → crea usuario nuevo (campos tradicionales en NULL)
- Genera JWT y cookie

**Recuperación de contraseña (3 pasos):**
1. `POST /api/auth/forgot-password/lookup` — `{ email }` → responde con `security_question` del usuario (404 genérico si no existe o es cuenta solo-Google)
2. `POST /api/auth/forgot-password/verify` — `{ email, security_answer }` → verifica hash; si es correcta, responde un token de reseteo de un solo uso (10 min de validez, firmado con el mismo secreto JWT)
3. `POST /api/auth/forgot-password/reset` — `{ reset_token, new_password }` → valida el token, actualiza `password_hash`

**Sesión:**
- `GET /api/auth/me` — usuario actual desde la cookie
- `POST /api/auth/logout` — borra la cookie

## Infraestructura

**Nuevas dependencias backend** (`requirements.txt`):
`sqlalchemy`, `asyncpg`, `alembic`, `argon2-cffi`, `pyjwt`, `google-auth`

**`docker-compose.yml`** — nuevo servicio `db` (Postgres 16), con volumen persistente
`kof_db_data`. El servicio `backend` depende de `db`. Variables nuevas vía `.env`
(no versionado): `DATABASE_URL`, `JWT_SECRET`, `GOOGLE_CLIENT_ID`.

**Google Cloud:** requiere un proyecto en Google Cloud Console con pantalla de
consentimiento OAuth y un Client ID tipo "Web application", con orígenes
autorizados para `localhost:5173` (dev) y el dominio de producción. El Client ID
es público: va tanto en frontend (botón) como en backend (verificación del token).

## Seguridad

- Cookie JWT: `httpOnly`, `secure` (HTTPS en prod), `sameSite=lax`
- Mensajes de error genéricos en login/recuperación (no confirmar si un email existe)
- CORS ya limitado a orígenes del frontend (`backend/main.py:26-29`), sin cambios
- Progreso del flujo de recuperación se guarda en estado de React (no en la URL), para no exponer la respuesta de seguridad en la barra de direcciones
- Nota para el futuro: sin rate limiting en esta iteración; agregarlo si se detecta fuerza bruta en producción

## Frontend — `Login.tsx`

Se reemplaza el estado `isRegister: boolean` actual por:

```ts
type Mode =
  | "login"
  | "register-step1"
  | "register-step2"
  | "forgot-step1"
  | "forgot-step2"
  | "forgot-step3";
```

Todo vive en la misma ruta `/login` y el mismo componente — no se agregan rutas nuevas.

**Login** (`mode: "login"`): igual que hoy (email + contraseña), agrega:
- Link "¿Olvidaste tu contraseña?" bajo el botón de submit → `mode: "forgot-step1"`
- Botón "Continuar con Google" (además del botón de invitado existente)

**Registro paso 1** (`mode: "register-step1"`, indicador de progreso "1 de 2"):
- Campos: Nombre, Correo, Contraseña, Confirmar contraseña
- Botón "Siguiente →": valida cliente-side (contraseñas coinciden, mínimo 8
  caracteres) y avanza a `register-step2`, sin llamar al backend todavía
- Botón "Continuar con Google": llama `POST /api/auth/google` directo, saltándose el paso 2

**Registro paso 2** (`mode: "register-step2"`, indicador "2 de 2"):
- Campos: dropdown de pregunta de seguridad + input de respuesta
- Botón "Registrarse": llama `POST /api/auth/register` con los datos acumulados del paso 1 + este paso
- Link "← Atrás" vuelve a `register-step1` sin perder lo ya escrito

**Preguntas de seguridad predefinidas (dropdown):**
1. ¿Quién es la persona que peor te cae?
2. ¿Quién es la persona que mejor te cae?
3. ¿Qué canción le dedicarías a quien te cae mal?
4. ¿Qué canción le dedicarías a quien te cae bien?

**Recuperación de contraseña** (3 pasos, mismo estilo de tarjeta e indicador de
puntos de progreso):
- **Paso 1** (`forgot-step1`): input de correo, botón "Continuar →" → llama `lookup`
- **Paso 2** (`forgot-step2`): muestra la pregunta de seguridad devuelta por el
  backend (recuadro de solo lectura) + input de respuesta, botón "Verificar →" → llama `verify`
- **Paso 3** (`forgot-step3`): input de nueva contraseña + confirmar, botón "✓
  Guardar y continuar" → llama `reset`, redirige a `mode: "login"` con mensaje de éxito
- Cada paso (excepto el 3) tiene link "← Volver a inicio de sesión"

**Manejo de errores:** área de texto de error discreta (rojo, acorde a la
paleta) arriba del botón de submit en cada paso, para errores de backend (email
duplicado, credenciales inválidas, respuesta de seguridad incorrecta, token de
reseteo expirado, etc.)

**Estilo visual:** se reutilizan exactamente los estilos ya definidos en
`Login.tsx` (tarjeta `rgba(255,255,255,0.6)` con blur, inputs con borde
`rgba(144,169,85,0.3)` que cambia a `var(--fern)` en focus, botón primario
`rgba(79,119,45,0.85)`, paleta `--evergreen`/`--hunter-green`/`--fern`/`--palm-leaf`).
Se agrega un indicador de pasos (barra de puntos, el activo en `var(--fern)`)
arriba del formulario cuando el flujo tiene más de un paso (registro y
recuperación).

## Mockups de referencia

Ver capturas generadas durante el brainstorming en
`.superpowers/brainstorm/31709-1783030235/content/` (`layout-options.html` y
`forgot-password-flow.html`) — no versionadas (carpeta en `.gitignore`), sirven
como referencia visual del layout aprobado.
