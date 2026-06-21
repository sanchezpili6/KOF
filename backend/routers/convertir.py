from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, HTTPException, UploadFile, File
from fastapi.responses import FileResponse

from utils import pdf_to_epub

router = APIRouter(prefix="/convertir", tags=["convertir"])


@router.post("")
async def convertir_pdf(background_tasks: BackgroundTasks, file: UploadFile = File(...)):
    """Recibe un PDF y lo convierte a epub con ebook-convert (Calibre)."""
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Solo se aceptan archivos PDF.")

    stem = Path(file.filename).stem
    pdf_bytes = await file.read()

    epub_path, tmp = await pdf_to_epub(pdf_bytes, stem, stem)

    # Limpia el directorio temporal después de que se envíe la respuesta
    background_tasks.add_task(tmp.cleanup)

    return FileResponse(
        path=str(epub_path),
        media_type="application/epub+zip",
        filename=f"{stem}.epub",
    )
