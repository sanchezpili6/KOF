"""PDF → EPUB sin Calibre, con PyMuPDF (extracción) + ebooklib (empaquetado).

Uso como módulo:   convert(pdf_path, epub_path, title, author)
Uso como comando:  python -m pdf2epub entrada.pdf salida.epub --title "..." --author "..."

Qué hace, en orden:
  1. Lee cada página una sola vez: líneas con sus estilos, tablas con rayado
     (rejilla armada con las líneas dibujadas; mucho más rápido que
     ``page.find_tables``) e imágenes.
  2. Calcula datos globales: tamaño de letra del cuerpo, encabezados/pies que se
     repiten en muchas páginas (se quitan) e imágenes repetidas (logos).
  3. Ordena cada página por columnas: los bloques angostos a la izquierda y a la
     derecha que se traslapan en altura se leen columna por columna.
  4. Une líneas en párrafos (sangría, renglón corto, salto vertical) y detecta
     títulos por tamaño o negrita.
  5. Parte en capítulos con los marcadores del PDF (si existen); si no, por
     títulos grandes o cada N páginas. Capítulos muy largos se parten en partes.

PyMuPDF es AGPL-3.0 (o licencia comercial de Artifex).
"""

from __future__ import annotations

import argparse
import bisect
import hashlib
import html
import re
import statistics
import sys
import unicodedata
from collections import Counter
from dataclasses import dataclass, field

import pymupdf
from ebooklib import epub

# ---------------------------------------------------------------- parámetros

MARGIN_FRAC = 0.09          # franja superior/inferior donde viven encabezados y pies
REPEAT_FRAC = 0.25          # un texto de margen que sale en >=25% de las páginas se quita
MIN_IMG_PT = 5              # imágenes más chicas (en puntos) son adornos y se ignoran
INLINE_IMG_PT = 30          # imágenes más bajas que esto van dentro del renglón (fórmulas, símbolos)
IMG_MARK = "\u0001"          # marca de imagen en línea dentro del texto: \u0001<xref>\u0001
MAX_IMG_PX = 1400           # se reducen imágenes más anchas que esto
LOGO_MAX_PAGES = 3          # una imagen repetida en más páginas es logo/adorno
PAGES_PER_CHAPTER = 15      # sin marcadores: un capítulo cada N páginas
MAX_PAGES_PER_FILE = 30     # capítulos más largos se parten en varios XHTML
TERMINAL = tuple('.:;!?)]"»”')

CSS = """
body { font-family: serif; line-height: 1.4; margin: 0 2%; }
p { margin: 0 0 .6em 0; text-align: justify; }
h1, h2, h3, h4 { font-family: sans-serif; line-height: 1.2; text-align: left; }
h2 { font-size: 1.3em; margin: 1.2em 0 .5em; }
h3 { font-size: 1.1em; margin: 1em 0 .4em; }
h4 { font-size: 1em; margin: .8em 0 .3em; }
.c { text-align: center; }
table { border-collapse: collapse; margin: .8em 0; font-size: .85em; width: 100%; }
td, th { border: 1px solid #999; padding: .2em .35em; vertical-align: top; text-align: left; }
th { background: #eee; }
figure { margin: .8em 0; text-align: center; }
pre { font-family: monospace; font-size: .85em; white-space: pre-wrap; background: #f4f4f4; padding: .4em; margin: .6em 0; }
figure img { max-width: 100%; height: auto; }
img.inline { vertical-align: middle; max-width: 100%; }
"""


# ---------------------------------------------------------------- estructuras

@dataclass
class Line:
    x0: float
    y0: float
    x1: float
    y1: float
    runs: list            # [(texto, negrita, cursiva, superíndice)]
    size: float
    text: str
    block: int
    col_left: float = 0.0
    col_right: float = 0.0
    uid: int = 0          # identificador estable (para ubicar inicios de capítulo)
    mono: bool = False    # letra monoespaciada (código)
    merged: tuple = ()    # uids de líneas unidas a esta (viñeta + texto)

    @property
    def height(self) -> float:
        return self.y1 - self.y0

    @property
    def bold(self) -> bool:
        chars = [len(t.strip()) for t, *_ in self.runs]
        total = sum(chars)
        return total > 0 and sum(c for c, (_, b, *_r) in zip(chars, self.runs) if b) >= 0.9 * total


@dataclass
class Table:
    y0: float
    x0: float
    x1: float
    html: str


@dataclass
class Image:
    y0: float
    x0: float
    x1: float
    xref: int
    wpct: int = 100       # ancho relativo a la caja de texto de la página


@dataclass
class PageData:
    number: int
    width: float
    height: float
    lines: list = field(default_factory=list)
    tables: list = field(default_factory=list)
    images: list = field(default_factory=list)
    items: list = field(default_factory=list)   # ordenados para lectura


@dataclass
class Para:
    kind: str                  # p | h2 | h3 | h4 | table | img
    runs: list = field(default_factory=list)
    page: int = 0
    centered: bool = False
    html: str = ""             # tablas
    xref: int = 0              # imágenes
    src: set = field(default_factory=set)   # uids de las líneas que lo forman

    def text(self) -> str:
        return "".join(r[0] for r in self.runs)


# ---------------------------------------------------------------- utilidades

def _norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s.casefold())
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"\s+", " ", s).strip()


def _margin_key(s: str) -> str:
    """Texto de margen sin números (así "2 (Edición Vespertina)" y "(Edición Vespertina) 3" coinciden)."""
    return re.sub(r"\s+", " ", re.sub(r"\d+", " ", _norm(s))).strip(" -–|·.")


def _span_style(span) -> tuple[bool, bool, bool]:
    font = span["font"].lower()
    flags = span["flags"]
    bold = bool(flags & pymupdf.TEXT_FONT_BOLD) or any(k in font for k in ("bold", "black", "heavy", "semibold"))
    italic = bool(flags & pymupdf.TEXT_FONT_ITALIC) or "italic" in font or "oblique" in font
    sup = bool(flags & pymupdf.TEXT_FONT_SUPERSCRIPT)
    return bold, italic, sup


