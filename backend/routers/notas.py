from fastapi import APIRouter, HTTPException
import httpx

router = APIRouter(prefix="/notas", tags=["notas"])

SIDOF_BASE = "https://sidof.segob.gob.mx/dof/sidof"


async def _get(url: str):
    async with httpx.AsyncClient(timeout=15) as client:
        resp = await client.get(url)
        if resp.status_code != 200:
            raise HTTPException(status_code=resp.status_code, detail="SIDOF error")
        return resp.json()


@router.get("/fecha/{fecha}")
async def notas_por_fecha(fecha: str):
    """Get all notes published on a given date (DD-MM-YYYY)."""
    return await _get(f"{SIDOF_BASE}/notas/{fecha}")


@router.get("/nota/{cod_nota}")
async def nota_por_codigo(cod_nota: int):
    """Get a single note by its code."""
    return await _get(f"{SIDOF_BASE}/notas/nota/{cod_nota}")


@router.get("/diario/{cod_diario}")
async def notas_por_diario(cod_diario: int):
    """Get all notes belonging to a specific diary."""
    return await _get(f"{SIDOF_BASE}/notas/obtenerNotasPorDiario/{cod_diario}")
