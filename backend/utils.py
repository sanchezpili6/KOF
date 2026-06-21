"""Shared conversion utilities."""

import asyncio
import tempfile
from pathlib import Path

from fastapi import HTTPException


async def pdf_to_epub(pdf_bytes: bytes, stem: str, title: str) -> tuple[Path, tempfile.TemporaryDirectory]:
    """
    Convert PDF bytes to epub using ebook-convert (Calibre).
    Returns (epub_path, tmp_dir) — caller must call tmp_dir.cleanup() after the response is sent.
    Raises HTTPException on failure.
    """
    tmp = tempfile.TemporaryDirectory()
    tmp_path = Path(tmp.name)
    pdf_path = tmp_path / f"{stem}.pdf"
    epub_path = tmp_path / f"{stem}.epub"

    pdf_path.write_bytes(pdf_bytes)

    proc = await asyncio.create_subprocess_exec(
        "ebook-convert",
        str(pdf_path),
        str(epub_path),
        "--title", title,
        "--authors", "Diario Oficial de la Federación",
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )

    try:
        _, stderr = await asyncio.wait_for(proc.communicate(), timeout=600)
    except asyncio.TimeoutError:
        proc.kill()
        tmp.cleanup()
        raise HTTPException(status_code=504, detail="La conversión tardó demasiado (>10 min). Intenta con un PDF más pequeño.")

    if proc.returncode != 0 or not epub_path.exists():
        tmp.cleanup()
        raise HTTPException(status_code=500, detail=f"ebook-convert falló: {stderr.decode()[:300]}")

    return epub_path, tmp
