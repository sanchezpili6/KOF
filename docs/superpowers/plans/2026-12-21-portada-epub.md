# Portada nueva para el EPUB — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Casilla opcional "Crear una nueva portada" en el convertidor PDF→EPUB: el usuario confirma título/autor, elige color de fondo, y el servidor dibuja la portada con PyMuPDF.

**Architecture:** Un módulo nuevo `backend/portada.py` dibuja la portada (JPEG). El router `/convertir` recibe los campos opcionales, arma la portada y se la pasa a `utils.pdf_to_epub`, que la entrega a `pdf2epub` (subproceso, nuevo `--cover`) o a Calibre (`--cover`). En el frontend, helpers puros en `src/app/lib/portada.ts`, una tarjeta `CoverCard.tsx` y el cableado en `Home.tsx`.

**Tech Stack:** FastAPI, PyMuPDF 1.28, ebooklib, pytest (asyncio_mode=auto); React + TypeScript, vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-21-portada-epub-design.md`

## Global Constraints

- Sin dependencias nuevas (ni Python ni npm).
- Portada JPEG de 1200×1600 px (página de 600×800 pt renderizada a 2×).
- Color: `#RRGGBB` exacto (regex `^#[0-9a-fA-F]{6}$`); cualquier otro valor → HTTP 400 `"Color inválido."`.
- Con la casilla apagada, el comportamiento de `/convertir` y de `Home.tsx` no cambia (mismo autor `AUTHOR`, conversión inmediata al soltar).
- `pdf_to_epub` también lo usa la descarga del DOF: sus parámetros nuevos son opcionales y por defecto conservan lo de hoy.
- Textos de la interfaz en español: "Crear una nueva portada", "Título", "Autor", "Fondo", "Convertir".
- Colores predefinidos (en este orden): `#31572c` (verde KOF, por defecto), `#1d3557`, `#6d2e46`, `#b5651d`, `#2b2d42`, `#e9c46a`.
- Clave de `localStorage` para el último color: `kof.portada.color`.

## Review Focus

1. Título largo (≥120 caracteres): la portada se genera sin error y el texto se achica en vez de cortarse → test en Task 1.
2. Acentos, ñ y ¿¡ en título/autor: se dibujan (no salen como "?") → test en Task 1 (texto extraído de la página antes de rasterizar).
3. Título vacío o sólo espacios con la casilla encendida: el servidor usa el nombre limpio del archivo, no deja la portada en blanco → test en Task 3.
4. Fondo claro (p. ej. `#e9c46a`): el texto sale oscuro y legible → test en Task 1 y en Task 4.
5. Dos PDFs con el mismo nombre en una tanda con casilla encendida: cada tarjeta conserva sus propios campos → test en Task 5 (las tarjetas se identifican por un id, no por el nombre).

---

### Task 1: `make_cover` en `backend/portada.py`

**Files:**
- Create: `backend/portada.py`
- Test: `backend/tests/test_portada.py`

**Interfaces:**
- Produces: `make_cover(title: str, author: str, color: str) -> bytes` (JPEG). `text_color_for(color: str) -> str` (`"#ffffff"` o `"#1a1a1a"`). `COLOR_RE: re.Pattern`. `_cover_page(title: str, author: str, color: str) -> pymupdf.Document` (la página antes de rasterizar; la usan las pruebas).

- [ ] **Step 1: Write the failing tests**

```python
import pymupdf, pytest
from portada import make_cover, text_color_for, _cover_page

def test_cover_is_jpeg_1200x1600():
    data = make_cover("Apuntes", "Ana", "#31572c")
    assert data[:2] == b"\xff\xd8"
    pix = pymupdf.Pixmap(data)
    assert (pix.width, pix.height) == (1200, 1600)

def test_background_is_the_chosen_color():
    pix = pymupdf.Pixmap(make_cover("X", "", "#1d3557"))
    r, g, b = pix.pixel(10, 10)[:3]
    assert abs(r - 0x1d) < 8 and abs(g - 0x35) < 8 and abs(b - 0x57) < 8

@pytest.mark.parametrize("bg,fg", [("#2b2d42", "#ffffff"), ("#e9c46a", "#1a1a1a"), ("#ffffff", "#1a1a1a")])
def test_text_color_follows_luminance(bg, fg):
    assert text_color_for(bg) == fg

def test_accents_are_drawn():
    doc = _cover_page("¿Señor Ñandú? ¡Sí!", "José Pérez", "#31572c")
    text = doc[0].get_text()
    assert "Ñandú" in text and "José Pérez" in text

def test_very_long_title_fits():
    title = "Tratado " * 20
    doc = _cover_page(title.strip(), "Ana", "#31572c")
    assert doc[0].get_text().count("Tratado") == 20
```

