"""Shared conversion utilities."""

import asyncio
import logging
import os
import shutil
import sys
import tempfile
from pathlib import Path

from fastapi import HTTPException

log = logging.getLogger(__name__)

# "pymupdf" (por defecto): convertidor propio con PyMuPDF; si falla y Calibre está
#   instalado, se intenta con Calibre.
# "calibre": solo ebook-convert, como antes.
EPUB_CONVERTER = os.getenv("EPUB_CONVERTER", "pymupdf").lower()
CONVERT_TIMEOUT = int(os.getenv("EPUB_TIMEOUT", "600"))
AUTHOR = "Diario Oficial de la Federación"
BACKEND_DIR = Path(__file__).resolve().parent


async def _run(cmd: list[str], cwd: Path | None = None) -> tuple[int, str]:
    proc = await asyncio.create_subprocess_exec(
        *cmd, cwd=cwd, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE,
    )
    try:
        _, stderr = await asyncio.wait_for(proc.communicate(), timeout=CONVERT_TIMEOUT)
    except asyncio.TimeoutError:
        proc.kill()
        await proc.wait()
        raise
    return proc.returncode, stderr.decode(errors="replace")


async def _convert_pymupdf(pdf_path: Path, epub_path: Path, title: str, author: str,
                          cover_path: Path | None) -> str | None:
    """Corre pdf2epub en un proceso aparte (no bloquea el event loop y libera la RAM al terminar)."""
    code, err = await _run(
        [sys.executable, "-m", "pdf2epub", str(pdf_path), str(epub_path), f"--title={title}", f"--author={author}"]
        + (["--cover", str(cover_path)] if cover_path else []),
        cwd=BACKEND_DIR,
    )
    if code == 0 and epub_path.exists():
        return None
    return err.strip().splitlines()[-1] if err.strip() else f"código {code}"


async def _convert_calibre(pdf_path: Path, epub_path: Path, title: str, author: str,
                          cover_path: Path | None) -> str | None:
    code, err = await _run(
        ["ebook-convert", str(pdf_path), str(epub_path), f"--title={title}", f"--authors={author}"]
        + (["--cover", str(cover_path)] if cover_path else [])
    )
    if code == 0 and epub_path.exists():
        return None
    lines = [l for l in err.strip().splitlines() if l.strip()]
    return lines[-1][:300] if lines else f"código {code}"


async def pdf_to_epub(
    pdf_bytes: bytes, stem: str, title: str, author: str = AUTHOR, cover: bytes | None = None,
) -> tuple[Path, tempfile.TemporaryDirectory]:
    """
    Convert PDF bytes to epub (PyMuPDF por defecto, Calibre como plan B o si EPUB_CONVERTER=calibre).
    Returns (epub_path, tmp_dir) — caller must call tmp_dir.cleanup() after the response is sent.
    ``cover``: JPEG opcional para la portada (si no, cada convertidor usa la suya).
    Raises HTTPException on failure.
    """
    tmp = tempfile.TemporaryDirectory()
    tmp_path = Path(tmp.name)
    pdf_path = tmp_path / f"{stem}.pdf"
    epub_path = tmp_path / f"{stem}.epub"
    pdf_path.write_bytes(pdf_bytes)
    cover_path = None
    if cover is not None:
        cover_path = tmp_path / "cover.jpg"
        cover_path.write_bytes(cover)

    converters = []
    if EPUB_CONVERTER != "calibre":
        converters.append(("pymupdf", _convert_pymupdf))
    if EPUB_CONVERTER == "calibre" or shutil.which("ebook-convert"):
        converters.append(("calibre", _convert_calibre))

    errors = []
    for name, fn in converters:
        try:
            err = await fn(pdf_path, epub_path, title, author, cover_path)
        except asyncio.TimeoutError:
            tmp.cleanup()
            raise HTTPException(status_code=504, detail="La conversión tardó demasiado (>10 min). Intenta con un PDF más pequeño.")
        if err is None:
            return epub_path, tmp
        log.warning("Conversión con %s falló para %s: %s", name, stem, err)
        errors.append(f"{name}: {err}")
        epub_path.unlink(missing_ok=True)

    tmp.cleanup()
    raise HTTPException(status_code=500, detail=f"La conversión falló. {' | '.join(errors)[:300]}")
