# Carpeta de Drive (fase 1: manual) — diseño

## Por qué

El objetivo de KOF es que el papá de Pili abra en su Kobo una carpeta de Google Drive
y encuentre ahí el ePub del DOF, sin hacer nada más. La automatización completa
(KOF sube el archivo solo, con un cron que se puede pausar y reanudar) necesita
permisos de Drive de larga duración, y eso obliga a publicar la app en Google
(en modo Prueba los permisos caducan a los 7 días), lo que a su vez requiere
política de privacidad y términos. Mientras eso se hace, esta fase deja un flujo
**manual pero guiado** que ya sirve: descargar y arrastrar a la carpeta.

## Objetivos

1. Cada usuario registrado guarda el link de su carpeta de Drive **en la base de datos**
   (no en localStorage): la ve desde cualquier dispositivo y no se pierde al cerrar sesión.
2. Al descargar un DOF aparece un acceso a su carpeta de Drive, en las **tres** descargas
   de `DOF.tsx`: «Descargar» (fecha + edición, PDF/ePub), los PDF/ePub del listado
   por fecha y el DOC de las notas.
3. Un mini tutorial con un GIF muestra cómo arrastrar el archivo de Descargas a la carpeta.
4. Se oculta la sección de entregas automáticas (pausar/reanudar) de Perfil, que aún no funciona.

## No-objetivos (fase 2, diseño aparte)

- Conexión con permisos a Drive, buscador de carpetas (Google Picker), subida automática.
- Cron de entregas por usuario con pausa/reanudar real.
- Páginas de privacidad y términos, publicación de la app en Google.

## Anti-objetivos

- Pedir cualquier permiso de Google más allá del login actual.
- Que tu papá tenga que pensar: el tutorial debe estar a un toque siempre.

## Enfoques considerados (pantalla)

Qué pasa al tocar «Ir a mi carpeta de Drive»:

1. Siempre primero el tutorial (GIF + «Abrir mi carpeta ↗»). Siempre lo ve, un clic extra cada vez.
2. Abre Drive de inmediato y el tutorial queda en KOF. Un clic, pero la pestaña nueva tapa el tutorial.
3. **Elegido por Pili:** como la 1, con «No volver a mostrar»; después el botón abre Drive
   directo, **y junto al botón queda siempre un botoncito «?»** que abre el tutorial.

Servidor: una sola forma sensata (columna en `users`). Una tabla aparte no se justifica
para un dato; en la fase 2 la carpeta y el token irán juntos y se reorganiza.

## Diseño

### Backend
- Migración Alembic: `users.drive_folder_url` (texto, nulo) y `users.drive_tutorial_dismissed`
  (booleano, default `false`).
- `GET /api/auth/me` devuelve además `drive_folder_url` y `drive_tutorial_dismissed`.
- `PATCH /api/auth/me/preferences` (requiere sesión) acepta cualquiera de los dos campos:
  - `drive_folder_url`: vacío/`null` lo borra; si trae valor, debe ser un link de carpeta de
    Drive (`https://drive.google.com/drive/folders/<id>`, con o sin `/u/N/` y query string).
    Si no, 422 con mensaje en español.
  - `drive_tutorial_dismissed`: booleano.
- Tests con pytest (sqlite, como los actuales).

### Frontend
- `authApi`: `me()` y `updatePreferences()`.
- **Perfil:** carga la carpeta desde `/me`, guarda con `PATCH` (con mensaje de éxito/error en vez
  de `alert`); se oculta la sección de entregas automáticas. El resto de Perfil no cambia.
- **Componente `DriveFolderAccess`**, usado en las tres descargas, se muestra **después** de
  tocar descargar (para usuarios registrados; nada para invitados):
  - Sin carpeta guardada → «Configura tu carpeta de Drive» que lleva a Perfil.
  - Con carpeta y tutorial no descartado → «Ir a mi carpeta de Drive» abre el tutorial:
    GIF, «Abrir mi carpeta ↗» (pestaña nueva) y casilla «No volver a mostrar» (al marcarla
    guarda `drive_tutorial_dismissed = true`).
  - Con tutorial descartado → «Ir a mi carpeta de Drive ↗» abre Drive directo.
  - Siempre, junto al botón, un «?» que abre el tutorial.
  - Tutorial: popover en pantallas anchas; panel desde abajo (`Sheet`/`Drawer`) en celular.
- El GIF vive en `public/` (estático). Se genera a partir de la grabación de Pili,
  optimizado para pesar poco (≈ < 2 MB, ancho ≈ 600 px).
- Tests con vitest + Testing Library.

## Decisiones tomadas por Claude (revisables)
- `drive_tutorial_dismissed` también en la base de datos (cerrar sesión borra localStorage,
  así que ahí se perdería).
- Nombre y forma del endpoint (`PATCH /api/auth/me/preferences`).
- Validación del link solo por formato (no se comprueba que la carpeta exista ni que sea pública).
- Mensajes de guardado inline en lugar del `alert()` actual.

## Pendiente de Pili
- El video del tutorial (se convertirá a GIF).
