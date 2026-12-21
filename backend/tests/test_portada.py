import pymupdf
import pytest

from portada import _cover_page, make_cover, text_color_for


def test_cover_is_jpeg_1200x1600():
    data = make_cover("Apuntes", "Ana", "#31572c")
    assert data[:2] == b"\xff\xd8"
    pix = pymupdf.Pixmap(data)
    assert (pix.width, pix.height) == (1200, 1600)


def test_background_is_the_chosen_color():
    pix = pymupdf.Pixmap(make_cover("X", "", "#1d3557"))
    r, g, b = pix.pixel(10, 10)[:3]
    assert abs(r - 0x1D) < 8 and abs(g - 0x35) < 8 and abs(b - 0x57) < 8


@pytest.mark.parametrize(
    "bg,fg", [("#2b2d42", "#ffffff"), ("#e9c46a", "#1a1a1a"), ("#ffffff", "#1a1a1a")]
)
def test_text_color_follows_luminance(bg, fg):
    assert text_color_for(bg) == fg


def test_accents_are_drawn():
    doc = _cover_page("¿Señor Ñandú? ¡Sí!", "José Pérez", "#31572c")
    text = doc[0].get_text()
    assert "ÑANDÚ" in text.upper() and "José Pérez" in text


def test_very_long_title_fits():
    title = "Tratado " * 20
    doc = _cover_page(title.strip(), "Ana", "#31572c")
    assert doc[0].get_text().upper().count("TRATADO") == 20


def test_unbroken_long_word_is_still_drawn():
    doc = _cover_page("A" * 60, "Ana", "#31572c")
    assert "A" * 60 in doc[0].get_text().replace("\n", "")


def test_unbroken_long_author_is_still_drawn():
    doc = _cover_page("T", "B" * 120, "#31572c")
    assert "B" * 120 in doc[0].get_text().replace("\n", "")
