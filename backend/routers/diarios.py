from fastapi import APIRouter, HTTPException
import httpx

router = APIRouter(prefix="/diarios", tags=["diarios"])

SIDOF_BASE = "https://sidof.segob.gob.mx/dof/sidof"


async def _get(url: str):
    async with httpx.AsyncClient(timeout=15) as client:
        resp = await client.get(url)
        if resp.status_code != 200:
            raise HTTPException(status_code=resp.status_code, detail="SIDOF error")
        return resp.json()


@router.get("/porFecha/{fecha}")
async def diario_por_fecha(fecha: str):
    """Get all diaries published on a given date (DD-MM-YYYY)."""
    return await _get(f"{SIDOF_BASE}/diarios/porFecha/{fecha}")


@router.get("/{anio}")
async def diarios_por_anio(anio: int):
    """Get all diaries published in a given year."""
    return await _get(f"{SIDOF_BASE}/diarios/{anio}")


@router.get("/obtieneDiario/{fecha}/{edicion}")
async def diario_por_fecha_edicion(fecha: str, edicion: str):
    """Get a specific diary by date and edition (MAT, VES, EXT)."""
    return await _get(f"{SIDOF_BASE}/diarios/obtieneDiario/{fecha}/{edicion}")
