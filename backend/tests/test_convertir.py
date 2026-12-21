import tempfile
from pathlib import Path

import pymupdf
import pytest

import routers.convertir as convertir
from routers.convertir import clean_title


def _pdf(author: str = "") -> bytes:
    doc = pymupdf.open()
    doc.new_page().insert_text((72, 72), "Hola")
    if author:
        doc.set_metadata({"author": author})
    return doc.tobytes()


@pytest.fixture
def captured(monkeypatch):
    seen: dict = {}

    async def fake_pdf_to_epub(pdf_bytes, stem, title, **kwargs):
        seen.update(stem=stem, title=title, **kwargs)
        seen.setdefault("cover", None)
        tmp = tempfile.TemporaryDirectory()
        path = Path(tmp.name) / f"{stem}.epub"
        path.write_bytes(b"epub")
        return path, tmp

    monkeypatch.setattr(convertir, "pdf_to_epub", fake_pdf_to_epub)
    return seen


def _files(name="a_b.pdf", data=None):
    return {"file": (name, data if data is not None else _pdf(), "application/pdf")}


async def test_without_flag_behaves_as_before(client, captured):
    r = await client.post("/api/convertir", files=_files())
    assert r.status_code == 200
    assert captured["title"] == "a_b" and captured["cover"] is None and "author" not in captured


async def test_with_flag_builds_cover_and_metadata(client, captured):
    r = await client.post(
        "/api/convertir",
        files=_files(),
        data={"nueva_portada": "true", "titulo": "Derecho civil", "autor": "Ana", "color": "#1d3557"},
    )
    assert r.status_code == 200
    assert captured["title"] == "Derecho civil" and captured["author"] == "Ana"
    assert captured["cover"][:2] == b"\xff\xd8"


async def test_invalid_color_is_400(client, captured):
    r = await client.post("/api/convertir", files=_files(), data={"nueva_portada": "true", "color": "red"})
    assert r.status_code == 400 and r.json()["detail"] == "Color inválido."


async def test_blank_title_falls_back_to_clean_filename(client, captured):
    r = await client.post(
        "/api/convertir",
        files=_files("apuntes_derecho-civil (2).pdf"),
        data={"nueva_portada": "true", "titulo": "   "},
    )
    assert r.status_code == 200 and captured["title"] == "apuntes derecho civil"


async def test_blank_author_uses_pdf_metadata(client, captured):
    r = await client.post(
        "/api/convertir", files=_files(data=_pdf(author="Luis")), data={"nueva_portada": "true", "autor": ""}
    )
    assert r.status_code == 200 and captured["author"] == "Luis"


@pytest.mark.parametrize(
    "stem,clean", [("apuntes_final (2)", "apuntes final"), ("Mi-Libro", "Mi Libro"), ("  x  ", "x")]
)
def test_clean_title(stem, clean):
    assert clean_title(stem) == clean
