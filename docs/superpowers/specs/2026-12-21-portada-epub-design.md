# Portada nueva para el EPUB — diseño corto

Fecha: 2026-12-21 · Rama: `feat/epub-cover`

## Por qué

El convertidor PyMuPDF ya usa una foto de la primera página del PDF como portada
(`backend/pdf2epub.py`, `book.set_cover`). Cuando esa página es texto plano sobre blanco,
la portada no sirve para reconocer el libro en la biblioteca del Kobo. Calibre, en cambio,
armaba una portada con título y autor sobre un fondo de color. Queremos eso, como opción.

## Objetivos

- Casilla opcional **"Crear una nueva portada"** en el convertidor de `Home.tsx`.
- Al marcarla aparecen **Título** y **Autor** (editables, ya prellenados) y un **selector de color de fondo**.
- El servidor dibuja la portada con PyMuPDF y la pone en el EPUB en lugar de la foto de la primera página.
- Título y autor también se guardan en los metadatos del EPUB (así el Kobo los muestra bien).

## No objetivos

- Plantillas múltiples, imágenes o tipografías elegibles (puede venir después).
- Cambiar el comportamiento cuando la casilla está apagada: sigue igual que hoy.

## Anti-objetivos

- Que la conversión sin portada nueva se vuelva más lenta o pida más pasos.
- Que la portada se vea distinta según el dispositivo desde el que se convierte.

## Enfoques considerados

1. **Servidor con PyMuPDF** (elegido): sin dependencias nuevas, resultado idéntico desde cualquier dispositivo; la vista previa del navegador es aproximada.
2. Navegador dibuja con canvas y sube la imagen: vista previa exacta, pero depende de las fuentes de cada celular.
3. Servidor con Pillow: dependencia nueva y salto de línea a mano, sin ventaja sobre la 1.

Para el texto de la portada se eligió que **el usuario confirme título y autor** (prellenados)
en vez de usar el nombre del archivo tal cual.

## Diseño

**Backend**
- `pdf2epub.py`: nueva función `make_cover(title, author, color) -> bytes` (JPEG ~1200×1600, proporción 3:4 de pantalla Kobo).
  Página PyMuPDF de 600×800 pt rellena con `color`; título grande centrado en el tercio superior con
  salto de línea automático (`insert_htmlbox`, se achica si no cabe); una línea fina; autor más chico debajo.
  Color del texto automático: blanco o casi negro según la luminancia del fondo.
- `convert(...)` recibe `cover: bytes | None`; si viene, la usa en `set_cover` en lugar de la primera página.
- `POST /convertir` acepta campos de formulario opcionales: `nueva_portada` (bool), `titulo`, `autor`, `color` (`#RRGGBB`, validado; 400 si no).
  Con `nueva_portada`, `titulo`/`autor` se usan como metadatos del EPUB. Sin ella, todo igual que hoy.
- Si el autor viene vacío, se usa el autor de los metadatos del PDF si existe.
- Plan B Calibre: recibe la misma imagen con `--cover` y el título/autor elegidos.

**Frontend (`Home.tsx`)**
- Hoy la conversión arranca al soltar los archivos. Con la casilla **apagada** sigue así.
- Con la casilla **encendida**, cada PDF soltado queda como tarjeta pendiente con: Título (prellenado con el
  nombre del archivo limpio: sin extensión, `_`/`-` → espacio, sin "(2)"), Autor (vacío), selector de color,
  vista previa en miniatura (CSS) y botón **Convertir**. Al convertir, la tarjeta pasa al flujo actual
  (Convirtiendo… → Descargado).
- Selector de color: 6 colores predefinidos + uno libre (`<input type="color">`). Por defecto el último usado
  (guardado en `localStorage`), o un verde de la paleta de KOF.

```
 ┌───────────────┐   Título [ Apuntes de derecho civil ]
 │               │   Autor  [                          ]
 │  APUNTES DE   │   Fondo  ● ● ● ● ● ● (+)
 │ DERECHO CIVIL │
 │   ───────     │                      [ Convertir ]
 │   Autor       │
 └───────────────┘
```

**Pruebas**
- `make_cover`: devuelve JPEG del tamaño esperado; texto claro sobre fondo oscuro y viceversa; título muy largo no truena.
- `/convertir` con y sin `nueva_portada`; color inválido → 400; título/autor quedan en los metadatos.

## Decisiones del implementador (marcadas como propuesta)

- Flujo de "tarjeta pendiente" sólo cuando la casilla está encendida.
- Autor vacío por defecto en el formulario; respaldo con metadatos del PDF en el servidor.
- Colores predefinidos y tipografía (serif incluida en PyMuPDF).
