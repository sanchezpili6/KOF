"""Portada nueva para el EPUB: título y autor sobre un fondo de color, dibujada con PyMuPDF."""

from __future__ import annotations

import html
import re

import pymupdf

COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")

PAGE_W, PAGE_H = 600, 800       # puntos; se renderiza a 2× → 1200×1600 px
TITLE_BOX = (60, 120, 540, 440)
RULE_Y = 480
RULE_W = 120
AUTHOR_BOX = (60, 500, 540, 620)
LIGHT_TEXT, DARK_TEXT = "#ffffff", "#1a1a1a"


def _rgb(color: str) -> tuple[float, float, float]:
    return tuple(int(color[i:i + 2], 16) / 255 for i in (1, 3, 5))  # type: ignore[return-value]


def text_color_for(color: str) -> str:
    """Blanco sobre fondos oscuros, casi negro sobre claros (luminancia relativa WCAG, umbral 0.5)."""
    def lin(c: float) -> float:
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    r, g, b = (lin(c) for c in _rgb(color))
    return DARK_TEXT if 0.2126 * r + 0.7152 * g + 0.0722 * b >= 0.5 else LIGHT_TEXT


def _fit(page: pymupdf.Page, box: tuple, html_text: str, css: str, scale_low: float) -> None:
    """Escribe el texto achicándolo hasta ``scale_low``; si ni así cabe (p. ej. una palabra
    larguísima), lo achica lo que haga falta en vez de dejar la caja vacía."""
    spare, _ = page.insert_htmlbox(pymupdf.Rect(*box), html_text, css=css, scale_low=scale_low)
    if spare < 0:
        page.insert_htmlbox(pymupdf.Rect(*box), html_text, css=css, scale_low=0)


def _cover_page(title: str, author: str, color: str) -> pymupdf.Document:
    fg = text_color_for(color)
    doc = pymupdf.open()
    page = doc.new_page(width=PAGE_W, height=PAGE_H)
    page.draw_rect(page.rect, color=None, fill=_rgb(color))

    css = f"* {{font-family: serif; color: {fg}; text-align: center;}}"
    title_html = f'<p style="font-size:48px; font-weight:bold; line-height:1.15">{html.escape(title.upper())}</p>'
    _fit(page, TITLE_BOX, title_html, css, 0.3)
    x0 = (PAGE_W - RULE_W) / 2
    page.draw_line((x0, RULE_Y), (x0 + RULE_W, RULE_Y), color=_rgb(fg), width=1.5)
    if author:
        _fit(page, AUTHOR_BOX, f'<p style="font-size:22px">{html.escape(author)}</p>', css, 0.5)
    return doc


def make_cover(title: str, author: str, color: str) -> bytes:
    """JPEG de 1200×1600 px listo para ``book.set_cover``."""
    doc = _cover_page(title, author, color)
    try:
        return doc[0].get_pixmap(matrix=pymupdf.Matrix(2, 2)).tobytes("jpeg", jpg_quality=88)
    finally:
        doc.close()
