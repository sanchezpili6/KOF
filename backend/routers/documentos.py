from fastapi import APIRouter, BackgroundTasks, HTTPException
from fastapi.responses import StreamingResponse, FileResponse
import httpx

from utils import pdf_to_epub

router = APIRouter(prefix="/documentos", tags=["documentos"])

SIDOF_BASE = "https://sidof.segob.gob.mx/dof/sidof"


async def _fetch_pdf_bytes(cod_diario: int) -> bytes:
    url = f"{SIDOF_BASE}/documentos/pdf/{cod_diario}"
    async with httpx.AsyncClient(timeout=120, follow_redirects=True) as client:
        resp = await client.get(url)
        if resp.status_code != 200:
            raise HTTPException(status_code=resp.status_code, detail="PDF no encontrado en el DOF")
        return resp.content


@router.get("/pdf/{cod_diario}")
async def descargar_pdf(cod_diario: int):
    """Stream the PDF of a diary by its code."""
    pdf_bytes = await _fetch_pdf_bytes(cod_diario)
    return StreamingResponse(
        iter([pdf_bytes]),
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=DOF_{cod_diario}.pdf"},
    )


@router.get("/epub/{cod_diario}")
async def descargar_epub(cod_diario: int, background_tasks: BackgroundTasks):
    """Download a diary PDF from SIDOF and convert it to epub."""
    pdf_bytes = await _fetch_pdf_bytes(cod_diario)
    stem = f"DOF_{cod_diario}"
    epub_path, tmp = await pdf_to_epub(pdf_bytes, stem, f"DOF {cod_diario}")
    background_tasks.add_task(tmp.cleanup)
    return FileResponse(
        path=str(epub_path),
        media_type="application/epub+zip",
        filename=f"{stem}.epub",
    )


@router.get("/doc/{cod_nota}")
async def descargar_doc(cod_nota: int):
    """Stream the Word document of a note by its code."""
    url = f"{SIDOF_BASE}/documentos/doc/{cod_nota}"
    async with httpx.AsyncClient(timeout=60, follow_redirects=True) as client:
        resp = await client.get(url)
        if resp.status_code != 200:
            raise HTTPException(status_code=resp.status_code, detail="Document not found")
        content_type = resp.headers.get("content-type", "application/octet-stream")
        return StreamingResponse(
            iter([resp.content]),
            media_type=content_type,
            headers={"Content-Disposition": f"attachment; filename=nota_{cod_nota}.doc"},
        )
