import re
from pathlib import Path

import pymupdf
from fastapi import APIRouter, BackgroundTasks, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse

from portada import COLOR_RE, make_cover
from utils import pdf_to_epub

router = APIRouter(prefix="/convertir", tags=["convertir"])


def clean_title(stem: str) -> str:
    """'apuntes_final (2)' → 'apuntes final'."""
    stem = re.sub(r"\s*\(\d+\)\s*$", "", stem)
    return re.sub(r"\s+", " ", re.sub(r"[_-]+", " ", stem)).strip()


def _pdf_author(pdf_bytes: bytes) -> str:
    try:
        with pymupdf.open(stream=pdf_bytes, filetype="pdf") as doc:
            return (doc.metadata or {}).get("author", "").strip()
    except Exception:
        return ""


@router.post("")
async def convertir_pdf(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    nueva_portada: bool = Form(False),
    titulo: str = Form(""),
    autor: str = Form(""),
    color: str = Form("#31572c"),
):
    """Recibe un PDF y lo convierte a epub. Con ``nueva_portada`` arma una portada con título, autor y color."""
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Solo se aceptan archivos PDF.")
    if nueva_portada and not COLOR_RE.match(color):
        raise HTTPException(status_code=400, detail="Color inválido.")

    stem = Path(file.filename).stem
    pdf_bytes = await file.read()

    if nueva_portada:
        title = titulo.strip() or clean_title(stem) or stem
        author = autor.strip() or _pdf_author(pdf_bytes)
        cover = make_cover(title, author, color)
        epub_path, tmp = await pdf_to_epub(pdf_bytes, stem, title, author=author, cover=cover)
    else:
        epub_path, tmp = await pdf_to_epub(pdf_bytes, stem, stem)

    # Limpia el directorio temporal después de que se envíe la respuesta
    background_tasks.add_task(tmp.cleanup)

    return FileResponse(
        path=str(epub_path),
        media_type="application/epub+zip",
        filename=f"{stem}.epub",
    )