- [ ] **Step 2: Run to verify they fail**

Run: `cd backend && pytest tests/test_portada.py -v`
Expected: FAIL, `ModuleNotFoundError: portada`

- [ ] **Step 3: Implement**

`_cover_page(title, author, color) -> pymupdf.Document`: documento nuevo con una página 600×800 pt; `page.draw_rect(page.rect, color=None, fill=rgb)`; título con `page.insert_htmlbox(rect, html, css=..., scale_low=0.3)` en el rectángulo `(60, 120, 540, 440)`, serif, centrado, mayúsculas, ~48pt; línea de 120 pt centrada en y=480 con el color del texto; autor en `(60, 500, 540, 620)`, ~22pt. Escapar con `html.escape`. `make_cover` renderiza con `Matrix(2, 2)` y `tobytes("jpeg", jpg_quality=88)`. Luminancia relativa WCAG; umbral 0.5 (≥ → texto oscuro).

- [ ] **Step 4: Run to verify they pass**

Run: `cd backend && pytest tests/test_portada.py -v` — Expected: 7 passed

- [ ] **Step 5: Commit** — `feat(backend): dibujar portada con título, autor y color`

---

### Task 2: Pasar la portada a los convertidores

**Files:**
- Modify: `backend/pdf2epub.py` (`convert`, CLI `main` ~1150-1160, bloque `set_cover` ~1010)
- Modify: `backend/utils.py` (`_convert_pymupdf`, `_convert_calibre`, `pdf_to_epub`)
- Test: `backend/tests/test_pdf2epub_cover.py`

**Interfaces:**
- Produces: `convert(pdf_path, epub_path, title, author="", lang="es", cover: bytes | None = None) -> dict`; CLI `--cover PATH`. `pdf_to_epub(pdf_bytes: bytes, stem: str, title: str, author: str = AUTHOR, cover: bytes | None = None)`.

- [ ] **Step 1: Write the failing tests**

```python
def test_convert_uses_given_cover(tmp_path):   # PDF de 1 página hecho con pymupdf
    cover = make_cover("Mi libro", "Ana", "#1d3557")
    convert(str(pdf), str(out), "Mi libro", "Ana", cover=cover)
    book = epub.read_epub(str(out))
    assert book.get_item_with_href("cover.jpg").content == cover
    assert book.get_metadata("DC", "creator")[0][0] == "Ana"

def test_convert_without_cover_keeps_first_page(tmp_path):
    convert(str(pdf), str(out), "T")
    assert epub.read_epub(str(out)).get_item_with_href("cover.jpg") is not None

async def test_pdf_to_epub_passes_cover_and_author(monkeypatch):
    # monkeypatch utils._run para capturar los argv; simular éxito escribiendo epub_path
    ...
    assert "--cover" in argv and argv[argv.index("--author") + 1] == "Ana"
    assert Path(argv[argv.index("--cover") + 1]).read_bytes() == b"JPEG"

async def test_pdf_to_epub_default_author_unchanged(monkeypatch):
    assert argv[argv.index("--author") + 1] == utils.AUTHOR and "--cover" not in argv
```

- [ ] **Step 2: Run to verify they fail** — `cd backend && pytest tests/test_pdf2epub_cover.py -v` → FAIL (`unexpected keyword argument 'cover'`)

- [ ] **Step 3: Implement** — `convert`: si `cover` viene, `book.set_cover("cover.jpg", cover, create_page=True)` en lugar del render de `doc[0]`. CLI: `--cover` lee el archivo. `pdf_to_epub`: si hay `cover`, escribir `tmp_path/"cover.jpg"` y pasar `cover_path` a ambos convertidores (`--cover` en pdf2epub y en `ebook-convert`); `author` reemplaza a `AUTHOR` en ambos argv.

- [ ] **Step 4: Run to verify they pass** — Expected: 4 passed

- [ ] **Step 5: Commit** — `feat(backend): pdf_to_epub acepta autor y portada`

---

### Task 3: Campos opcionales en `POST /convertir`

**Files:**
- Modify: `backend/routers/convertir.py`
- Test: `backend/tests/test_convertir.py`

