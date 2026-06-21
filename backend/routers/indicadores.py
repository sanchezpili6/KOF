from fastapi import APIRouter, HTTPException
import httpx

router = APIRouter(prefix="/indicadores", tags=["indicadores"])

SIDOF_BASE = "https://sidof.segob.gob.mx/dof/sidof"


async def _get(url: str):
    async with httpx.AsyncClient(timeout=15) as client:
        resp = await client.get(url)
        if resp.status_code != 200:
            raise HTTPException(status_code=resp.status_code, detail="SIDOF error")
        return resp.json()


@router.get("/hoy")
async def indicadores_hoy():
    """Get today's indicators."""
    return await _get(f"{SIDOF_BASE}/indicadores/")


@router.get("/fecha/{fecha}")
async def indicadores_por_fecha(fecha: str):
    """Get indicators for a specific date (DD-MM-YYYY)."""
    return await _get(f"{SIDOF_BASE}/indicadores/{fecha}")


@router.get("/{cod_indicador}/{fecha_inicio}/{fecha_fin}")
async def indicadores_por_rango(cod_indicador: int, fecha_inicio: str, fecha_fin: str):
    """Get a specific indicator across a date range."""
    return await _get(f"{SIDOF_BASE}/indicadores/{cod_indicador}/{fecha_inicio}/{fecha_fin}")
