# PDF → EPUB: PyMuPDF (`backend/pdf2epub.py`) contra Calibre

Medido el 2026-12-03 en Docker sobre una Mac con Apple Silicon (arm64), con los límites
del droplet de producción: `--cpus=1 --memory=2g`. Imagen base `python:3.12-slim`
(Debian 13), Calibre 8.5.0 (el mismo que en producción), PyMuPDF 1.28.2,
ebooklib 0.21, epubcheck 4.2.6. Tiempo y RAM pico con `/usr/bin/time -v`.

## Resultados

| PDF | Páginas | Convertidor | Tiempo | RAM pico | EPUB | epubcheck |
|---|---:|---|---:|---:|---:|---|
| DOF 331269 (vespertina, 2.4 MB) | 4 | **PyMuPDF** | **1.1 s** | 121 MB | 0.72 MB | ✅ 0 errores |
| | | Calibre | — (falla en 2.0 s) | 56 MB | — | `IndexError` en `find_header_footer` |
| DOF 331256 (matutina, 10 MB) | 790 | **PyMuPDF** | **5.6 s** | 162 MB | 4.4 MB | ✅ 0 errores |
| | | Calibre | 33.9 s | 357 MB | 3.6 MB | ✅ 0 errores |
| Pro Git (libro, 19 MB) | 501 | **PyMuPDF** | **12.6 s** | 155 MB | 10.8 MB | ✅ 0 errores |
| | | Calibre | 17.6 s | 195 MB | 9.4 MB | ❌ 341 errores |
| ResNet (artículo a 2 columnas) | 12 | **PyMuPDF** | **0.6 s** | 81 MB | 0.25 MB | ✅ 0 errores |
| | | Calibre | 1.1 s | 127 MB | 0.05 MB | ❌ 37 errores |

Imagen del backend (sin comprimir, arm64): **2.12 GB con Calibre → 371 MB con PyMuPDF**
(−83 %). Calibre trae Qt, WebEngine, etc.; PyMuPDF + ebooklib + lxml suman ~75 MB.

Endpoints contra la imagen nueva (`docker run --cpus=1 --memory=2g`):

| Llamada | Resultado |
|---|---|
| `GET /api/documentos/epub/331269` | 200, 0.72 MB, 2.4 s (incluye bajar el PDF de SIDOF) |
| `GET /api/documentos/epub/331256` | 200, 4.4 MB, 6.5 s (incluye bajar 10 MB de SIDOF) |
| `POST /api/convertir` (ResNet / DOF 331269) | 200, 0.3 s / 0.7 s |
| `POST /api/convertir` con un `.txt` | 400 "Solo se aceptan archivos PDF." |
| `POST /api/convertir` con un PDF corrupto | 500 con el error de PyMuPDF |

Ojo con los tiempos absolutos: en producción Calibre tardó ~250 s con el 331256 y aquí
34 s, así que el droplet (x86, CPU compartida) es varias veces más lento que esta Mac.
La proporción (~6× más rápido en el DOF grande) es lo que importa; en el droplet el
331256 debería quedar en decenas de segundos, no en minutos.

## Calidad (revisada abriendo los XHTML de cada EPUB)

| Aspecto | PyMuPDF | Calibre |
|---|---|---|
| Encabezados/pies repetidos ("DIARIO OFICIAL", fecha, n.º de página) | Se quitan | Se quitan (pero esa misma detección es la que truena con el 331269) |
| Tablas con rayado (430 en el 331256) | `<table>` real, con `colspan`/`rowspan` | Se aplanan en renglones sueltos |
| Fórmulas del DOF (imágenes pequeñas, p. ej. Anexo 6 de medios de disposición) | En línea dentro del texto o de la celda, a la altura del renglón | Imágenes sueltas |
| Capítulos / índice | Uno por documento del DOF (marcadores del PDF), índice anidado por dependencia | Índice desde marcadores |
| Orden en 2 columnas (ResNet) | Correcto (detecta el hueco entre columnas) | Correcto |
| Párrafos cortados entre páginas | Se unen | Se unen |
| Código monoespaciado (Pro Git) | `<pre>` con saltos de línea | Texto normal; `<file>` y similares quedan como etiquetas inválidas y se pierden |
| Gráficas vectoriales (sin imagen) | Quedan los rótulos sueltos | Igual |

Nota: los DOF matutinos actuales (331165, 331225, 331253, 331256) casi no traen texto
a 2 columnas; lo que parece "dos columnas" son tablas de clave–valor (licitaciones,
avisos), que ahora salen como tablas.

## Limitaciones conocidas del prototipo

- Tablas sin rayado (solo alineadas con espacios) salen como párrafos.
- Gráficas dibujadas con vectores no se rasterizan.
- Tablas que siguen en la página siguiente salen como dos tablas.
- PDFs escaneados (sin texto) no tienen OCR: el EPUB sale casi vacío (igual que con Calibre).

## Licencias

PyMuPDF es AGPL-3.0 (o comercial de Artifex) y ebooklib también es AGPL-3.0. Usarlos
en un servicio web obliga a ofrecer el código fuente de la app a sus usuarios bajo
términos compatibles con la AGPL. El repo ya es público, pero no tiene archivo
`LICENSE`: para cumplir conviene publicarlo como AGPL-3.0 y enlazar el repo desde la
app. Calibre es GPL-3.0, que no tiene cláusula de red: usarlo detrás de un servicio web no obligaba a nada.

## Cómo reproducir

```bash
cd backend
python -m pdf2epub DOF_331256.pdf DOF_331256.epub --title "DOF 331256" --author "Diario Oficial de la Federación"
```