**Interfaces:**
- Consumes: `make_cover`, `COLOR_RE` (Task 1); `pdf_to_epub(..., author=, cover=)` (Task 2).
- Produces: formulario multipart `file`, `nueva_portada: bool = False`, `titulo: str = ""`, `autor: str = ""`, `color: str = "#31572c"`. Helper `clean_title(stem: str) -> str` en el router.

- [ ] **Step 1: Write the failing tests** (fixture `client` de `conftest.py`; monkeypatch `routers.convertir.pdf_to_epub` para capturar kwargs y devolver un epub falso)

```python
async def test_without_flag_behaves_as_before(client, captured):
    r = await client.post("/api/convertir", files={"file": ("a_b.pdf", PDF, "application/pdf")})
    assert r.status_code == 200 and captured["cover"] is None and "author" not in captured

async def test_with_flag_builds_cover_and_metadata(client, captured):
    r = await client.post("/api/convertir", files=..., data={"nueva_portada": "true", "titulo": "Derecho civil", "autor": "Ana", "color": "#1d3557"})
    assert captured["title"] == "Derecho civil" and captured["author"] == "Ana"
    assert captured["cover"][:2] == b"\xff\xd8"

async def test_invalid_color_is_400(client, captured):
    r = await client.post(..., data={"nueva_portada": "true", "color": "red"})
    assert r.status_code == 400 and r.json()["detail"] == "Color inválido."

async def test_blank_title_falls_back_to_clean_filename(client, captured):
    # archivo "apuntes_derecho-civil (2).pdf", titulo "   "
    assert captured["title"] == "apuntes derecho civil"

async def test_blank_author_uses_pdf_metadata(client, captured):
    # PDF con doc.set_metadata({"author": "Luis"}), autor ""
    assert captured["author"] == "Luis"

@pytest.mark.parametrize("stem,clean", [("apuntes_final (2)", "apuntes final"), ("Mi-Libro", "Mi Libro"), ("  x  ", "x")])
def test_clean_title(stem, clean): assert clean_title(stem) == clean
```

- [ ] **Step 2: Run to verify they fail** — `cd backend && pytest tests/test_convertir.py -v` → FAIL

- [ ] **Step 3: Implement** — `clean_title`: quitar `\s*\(\d+\)$`, `[_-]+` → espacio, colapsar espacios, `strip`. Con `nueva_portada`: validar color, título = `titulo.strip() or clean_title(stem)`, autor = `autor.strip() or` autor de `pymupdf.open(stream=pdf_bytes).metadata` (o `""`), `cover = make_cover(...)`, llamar `pdf_to_epub(pdf_bytes, stem, title, author=author, cover=cover)`. Sin la casilla, la llamada queda exactamente como hoy. Corregir el docstring que aún dice Calibre.

- [ ] **Step 4: Run to verify they pass** — Expected: 8 passed; `cd backend && pytest -q` sin fallas.

- [ ] **Step 5: Commit** — `feat(backend): /convertir acepta portada nueva con título, autor y color`

---

### Task 4: Helpers del frontend en `src/app/lib/portada.ts`

**Files:**
- Create: `src/app/lib/portada.ts`
- Test: `src/app/lib/portada.test.ts`
- Modify: `src/app/components/Home.tsx` (`convertFile`, líneas 17-27)

**Interfaces:**
- Produces: `PRESET_COLORS: string[]`; `cleanTitle(fileName: string): string` (mismo resultado que `clean_title` + quita `.pdf`); `textColorFor(hex: string): string`; `loadLastColor(): string`; `saveLastColor(hex: string): void`; `interface CoverOptions { title: string; author: string; color: string }`; `convertFile(file: File, cover?: CoverOptions): Promise<string>` (movida desde `Home.tsx` y exportada).

- [ ] **Step 1: Write the failing tests**

```ts
it("cleans titles", () => {
  expect(cleanTitle("apuntes_final (2).pdf")).toBe("apuntes final");
  expect(cleanTitle("Mi-Libro.PDF")).toBe("Mi Libro");
});
it("picks readable text color", () => {
  expect(textColorFor("#2b2d42")).toBe("#ffffff");
  expect(textColorFor("#e9c46a")).toBe("#1a1a1a");
});
it("remembers the last color, defaults to KOF green", () => {
  expect(loadLastColor()).toBe("#31572c");
  saveLastColor("#6d2e46"); expect(loadLastColor()).toBe("#6d2e46");
});
it("sends cover fields only when given", async () => { /* mock fetch, inspeccionar FormData */
  await convertFile(file); expect(form.has("nueva_portada")).toBe(false);
  await convertFile(file, { title: "T", author: "A", color: "#1d3557" });
  expect(form.get("nueva_portada")).toBe("true"); expect(form.get("color")).toBe("#1d3557");
});
```