def _esc(s: str) -> str:
    return html.escape(s, quote=False)


def _runs_html(runs, images: dict | None = None, body: float = 10.0) -> str:
    out = []
    merged: list[list] = []
    for text, b, i, sup in runs:
        if merged and merged[-1][1:] == [b, i, sup]:
            merged[-1][0] += text
        else:
            merged.append([text, b, i, sup])
    for text, b, i, sup in merged:
        if IMG_MARK in text:
            out.append(_resolve_marks(_esc(text), images, body))
            continue
        t = _esc(text)
        if not t.strip():
            out.append(t)
            continue
        if sup:
            t = f"<sup>{t}</sup>"
        if i:
            t = f"<i>{t}</i>"
        if b:
            t = f"<b>{t}</b>"
        out.append(t)
    return re.sub(r"\s+", " ", "".join(out)).strip()


# ---------------------------------------------------------------- paso 1: leer páginas

# --- tablas con rayado: segmentos dibujados -> rejilla -> celdas (con fusiones)

SNAP = 1.5
def _segments(page):
    hs, vs = [], []  # (y, x0, x1) / (x, y0, y1)
    for d in page.get_cdrawings():
        for it in d["items"]:
            if it[0] == "l":
                (ax, ay), (bx, by) = it[1], it[2]
                if abs(ay - by) < 1 and abs(ax - bx) > 3:
                    hs.append(((ay + by) / 2, min(ax, bx), max(ax, bx)))
                elif abs(ax - bx) < 1 and abs(ay - by) > 3:
                    vs.append(((ax + bx) / 2, min(ay, by), max(ay, by)))
            elif it[0] == "re":
                x0, y0, x1, y1 = pymupdf.Rect(it[1]).normalize()
                w, h = x1 - x0, y1 - y0
                if h < 2.5 and w > 3:
                    hs.append(((y0 + y1) / 2, x0, x1))
                elif w < 2.5 and h > 3:
                    vs.append(((x0 + x1) / 2, y0, y1))
                elif w > 3 and h > 3:
                    hs += [(y0, x0, x1), (y1, x0, x1)]
                    vs += [(x0, y0, y1), (x1, y0, y1)]
            elif it[0] == "qu":
                r = pymupdf.Quad(it[1]).rect
                if r.width > 3 and r.height > 3:
                    hs += [(r.y0, r.x0, r.x1), (r.y1, r.x0, r.x1)]
                    vs += [(r.x0, r.y0, r.y1), (r.x1, r.y0, r.y1)]
    return _merge(hs), _merge(vs)


def _merge(segs):
    """Une segmentos colineales (misma coordenada ±SNAP) que se tocan o traslapan."""
    segs.sort()
    clusters: list[list] = []
    for seg in segs:
        if clusters and seg[0] - clusters[-1][-1][0] <= SNAP:
            clusters[-1].append(seg)
        else:
            clusters.append([seg])
    out = []
    for cl in clusters:
        c = sum(sg[0] for sg in cl) / len(cl)
        cur = None
        for _, a, b in sorted(cl, key=lambda sg: sg[1]):
            if cur and a <= cur[1] + 2:
                cur[1] = max(cur[1], b)
            else:
                if cur:
                    out.append((c, cur[0], cur[1]))
                cur = [a, b]
        out.append((c, cur[0], cur[1]))
    return out


def _covered(segs, group, lo, hi, tol=2.0):
    """¿Hay un segmento en alguna coordenada de `group` que cubra el centro (50%) de [lo, hi]?"""
    m0 = lo + 0.25 * (hi - lo)
    m1 = hi - 0.25 * (hi - lo)
    g0, g1 = min(group) - tol, max(group) + tol
    return any(g0 <= c <= g1 and a <= m0 + 1 and b >= m1 - 1 for c, a, b in segs)


