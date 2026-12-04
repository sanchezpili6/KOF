import logging
from contextlib import asynccontextmanager

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from routers import auth, convertir, diarios, documentos, indicadores, notas
from cron import schedule_jobs

logging.basicConfig(level=logging.INFO)

scheduler = AsyncIOScheduler()


@asynccontextmanager
async def lifespan(app: FastAPI):
    schedule_jobs(scheduler)
    scheduler.start()
    yield
    scheduler.shutdown()


app = FastAPI(title="KOF API", lifespan=lifespan)

_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://localhost:3000",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(diarios.router, prefix="/api")
app.include_router(notas.router, prefix="/api")
app.include_router(indicadores.router, prefix="/api")
app.include_router(documentos.router, prefix="/api")
app.include_router(convertir.router, prefix="/api")
app.include_router(auth.router, prefix="/api")


@app.get("/health")
def health():
    return {"status": "ok"}