- [ ] **Step 2: Run to verify they fail** — `pnpm vitest run src/app/lib/portada.test.ts` → FAIL

- [ ] **Step 3: Implement** — mismo umbral de luminancia que el backend (0.5, WCAG). `loadLastColor` ignora valores que no cumplan el regex del color. `Home.tsx` importa `convertFile` del módulo.

- [ ] **Step 4: Run to verify they pass** — Expected: PASS

- [ ] **Step 5: Commit** — `feat(frontend): helpers de portada y convertFile con opciones`

---

### Task 5: Tarjeta de portada y flujo en `Home.tsx`

**Files:**
- Create: `src/app/components/CoverCard.tsx`
- Modify: `src/app/components/Home.tsx`
- Test: `src/app/components/CoverCard.test.tsx`, `src/app/components/Home.test.tsx`

**Interfaces:**
- Consumes: todo lo de Task 4.
- Produces: `<CoverCard fileName: string; onConvert(opts: CoverOptions): void; onDiscard(): void />`. Estado en `Home`: `newCover: boolean`, `pending: { id: string; file: File }[]` (id con `crypto.randomUUID()`).

- [ ] **Step 1: Write the failing tests**

```tsx
// CoverCard
it("prefills title and default color, previews them", () => {
  render(<CoverCard fileName="apuntes_final.pdf" onConvert={fn} onDiscard={vi.fn()} />);
  expect(screen.getByLabelText("Título")).toHaveValue("apuntes final");
  expect(screen.getByLabelText("Autor")).toHaveValue("");
  expect(screen.getByTestId("cover-preview")).toHaveStyle({ backgroundColor: "#31572c" });
});
it("converts with edited fields and chosen preset", async () => {
  await userEvent.clear(title); await userEvent.type(title, "Derecho civil");
  await userEvent.click(screen.getByRole("radio", { name: "#1d3557" }));
  await userEvent.click(screen.getByRole("button", { name: "Convertir" }));
  expect(fn).toHaveBeenCalledWith({ title: "Derecho civil", author: "", color: "#1d3557" });
  expect(localStorage.getItem("kof.portada.color")).toBe("#1d3557");
});
// Home (mock ../lib/portada convertFile)
it("converts immediately when the checkbox is off", ...)        // convertFile llamado 1 vez sin cover
it("shows a card per file and waits when the checkbox is on", ...) // 0 llamadas hasta "Convertir"
it("keeps separate fields for two files with the same name", ...)  // editar la 1ª tarjeta no cambia la 2ª
```

- [ ] **Step 2: Run to verify they fail** — `pnpm vitest run src/app/components/CoverCard.test.tsx src/app/components/Home.test.tsx` → FAIL

- [ ] **Step 3: Implement** — Casilla "Crear una nueva portada" arriba de la zona de soltar (su clic no abre el selector de archivos). Con casilla encendida, `processFiles` agrega a `pending` en lugar de convertir; al "Convertir" de una tarjeta se quita de `pending` y entra al flujo actual de `results` (factorizar el cuerpo del `for` en `runConversion(file, cover?)`). `CoverCard`: miniatura 3:4 con estilos (fondo = color, texto `textColorFor`, título en mayúsculas serif, línea, autor), campos con `<label>`, seis `role="radio"` con `aria-label` = hex y un `<input type="color" aria-label="Otro color">`, botón "Convertir" y una X para descartar. Paleta visual de `Home` (vars `--fern`, `--evergreen`, etc.).

- [ ] **Step 4: Run to verify they pass** — Expected: PASS; `pnpm test` completo sin fallas.

- [ ] **Step 5: Commit** — `feat(frontend): crear portada nueva al convertir PDF`

---

### Task 6: Verificación de punta a punta

- [ ] `cd backend && pytest -q` y `pnpm test` — todo verde.
- [ ] Levantar la app, convertir un PDF real con casilla apagada (igual que antes) y encendida con fondo oscuro y claro; abrir el EPUB y revisar portada, título y autor. Probar en vista móvil (375 px) que la tarjeta se ve bien.