def _find_grid_tables(page):
    hs, vs = _segments(page)
    if len(hs) < 2 or len(vs) < 2:
        return []
    # componentes conexas (union-find) de segmentos que se cruzan
    n = len(hs) + len(vs)
    parent = list(range(n))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for i, (y, x0, x1) in enumerate(hs):
        for j, (x, y0, y1) in enumerate(vs):
            if x0 - 2 <= x <= x1 + 2 and y0 - 2 <= y <= y1 + 2:
                a, b = find(i), find(len(hs) + j)
                if a != b:
                    parent[a] = b
    comps = {}
    for i in range(n):
        comps.setdefault(find(i), []).append(i)
    tables = []
    for idx in comps.values():
        H = [hs[i] for i in idx if i < len(hs)]
        V = [vs[i - len(hs)] for i in idx if i >= len(hs)]
        if len(H) < 2 or len(V) < 2:
            continue
        ys, ygroups = _uniq(H)
        xs, xgroups = _uniq(V)
        if len(ys) < 3 or len(xs) < 3:   # al menos 2 filas y 2 columnas
            continue
        bbox = pymupdf.Rect(xs[0], ys[0], xs[-1], ys[-1])
        if bbox.width < 30 or bbox.height < 10:
            continue
        R, C = len(ys) - 1, len(xs) - 1
        # celdas fusionadas: union-find sobre la rejilla
        cp = list(range(R * C))

        def f2(i):
            while cp[i] != i:
                cp[i] = cp[cp[i]]
                i = cp[i]
            return i

        for r in range(R):
            for c in range(C):
                if c + 1 < C and not _covered(V, xgroups[c + 1], ys[r], ys[r + 1]):
                    a, b = f2(r * C + c), f2(r * C + c + 1)
                    if a != b:
                        cp[a] = b
                if r + 1 < R and not _covered(H, ygroups[r + 1], xs[c], xs[c + 1]):
                    a, b = f2(r * C + c), f2((r + 1) * C + c)
                    if a != b:
                        cp[a] = b
        groups = {}
        for i in range(R * C):
            groups.setdefault(f2(i), []).append(i)
        cells = []  # (r0, c0, r1, c1)
        for g in groups.values():
            rs = [i // C for i in g]
            cs = [i % C for i in g]
            cells.append((min(rs), min(cs), max(rs), max(cs)))
        # filas/columnas vacías por rayado decorativo: si todo es una sola celda, no es tabla
        if len(cells) < 2:
            continue
        tables.append({"bbox": bbox, "xs": xs, "ys": ys, "cells": sorted(cells)})
    return tables


def _uniq(segs) -> tuple[list[float], list[list[float]]]:
    """Coordenadas de la rejilla. Rayas a menos de 6 pt (doble borde, fondos sombreados
    dentro de la celda) se funden en la que más cubre."""
    cover: dict[float, float] = {}
    for c, a, b in segs:
        cover[c] = cover.get(c, 0) + (b - a)
    out: list[float] = []
    groups: list[list[float]] = []
    group: list[float] = []
    for c in sorted(cover):
        if group and c - group[-1] >= 6:
            out.append(max(group, key=lambda g: cover[g]))
            groups.append(group)
            group = []
        group.append(c)
    if group:
        out.append(max(group, key=lambda g: cover[g]))
        groups.append(group)
    return out, groups


def _clean_cell(s: str | None) -> str:
    if not s:
        return ""
    s = re.sub(r"(\w)-\n(\w)", r"\1\2", s)
    return re.sub(r"\s+", " ", s.replace("\n", " ")).strip()


def _table_html(t: dict, words: list, header: bool) -> str | None:
    xs, ys = t["xs"], t["ys"]
    texts: dict[tuple, list] = {}
    cell_of = {}
    for cell in t["cells"]:
        r0, c0, r1, c1 = cell
        for r in range(r0, r1 + 1):
            for c in range(c0, c1 + 1):
                cell_of[(r, c)] = cell
    for w in words:
        cx, cy = (w[0] + w[2]) / 2, (w[1] + w[3]) / 2
        c = bisect.bisect_right(xs, cx) - 1
        r = bisect.bisect_right(ys, cy) - 1
        if 0 <= r < len(ys) - 1 and 0 <= c < len(xs) - 1:
            texts.setdefault(cell_of[(r, c)], []).append(w)
    if not texts:
        return None
    # Gráficas dibujadas con líneas (ejes, marcos) parecen rejillas: exigir celdas con texto.
    filled = [c for c in t["cells"] if c in texts]
    rows_with_text = {c[0] for c in filled}
    if len(filled) < 0.5 * len(t["cells"]) or len(rows_with_text) < 2:
        return None

    def cell_text(ws: list) -> str:
        ws.sort(key=lambda w: (w[1], w[0]))
        lines: list[list] = []
        for w in ws:
            yc = (w[1] + w[3]) / 2
            if lines and abs(lines[-1][0] - yc) < 0.5 * (w[3] - w[1]):
                lines[-1][1].append(w)
            else:
                lines.append([yc, [w]])
        txt = "\n".join(" ".join(x[4] for x in sorted(l[1], key=lambda w: w[0])) for l in lines)
        return _clean_cell(txt)

    out = ["<table>"]
    by_row: dict[int, list] = {}
    for cell in t["cells"]:
        by_row.setdefault(cell[0], []).append(cell)
    for r in range(len(ys) - 1):
        row = sorted(by_row.get(r, []), key=lambda c: c[1])
        if not row:
            continue
        tag = "th" if header and r == 0 else "td"
        tds = []
        for cell in row:
            r0, c0, r1, c1 = cell
            attrs = (f' colspan="{c1 - c0 + 1}"' if c1 > c0 else "") + (f' rowspan="{r1 - r0 + 1}"' if r1 > r0 else "")
            tds.append(f"<{tag}{attrs}>{_esc(cell_text(texts.get(cell, [])))}</{tag}>")
        out.append("<tr>" + "".join(tds) + "</tr>")
    out.append("</table>")
    return "\n".join(out)


def _mono_fonts(doc) -> set[str]:
    """Nombres de las fuentes monoespaciadas incrustadas (muchas no traen la bandera en el PDF)."""
    seen: dict[int, str] = {}
    for page in doc:
        for xref, _ext, _type, basefont, *_ in page.get_fonts():
            if xref not in seen:
                seen[xref] = basefont.split("+", 1)[-1]
    mono = set()
    for xref, name in seen.items():
        try:
            buf = doc.extract_font(xref)[-1]
            if not buf:
                continue
            font = pymupdf.Font(fontbuffer=buf)
            if font.is_monospaced:
                mono.add(name)
                continue
            # Fuentes recortadas (subset) suelen perder la bandera: comparar anchos de letras.
            cps = [c for c in font.valid_codepoints() if 0x21 <= c <= 0x7E][:40]
            widths = {round(font.glyph_advance(c), 3) for c in cps}
            if len(cps) >= 6 and len(widths) == 1:
                mono.add(name)
        except Exception:
            pass
    return mono


MONO_FONTS: set[str] = set()


def _read_page(page) -> PageData:
    pd = PageData(page.number, page.rect.width, page.rect.height)

    grids = _find_grid_tables(page)
    inline_imgs = []
    for info in page.get_image_info(xrefs=True):
        r = pymupdf.Rect(info["bbox"]) & page.rect
        if info.get("xref", 0) <= 0 or r.width < MIN_IMG_PT or r.height < MIN_IMG_PT:
            continue
        if min(info.get("width", 0), info.get("height", 0)) < 8:
            continue  # rayas y puntos
        if r.height < INLINE_IMG_PT and r.width < 0.6 * page.rect.width:
            inline_imgs.append((r, info["xref"]))
        else:
            pd.images.append(Image(r.y0, r.x0, r.x1, info["xref"]))

    flags = pymupdf.TEXT_PRESERVE_WHITESPACE | pymupdf.TEXT_MEDIABOX_CLIP
    d = page.get_text("dict", flags=flags)
    table_rects = [g["bbox"] for g in grids]
    in_table: dict[int, list] = {}
    for bno, b in enumerate(d["blocks"]):
        if b.get("type") != 0:
            continue
        for ln in b["lines"]:
            dx, dy = ln.get("dir", (1, 0))
            if abs(dx) < 0.9 and (ln["bbox"][2] - ln["bbox"][0]) < 0.08 * page.rect.width:
                continue  # texto vertical angosto en el margen (sellos, "arXiv:...")
            runs = []
            sizes = Counter()
            mono_chars = 0
            for sp in ln["spans"]:
                t = sp["text"]
                if not t:
                    continue
                runs.append((t, *_span_style(sp)))
                sizes[round(sp["size"] * 2) / 2] += len(t.strip())
                f = sp["font"].lower()
                if (sp["flags"] & pymupdf.TEXT_FONT_MONOSPACED or sp["font"] in MONO_FONTS
                        or any(k in f for k in ("mono", "courier", "consol", "code"))):
                    mono_chars += len(t.strip())
            if any("\ufffd" in r[0] for r in runs):   # glifos sin Unicode
                runs = [(r[0].replace("\ufffd", ""), *r[1:]) for r in runs]
            text = "".join(r[0] for r in runs)
            if not text.strip():
                continue
            x0, y0, x1, y1 = ln["bbox"]
            size = sizes.most_common(1)[0][0] if sizes else 0
            line = Line(x0, y0, x1, y1, runs, size, text, bno, uid=page.number * 100000 + len(pd.lines),
                        mono=mono_chars >= 0.9 * len(text.strip()))
            if table_rects:
                cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
                hit = next((i for i, r in enumerate(table_rects) if r.contains(pymupdf.Point(cx, cy))), None)
                if hit is not None:
                    in_table.setdefault(hit, []).append(line)
                    continue
            pd.lines.append(line)
    img_words: dict[int, list] = {}
    for k, (r, xref) in enumerate(inline_imgs):
        mark = f"{IMG_MARK}{xref}:{r.height:.1f}{IMG_MARK}"
        hit = next((i for i, t in enumerate(table_rects) if t.contains(pymupdf.Point((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2))), None)
        if hit is not None:   # fórmula dentro de una celda: va como "palabra" de la tabla
            img_words.setdefault(hit, []).append((r.x0, r.y0, r.x1, r.y1, mark))
            continue
        pd.lines.append(Line(r.x0, r.y0, r.x1, r.y1, [(mark, False, False, False)], -1.0, mark,
                             1_000_000 + k, uid=page.number * 100000 + 90000 + k))
    if grids:
        words = page.get_text("words")
        for i, g in enumerate(grids):
            r = g["bbox"]
            ws = [w for w in words if r.contains(pymupdf.Point((w[0] + w[2]) / 2, (w[1] + w[3]) / 2))]
            ws += img_words.get(i, [])
            first = [l for l in in_table.get(i, []) if g["ys"][0] <= (l.y0 + l.y1) / 2 <= g["ys"][1]]
            header = bool(first) and all(l.bold for l in first) and len(g["ys"]) > 3
            frag = _table_html(g, ws, header)
            if frag:
                pd.tables.append(Table(r.y0, r.x0, r.x1, frag))
            else:  # sin texto dentro: devolver las líneas al flujo normal
                pd.lines.extend(in_table.get(i, []))
    return pd


# ---------------------------------------------------------------- paso 2: datos globales

def _strip_margins(pages: list[PageData]) -> None:
    n = len(pages)
    counts: Counter = Counter()
    for pd in pages:
        top, bot = pd.height * MARGIN_FRAC, pd.height * (1 - MARGIN_FRAC)
        keys = {_margin_key(l.text) for l in pd.lines if l.y1 <= top or l.y0 >= bot}
        counts.update(keys)
    threshold = max(2, REPEAT_FRAC * n)
    repeated = {k for k, c in counts.items() if c >= threshold}
    for pd in pages:
        top, bot = pd.height * MARGIN_FRAC, pd.height * (1 - MARGIN_FRAC)

        def keep(l: Line) -> bool:
            if not (l.y1 <= top or l.y0 >= bot):
                return True
            key = _margin_key(l.text)
            if n > 2 and key in repeated:
                return False
            return not re.fullmatch(r"|pagina|page|pag|de|of", key)

        pd.lines = [l for l in pd.lines if keep(l)]


def _body_size(pages: list[PageData]) -> float:
    c: Counter = Counter()
    for pd in pages:
        for l in pd.lines:
            if l.size > 0:
                c[l.size] += len(l.text)
    return c.most_common(1)[0][0] if c else 10.0


# ---------------------------------------------------------------- paso 3: orden de lectura

def _order_page(pd: PageData) -> None:
    lines = pd.lines
    if not lines and not pd.tables and not pd.images:
        return
    xs0 = [l.x0 for l in lines] + [t.x0 for t in pd.tables] + [i.x0 for i in pd.images]
    xs1 = [l.x1 for l in lines] + [t.x1 for t in pd.tables] + [i.x1 for i in pd.images]
    left, right = min(xs0), max(xs1)
    width = max(right - left, 1)
    mid = _gutter(lines, left, right)

    # Bloques de texto: caja envolvente de sus líneas.
    blocks: dict[int, list[Line]] = {}
    for l in lines:
        blocks.setdefault(l.block, []).append(l)
    units = []  # (y0, y1, x0, x1, kind, payload)
    for blines in blocks.values():
        units.append((min(l.y0 for l in blines), max(l.y1 for l in blines),
                      min(l.x0 for l in blines), max(l.x1 for l in blines), "lines", blines))
    for t in pd.tables:
        units.append((t.y0, t.y0 + 1, t.x0, t.x1, "table", t))
    for im in pd.images:
        im.wpct = max(5, min(100, round(100 * (im.x1 - im.x0) / width)))
        units.append((im.y0, im.y0 + 1, im.x0, im.x1, "img", im))

    def side(u) -> str:
        if u[3] <= mid + 6:
            return "L"
        if u[2] >= mid - 6:
            return "R"
        return "F"

    units.sort(key=lambda u: (round(u[0], 0), u[2]))
    ordered: list = []
    run: list = []

    def flush() -> None:
        if not run:
            return
        L = [u for u in run if side(u) == "L"]
        R = [u for u in run if side(u) == "R"]
        wide_l = [u for u in L if u[3] - u[2] > 0.3 * width]
        wide_r = [u for u in R if u[3] - u[2] > 0.3 * width]
        overlap = any(a[0] < b[1] and b[0] < a[1] for a in wide_l for b in wide_r)
        if wide_l and wide_r and overlap:
            for group in (L, R):
                group.sort(key=lambda u: (u[0], u[2]))
                if group:
                    cl = min(u[2] for u in group)
                    cr = max(u[3] for u in group)
                    ordered.extend((u, cl, cr) for u in group)
        else:
            run.sort(key=lambda u: (u[0], u[2]))
            ordered.extend((u, left, right) for u in run)
        run.clear()

    for u in units:
        if side(u) == "F":
            flush()
            ordered.append((u, left, right))
        else:
            run.append(u)
    flush()

    # Expandir a elementos sueltos; las líneas de la misma altura en bloques
    # distintos (viñeta + texto) se unen en una sola línea visual.
    items: list = []
    pending: list[Line] = []

    def flush_lines() -> None:
        if not pending:
            return
        # agrupar en renglones por centro vertical y ordenar cada renglón por x
        pending.sort(key=lambda l: (l.y0 + l.y1) / 2)
        rows: list[list[Line]] = []
        for l in pending:
            yc = (l.y0 + l.y1) / 2
            if rows:
                r0 = rows[-1][0]
                if abs((r0.y0 + r0.y1) / 2 - yc) < max(2.0, 0.35 * min(l.height, r0.height) if l.size > 0 and r0.size > 0 else 0.5 * max(l.height, r0.height)):
                    rows[-1].append(l)
                    continue
            rows.append([l])
        ordered_lines = [l for row in rows for l in sorted(row, key=lambda l: l.x0)]
        merged: list[Line] = []
        for l in ordered_lines:
            if merged:
                m = merged[-1]
                img = l.size < 0 or m.runs[-1][0].endswith(IMG_MARK)
                tol = 0.5 * max(l.height, m.height) if img else max(2.0, 0.35 * l.height)
                same_row = abs((m.y0 + m.y1) / 2 - (l.y0 + l.y1) / 2) < tol
                near = l.x0 - m.x1 < max(24.0, 2.5 * l.height)
                if same_row and near and l.x0 >= m.x1 - 1:
                    gap = " " if not m.text.endswith(" ") else ""
                    m.runs = m.runs + [(gap, False, False, False)] + l.runs
                    m.text = m.text + gap + l.text
                    m.x1 = max(m.x1, l.x1)
                    m.y1 = max(m.y1, l.y1)
                    m.merged = m.merged + (l.uid,) + l.merged
                    m.size = max(m.size, l.size)
                    m.x0 = min(m.x0, l.x0)
                    continue
            merged.append(l)
        items.extend(merged)
        pending.clear()

    current_col = None
    for u, cl, cr in ordered:
        if u[4] == "lines":
            if current_col != (cl, cr):
                flush_lines()
                current_col = (cl, cr)
            for l in u[5]:
                l.col_left, l.col_right = cl, cr
            pending.extend(u[5])
        else:
            flush_lines()
            current_col = None
            items.append(u[5])
    flush_lines()
    pd.items = items


def _gutter(lines: list[Line], left: float, right: float) -> float:
    """x del hueco vertical entre columnas: donde menos líneas angostas cruzan."""
    width = right - left
    narrow = [l for l in lines if l.x1 - l.x0 < 0.62 * width]
    if len(narrow) < 6:
        return (left + right) / 2
    best_x, best_n = (left + right) / 2, None
    x = left + 0.35 * width
    while x <= left + 0.65 * width:
        n = sum(1 for l in narrow if l.x0 < x < l.x1)
        if best_n is None or n < best_n or (n == best_n and abs(x - (left + right) / 2) < abs(best_x - (left + right) / 2)):
            best_x, best_n = x, n
        x += 2
    return best_x


# ---------------------------------------------------------------- paso 4: párrafos

def _heading_kind(p: Para, body: float, max_size: float) -> str:
    text = p.text().strip()
    if not text or len(text) > 220:
        return "p"
    sizes = [r[4] for r in p.runs if len(r) > 4 and r[0].strip()]
    size = max(sizes) if sizes else body
    words = len(text.split())
    if size >= body * 1.45 and words <= 25:
        return "h2"
    if size >= body * 1.15 and words <= 30:
        return "h3"
    bold_chars = sum(len(r[0].strip()) for r in p.runs if r[1])
    all_bold = bold_chars >= 0.9 * len(text.replace(" ", ""))
    if all_bold and words <= 18 and (p.centered or text.isupper()):
        return "h4"
    return "p"


def _build_paras(page_items: list, pno: int, body: float, max_size: float) -> list[Para]:
    paras: list[Para] = []
    lines = [it for it in page_items if isinstance(it, Line)]
    pitches = [b.y0 - a.y0 for a, b in zip(lines, lines[1:]) if 0 < b.y0 - a.y0 < 4 * max(a.height, 1)]
    pitch = statistics.median(pitches) if pitches else body * 1.3

    cur: Para | None = None
    prev: Line | None = None

    def close() -> None:
        nonlocal cur
        if cur and cur.text().strip():
            if cur.kind == "p":
                cur.kind = _heading_kind(cur, body, max_size)
            paras.append(cur)
        cur = None

    pre_left = 0.0

    for it in page_items:
        if isinstance(it, Table):
            close()
            prev = None
            paras.append(Para("table", page=pno, html=it.html))
            continue
        if isinstance(it, Image):
            close()
            prev = None
            paras.append(Para("img", page=pno, xref=it.xref, html=str(it.wpct)))
            continue
        l: Line = it
        if l.mono:   # código: un renglón por línea, con su sangría
            if cur is None or cur.kind != "pre" or prev is None or l.y0 - prev.y0 > 2.2 * max(pitch, l.height):
                close()
                cur = Para("pre", page=pno)
                pre_left = l.x0
                cur.runs.append(("", False, False, False, l.size))
            else:
                cur.runs.append(("\n", False, False, False, l.size))
            indent = " " * max(0, round((l.x0 - pre_left) / max(l.size * 0.6, 1)))
            cur.runs.append((indent + l.text.rstrip(), False, False, False, l.size))
            cur.src.update((l.uid,) + l.merged)
            prev = l
            continue
        if cur is not None and cur.kind == "pre":
            close()
            prev = None
        colw = max(l.col_right - l.col_left, 1)
        center = (l.x0 + l.x1) / 2
        centered = (abs(center - (l.col_left + l.col_right) / 2) < 0.04 * colw
                    and l.x1 - l.x0 < 0.8 * colw and l.x0 - l.col_left > 0.08 * colw)
        new = cur is None or prev is None
        if not new:
            dy = l.y0 - prev.y0
            indent = l.x0 - l.col_left
            prev_short = prev.x1 < l.col_right - 0.12 * colw
            if dy > 1.35 * pitch or dy < -1:
                new = True
            elif l.size > 0 and prev.size > 0 and abs(l.size - prev.size) > 0.6:
                new = True
            elif centered or cur.centered:
                new = True
            elif 6 < indent < 0.25 * colw and prev_short is False and prev.x0 - l.col_left < 3:
                new = True    # sangría de primera línea
            elif 6 < indent < 0.25 * colw and prev_short:
                new = True
            elif prev_short and prev.text.rstrip().endswith(TERMINAL):
                new = True
            elif re.match(r"\s*([•●▪◦\-–]|\d{1,3}[.)]|[a-zA-Z][.)]|[IVXLC]+\.)\s", l.text) and prev_short:
                new = True
            elif prev.bold != l.bold and prev_short:
                new = True
        if new:
            close()
            cur = Para("p", page=pno, centered=centered)
        else:
            _append_space(cur, prev)
        cur.runs.extend((t, b, i, s, l.size) for t, b, i, s in l.runs)
        cur.src.update((l.uid,) + l.merged)
        prev = l
    close()
    return paras


def _append_space(p: Para, prev_line: Line | None) -> None:
    """Une el renglón anterior con el siguiente: quita guion de corte o pone espacio."""
    if not p.runs:
        return
    t, b, i, s, sz = p.runs[-1]
    stripped = t.rstrip()
    if re.search(r"[A-Za-zÁÉÍÓÚáéíóúñÑüÜ]-$", stripped):
        p.runs[-1] = (stripped[:-1], b, i, s, sz)
        p.runs.append(("\u0000", b, i, s, sz))   # marca: unir sin espacio si sigue minúscula
    else:
        p.runs[-1] = (stripped + " ", b, i, s, sz)


def _finish_runs(p: Para) -> None:
    out = []
    for idx, r in enumerate(p.runs):
        if r[0] == "\u0000":
            nxt = p.runs[idx + 1][0] if idx + 1 < len(p.runs) else ""
            if not (nxt[:1].islower()):
                out.append(("-", *r[1:]))
            continue
        out.append(r)
    p.runs = out


# ---------------------------------------------------------------- paso 5: capítulos

@dataclass
class Boundary:
    page: int
    line: int | None   # uid de la línea donde empieza; None = inicio de página
    title: str
    level: int


def _toc_boundaries(doc, pages: list[PageData]) -> tuple[list[Boundary], list]:
    toc = doc.get_toc(simple=False)
    entries = []
    for e in toc:
        level, title, pno = e[0], re.sub(r"\s+", " ", e[1]).strip(), e[2] - 1
        if 0 <= pno < len(pages) and title:
            to = e[3].get("to") if isinstance(e[3], dict) else None
            entries.append([level, title, pno, getattr(to, "y", 0) if to else 0])
    if len(entries) < 2:
        return [], entries

    def locate(title: str, pno: int):
        key = _norm(title)[:40]
        if len(key) < 4:
            return None
        for l in pages[pno].items:
            if not isinstance(l, Line):
                continue
            lk = _norm(l.text)
            if lk and (lk.startswith(key) or (len(lk) >= 12 and key.startswith(lk))):
                return l.uid
        return None

    bounds: list[Boundary] = []
    for i, (level, title, pno, ty) in enumerate(entries):
        nxt = entries[i + 1] if i + 1 < len(entries) else None
        if nxt and nxt[0] > level and nxt[2] == pno:
            continue  # el padre se funde con su primer hijo en la misma página
        uid = locate(title, pno)
        if uid is None:
            same_page = [b for b in bounds if b.page == pno]
            uid = same_page[-1].line if same_page else None
        bounds.append(Boundary(pno, uid, title, level))
    for i, e in enumerate(entries):
        e.append(i)
    return bounds, entries


def _fallback_boundaries(pages: list[PageData], paras_by_page: list[list[Para]]) -> list[Boundary]:
    bounds = []
    for pno, paras in enumerate(paras_by_page):
        for p in paras:
            if p.kind == "h2" and p.src:
                bounds.append(Boundary(pno, min(p.src), p.text().strip()[:80], 1))
                break
    n = len(pages)
    if len(bounds) >= 2 and n / len(bounds) <= 60:
        return bounds
    return [Boundary(s, None, f"Páginas {s + 1}–{min(s + PAGES_PER_CHAPTER, n)}", 1)
            for s in range(0, n, PAGES_PER_CHAPTER)]


# ---------------------------------------------------------------- empaquetado

def _image_item(doc, xref: int) -> tuple[str, bytes, str] | None:
    try:
        info = doc.extract_image(xref)
    except Exception:
        info = None
    try:
        if info and info.get("ext") in ("jpeg", "jpg", "png", "gif") and not info.get("smask") \
                and info.get("width", 0) <= MAX_IMG_PX and info.get("colorspace", 3) in (1, 3):
            ext = "jpg" if info["ext"] in ("jpeg", "jpg") else info["ext"]
            mime = {"jpg": "image/jpeg", "png": "image/png", "gif": "image/gif"}[ext]
            return ext, info["image"], mime
        pix = pymupdf.Pixmap(doc, xref)
        if info and info.get("smask"):
            try:
                pix = pymupdf.Pixmap(pix, pymupdf.Pixmap(doc, info["smask"]))
            except Exception:
                pass
        if pix.colorspace and pix.colorspace.n not in (1, 3):
            pix = pymupdf.Pixmap(pymupdf.csRGB, pix)
        while pix.width > MAX_IMG_PX:
            pix.shrink(1)
        if pix.alpha:
            return "png", pix.tobytes("png"), "image/png"
        return "jpg", pix.tobytes("jpeg", jpg_quality=82), "image/jpeg"
    except Exception:
        return None


def _resolve_marks(text: str, images: dict | None, body: float) -> str:
    def img(m):
        src = (images or {}).get(int(m.group(1)))
        em = max(0.8, float(m.group(2)) / max(body, 1))
        return f' <img class="inline" src="{src}" alt="" style="height:{em:.2f}em"/> ' if src else ""
    return re.sub(IMG_MARK + r"(\d+):([\d.]+)" + IMG_MARK, img, text)


def _para_html(p: Para, images: dict[int, str], body_size: float = 10.0) -> str:
    if p.kind == "table":
        return _resolve_marks(p.html, images, body_size)
    if p.kind == "img":
        src = images.get(p.xref)
        return f'<figure><img src="{src}" alt="" style="width:{p.html}%"/></figure>' if src else ""
    if p.kind == "pre":
        return "<pre>" + _esc("".join(r[0] for r in p.runs)) + "</pre>"
    body = _runs_html([r[:4] for r in p.runs], images, body_size)
    if not body:
        return ""
    if p.kind in ("h2", "h3", "h4"):
        body = re.sub(r"</?b>", "", body)
        return f"<{p.kind}>{body}</{p.kind}>"
    cls = ' class="c"' if p.centered else ""
    return f"<p{cls}>{body}</p>"


def convert(pdf_path: str, epub_path: str, title: str, author: str = "", lang: str = "es",
            cover: bytes | None = None) -> dict:
    doc = pymupdf.open(pdf_path)
    if doc.needs_pass:
        raise ValueError("El PDF está protegido con contraseña.")

    MONO_FONTS.clear()
    MONO_FONTS.update(_mono_fonts(doc))
    pages = []
    for page in doc:
        pages.append(_read_page(page))
        if page.number % 20 == 19:
            pymupdf.TOOLS.store_shrink(100)   # vacía la caché de MuPDF: baja la RAM pico a la mitad
    _strip_margins(pages)
    body = _body_size(pages)
    max_size = max((l.size for pd in pages for l in pd.lines), default=body)

    # Imágenes que se repiten en muchas páginas = logos/adornos.
    xref_pages: Counter = Counter()
    for pd in pages:
        xref_pages.update({im.xref for im in pd.images})
    for pd in pages:
        if len(pages) > 4:
            pd.images = [im for im in pd.images if xref_pages[im.xref] <= LOGO_MAX_PAGES]
        _order_page(pd)

    paras_by_page = [_build_paras(pd.items, pd.number, body, max_size) for pd in pages]

    bounds, toc_entries = _toc_boundaries(doc, pages)
    if not bounds:
        bounds = _fallback_boundaries(pages, paras_by_page)

    # --- repartir párrafos en capítulos (máquina de estados por página y altura)
    chapters: list[dict] = [{"title": "Inicio", "bound": None, "paras": []}]
    bounds_by_page: dict[int, list[Boundary]] = {}
    for b in bounds:
        bounds_by_page.setdefault(b.page, []).append(b)
    for pno, paras in enumerate(paras_by_page):
        pending = bounds_by_page.get(pno, [])
        for b in [b for b in pending if b.line is None]:
            _open_chapter(chapters, b, pno)
        located = {b.line: [] for b in pending if b.line is not None}
        for b in pending:
            if b.line is not None:
                located[b.line].append(b)
        for p in paras:
            for uid in sorted(p.src & located.keys()):
                for b in located.pop(uid):
                    _open_chapter(chapters, b, pno)
            _append_para(chapters[-1]["paras"], p, fresh=not chapters[-1]["paras"])
        for bs in located.values():   # no se encontró el párrafo: al final de la página
            for b in bs:
                _open_chapter(chapters, b, pno)

    for ch in chapters:
        for p in ch["paras"]:
            _finish_runs(p)

    # --- libro
    book = epub.EpubBook()
    digest = hashlib.sha1(open(pdf_path, "rb").read()).hexdigest()
    book.set_identifier(f"urn:sha1:{digest}")
    book.set_title(title)
    book.set_language(lang)
    if author:
        book.add_author(author)
    css = epub.EpubItem(uid="style", file_name="style.css", media_type="text/css", content=CSS)
    book.add_item(css)

    if cover is not None:
        book.set_cover("cover.jpg", cover, create_page=True)
    else:
        try:
            first = doc[0].get_pixmap(matrix=pymupdf.Matrix(1.4, 1.4)).tobytes("jpeg", jpg_quality=75)
            book.set_cover("cover.jpg", first, create_page=True)
        except Exception:
            pass

    used = {p.xref for ch in chapters for p in ch["paras"] if p.kind == "img"}
    for ch in chapters:
        for p in ch["paras"]:
            for txt in [r[0] for r in p.runs] + [p.html]:
                if IMG_MARK in txt:
                    used.update(int(x) for x in re.findall(IMG_MARK + r"(\d+):", txt))
    images: dict[int, str] = {}
    for xref in sorted(used):
        got = _image_item(doc, xref)
        pymupdf.TOOLS.store_shrink(100)
        if not got:
            continue
        ext, data, mime = got
        name = f"images/img{xref}.{ext}"
        book.add_item(epub.EpubItem(uid=f"img{xref}", file_name=name, media_type=mime, content=data))
        images[xref] = name

    spine: list = ["cover"] if "cover" in [i.id for i in book.items] else []
    files_by_bound: dict[int, str] = {}
    nav_flat: list[tuple[Boundary | None, epub.EpubHtml]] = []
    fileno = 0
    for ch in chapters:
        parts = _split_parts(ch["paras"])
        first_item = None
        for part in parts:
            body_html = "\n".join(h for h in (_para_html(p, images, body) for p in part) if h)
            if not body_html.strip():
                continue
            fileno += 1
            item = epub.EpubHtml(title=ch["title"], file_name=f"c{fileno:03d}.xhtml", lang=lang)
            item.content = f"<html><head><title>{_esc(ch['title'])}</title></head><body>{body_html}</body></html>"
            item.add_item(css)
            book.add_item(item)
            spine.append(item)
            first_item = first_item or item
        if first_item is not None:
            if ch["bound"] is not None:
                files_by_bound[id(ch["bound"])] = first_item.file_name
            nav_flat.append((ch["bound"], first_item))

    if not nav_flat:
        item = epub.EpubHtml(title=title, file_name="c001.xhtml", lang=lang)
        item.content = "<html><head><title>Vacío</title></head><body><p>(El PDF no tiene texto extraíble.)</p></body></html>"
        book.add_item(item)
        spine.append(item)
        nav_flat.append((None, item))

    book.toc = _build_toc(toc_entries, bounds, files_by_bound, nav_flat)
    book.add_item(epub.EpubNcx())
    book.add_item(epub.EpubNav())
    book.spine = spine
    epub.write_epub(epub_path, book, {"epub3_pages": False})
    stats = {"pages": len(pages), "chapters": fileno, "images": len(images),
             "tables": sum(1 for ch in chapters for p in ch["paras"] if p.kind == "table")}
    doc.close()
    return stats


def _open_chapter(chapters: list[dict], b: Boundary, pno: int) -> None:
    prev = chapters[-1]["paras"]
    carried = []
    # Títulos que van justo antes del inicio (misma página) pertenecen al capítulo nuevo.
    while prev and prev[-1].page == pno and prev[-1].kind in ("h2", "h3", "h4"):
        carried.insert(0, prev.pop())
    chapters.append({"title": b.title, "bound": b, "paras": carried})


def _append_para(paras: list[Para], p: Para, fresh: bool = False) -> None:
    """Une un párrafo cortado por cambio de página o columna."""
    if paras and not fresh and p.kind == "p" and paras[-1].kind == "p" and p.runs:
        last = paras[-1]
        lt = last.text().rstrip()
        nt = p.text().lstrip()
        if lt and not lt.endswith(TERMINAL) and nt[:1].islower() and not last.centered:
            if lt.endswith("-") and re.search(r"[^\W\d_]-$", lt):
                _append_space(last, None)
            else:
                t, b, i, s, sz = last.runs[-1]
                last.runs[-1] = (t.rstrip() + " ", b, i, s, sz)
            last.runs.extend(p.runs)
            return
    paras.append(p)


def _split_parts(paras: list[Para]) -> list[list[Para]]:
    if not paras:
        return []
    parts, cur, start = [], [], paras[0].page
    for p in paras:
        if cur and p.page - start >= MAX_PAGES_PER_FILE and p.kind in ("p", "h2", "h3", "h4", "table", "img"):
            parts.append(cur)
            cur, start = [], p.page
        cur.append(p)
    parts.append(cur)
    return parts


def _build_toc(entries, bounds, files_by_bound, nav_flat):
    if not entries:
        return [epub.Link(item.file_name, (b.title if b else item.title) or "Inicio", f"nav{i}")
                for i, (b, item) in enumerate(nav_flat)]
    # Archivo de cada entrada: el de su boundary o, si se fundió/quedó vacía, el siguiente que exista.
    bound_iter = {(b.page, b.title): files_by_bound.get(id(b)) for b in bounds}
    files = []
    for level, title, pno, _ty, _i in entries:
        files.append(bound_iter.get((pno, title)))
    nxt = None
    for i in range(len(files) - 1, -1, -1):
        if files[i]:
            nxt = files[i]
        else:
            files[i] = nxt
    default = nav_flat[0][1].file_name
    root: list = []
    stack: list[tuple[int, list]] = [(0, root)]
    for idx, (level, title, *_r) in enumerate(entries):
        href = files[idx] or default
        while stack and stack[-1][0] >= level:
            stack.pop()
        parent = stack[-1][1] if stack else root
        node: list = []
        parent.append((epub.Link(href, title, f"nav{idx}"), node))
        stack.append((level, node))

    def finalize(nodes):
        out = []
        for link, kids in nodes:
            if kids:
                out.append((epub.Section(link.title, link.href), finalize(kids)))
            else:
                out.append(link)
        return out

    return finalize(root)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="Convierte un PDF a EPUB con PyMuPDF.")
    ap.add_argument("pdf")
    ap.add_argument("epub")
    ap.add_argument("--title", default=None)
    ap.add_argument("--author", default="")
    ap.add_argument("--lang", default="es")
    ap.add_argument("--cover", default=None, help="JPEG para usar como portada")
    a = ap.parse_args(argv)
    cover = open(a.cover, "rb").read() if a.cover else None
    stats = convert(a.pdf, a.epub, a.title or a.pdf.rsplit("/", 1)[-1].rsplit(".", 1)[0], a.author, a.lang, cover)
    print(stats)
    return 0


if __name__ == "__main__":
    sys.exit(main())
