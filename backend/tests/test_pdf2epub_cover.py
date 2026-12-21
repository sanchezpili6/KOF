from pathlib import Path

import pymupdf
import pytest
from ebooklib import epub

import utils
from pdf2epub import convert
from portada import make_cover


@pytest.fixture
def pdf(tmp_path):
    path = tmp_path / "in.pdf"
    doc = pymupdf.open()
    doc.new_page().insert_text((72, 72), "Hola mundo, texto del cuerpo.")
    doc.save(path)
    return path


def _cover_bytes(book):
    item = book.get_item_with_href("cover.jpg")
    return item.content if item else None


def test_convert_uses_given_cover(pdf, tmp_path):
    out = tmp_path / "out.epub"
    cover = make_cover("Mi libro", "Ana", "#1d3557")
    convert(str(pdf), str(out), "Mi libro", "Ana", cover=cover)
    book = epub.read_epub(str(out))
    assert _cover_bytes(book) == cover
    assert book.get_metadata("DC", "creator")[0][0] == "Ana"


def test_convert_without_cover_keeps_first_page(pdf, tmp_path):
    out = tmp_path / "out.epub"
    convert(str(pdf), str(out), "T")
    assert _cover_bytes(epub.read_epub(str(out))) is not None


def _opt(argv, name):
    """Valor de --name=valor en un argv."""
    return next(a.split("=", 1)[1] for a in argv if a.startswith(f"--{name}="))


@pytest.fixture
def argvs(monkeypatch):
    calls: list[list[str]] = []

    async def fake_run(cmd, cwd=None):
        calls.append(list(cmd))
        if "--cover" in cmd:  # el archivo debe existir mientras corre el convertidor
            calls[-1].append(Path(cmd[cmd.index("--cover") + 1]).read_bytes().decode())
        Path(cmd[next(i for i, a in enumerate(cmd) if a.startswith("--title=")) - 1]).write_bytes(b"epub")
        return 0, ""

    monkeypatch.setattr(utils, "_run", fake_run)
    monkeypatch.setattr(utils, "EPUB_CONVERTER", "pymupdf")
    return calls


async def test_pdf_to_epub_passes_cover_and_author(argvs):
    _, tmp = await utils.pdf_to_epub(b"%PDF", "libro", "Libro", author="Ana", cover=b"JPEG")
    tmp.cleanup()
    argv = argvs[0]
    assert _opt(argv, "author") == "Ana"
    assert "--cover" in argv and argv[-1] == "JPEG"


async def test_pdf_to_epub_default_author_unchanged(argvs):
    _, tmp = await utils.pdf_to_epub(b"%PDF", "libro", "Libro")
    tmp.cleanup()
    argv = argvs[0]
    assert _opt(argv, "author") == utils.AUTHOR and "--cover" not in argv


async def test_pdf_to_epub_title_and_author_starting_with_dash(argvs, monkeypatch):
    import pdf2epub

    _, tmp = await utils.pdf_to_epub(b"%PDF", "libro", "-Apuntes", author="--x")
    tmp.cleanup()
    seen = {}
    monkeypatch.setattr(pdf2epub, "convert", lambda *a, **k: seen.update(title=a[2], author=a[3]) or {})
    pdf2epub.main(argvs[0][3:])  # el parser real, sin "python -m pdf2epub"
    assert seen == {"title": "-Apuntes", "author": "--x"}
