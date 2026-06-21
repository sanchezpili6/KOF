"""
Daily DOF downloader cronjob.

Runs twice a day:
  - 9:00 AM  → downloads the Matutina edition
  - 5:00 PM  → downloads the Vespertina edition (if published)

PDFs are saved to the ./downloads directory.
"""

import asyncio
import logging
from datetime import date
from pathlib import Path

import httpx

SIDOF_BASE = "https://sidof.segob.gob.mx/dof/sidof"
DOWNLOADS_DIR = Path(__file__).parent / "downloads"
DOWNLOADS_DIR.mkdir(exist_ok=True)

logger = logging.getLogger(__name__)


async def _fetch_diario_code(fecha: str, edicion: str) -> int | None:
    """Return codDiario for a given date + edition, or None if not published."""
    url = f"{SIDOF_BASE}/diarios/obtieneDiario/{fecha}/{edicion}"
    async with httpx.AsyncClient(timeout=15) as client:
        try:
            resp = await client.get(url)
            data = resp.json()
            if data.get("messageCode") == 200 and data.get("diario"):
                return data["diario"]["codDiario"]
        except Exception as e:
            logger.warning("Could not fetch %s %s: %s", edicion, fecha, e)
    return None


async def _download_pdf(cod_diario: int, label: str) -> Path | None:
    """Download a DOF PDF and save it. Returns the saved path or None on failure."""
    url = f"{SIDOF_BASE}/documentos/pdf/{cod_diario}"
    dest = DOWNLOADS_DIR / f"DOF_{label}_{cod_diario}.pdf"
    if dest.exists():
        logger.info("PDF already downloaded: %s", dest)
        return dest

    async with httpx.AsyncClient(timeout=120, follow_redirects=True) as client:
        try:
            resp = await client.get(url)
            if resp.status_code == 200 and resp.content:
                dest.write_bytes(resp.content)
                logger.info("Saved %s (%d bytes)", dest, len(resp.content))
                return dest
            else:
                logger.warning("No PDF for codDiario=%s status=%s", cod_diario, resp.status_code)
        except Exception as e:
            logger.error("Download failed for %s: %s", cod_diario, e)
    return None


async def download_edition(edicion: str):
    """Download today's DOF for the given edition (MAT or VES)."""
    today = date.today().strftime("%d-%m-%Y")
    logger.info("Checking %s edition for %s", edicion, today)

    cod = await _fetch_diario_code(today, edicion)
    if cod is None:
        logger.info("No %s edition published for %s", edicion, today)
        return

    label = f"{today}_{edicion}"
    path = await _download_pdf(cod, label)
    if path:
        logger.info("DOF %s ready at %s", edicion, path)


def schedule_jobs(scheduler):
    """Register the two daily download jobs with an APScheduler instance."""
    scheduler.add_job(
        lambda: asyncio.create_task(download_edition("MAT")),
        "cron",
        hour=9,
        minute=0,
        id="dof_matutina",
        replace_existing=True,
    )
    scheduler.add_job(
        lambda: asyncio.create_task(download_edition("VES")),
        "cron",
        hour=17,
        minute=0,
        id="dof_vespertina",
        replace_existing=True,
    )
    logger.info("DOF download jobs scheduled (MAT@09:00, VES@17:00)")
