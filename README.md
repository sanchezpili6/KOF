# KOF — Kobo Oficial de la Federación

App web para consultar el Diario Oficial de la Federación (DOF) y convertir PDFs a ePub para tu Kobo.

---

## Requisitos

- Docker Desktop
- `make`

---

## Inicio rápido

```bash
make build   # construye las imágenes (solo la primera vez o al cambiar código)
make dev     # levanta frontend + backend
```

| Servicio  | URL                    |
|-----------|------------------------|
| App       | http://localhost:5173  |
| API       | http://localhost:8000  |

Otros comandos útiles:

```bash
make down      # detiene los contenedores
make logs      # muestra logs en tiempo real
make frontend  # solo el frontend
make backend   # solo el backend
```

---

## Estructura

```
KOF/
├── src/                    # Frontend React (Vite + Tailwind + shadcn)
│   └── app/
│       └── components/
│           ├── Home.tsx        # Pantalla principal + conversor PDF→ePub
│           ├── DOF.tsx         # Consulta de diarios, notas, indicadores y documentos
│           ├── Profile.tsx     # Perfil + configuración del cronjob
│           └── Login.tsx       # Login / registro
├── backend/                # Backend Python (FastAPI)
│   ├── main.py             # App + CORS + scheduler de cronjobs
│   ├── cron.py             # Descarga automática diaria del DOF
│   ├── routers/
│   │   ├── diarios.py      # Proxy → SIDOF /diarios
│   │   ├── notas.py        # Proxy → SIDOF /notas
│   │   ├── indicadores.py  # Proxy → SIDOF /indicadores
│   │   ├── documentos.py   # Proxy → SIDOF /documentos (stream PDF/DOC)
│   │   └── convertir.py    # Conversión PDF → ePub
│   └── downloads/          # PDFs descargados automáticamente por el cronjob
├── bin/                    # Binarios opcionales (k2pdfopt va aquí)
├── Dockerfile.frontend
├── Dockerfile.backend
├── docker-compose.yml
└── Makefile
```

---

## Pantalla DOF

Los 4 botones de la pantalla DOF se alimentan de la API pública del SIDOF
(Sistema de Información del Diario Oficial de la Federación):

| Botón | Qué hace |
|---|---|
| **Consultar Diario** | Muestra las secciones publicadas en una fecha y permite descargar el PDF de cada edición |
| **Documentos** | Descarga el PDF completo de una edición (Matutina / Vespertina / Extraordinaria) |
| **Indicadores** | Muestra los indicadores económicos (dólar, UDIS, etc.) de una fecha |
| **Notas** | Lista todas las notas publicadas en una fecha; al hacer clic en una muestra su contenido HTML y permite descargar el DOC |

---

## Conversor PDF → ePub

El área de drag-and-drop en la pantalla principal convierte cualquier PDF a ePub usando **ebook-convert** de Calibre (incluido en el contenedor). El ePub se descarga automáticamente al terminar.

---

## Cronjob — descarga automática del DOF

El backend descarga el PDF del DOF automáticamente cada día:

| Hora   | Edición     |
|--------|-------------|
| 9:00   | Matutina    |
| 17:00  | Vespertina  |

Los PDFs se guardan en el volumen `kof_downloads` (mapeado a `backend/downloads/`).

Puedes activar o pausar el cronjob desde la pantalla de **Perfil** dentro de la app.

---

## Desarrollo sin Docker

Si prefieres correr los servicios directamente:

```bash
# Frontend
pnpm install
pnpm dev

# Backend (en otra terminal)
cd backend
uv venv
uv pip install -r requirements.txt
uv run uvicorn main:app --reload --port 8000
```

Para k2pdfopt en local, descarga el binario para **macOS** desde https://willus.com/k2pdfopt/ y agrégalo al PATH.
