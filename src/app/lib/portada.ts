// Portada nueva para el EPUB: helpers compartidos por Home y CoverCard.

const API = "/api";
const COLOR_KEY = "kof.portada.color";
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export const PRESET_COLORS = ["#31572c", "#1d3557", "#6d2e46", "#b5651d", "#2b2d42", "#e9c46a"];

export interface CoverOptions {
  title: string;
  author: string;
  color: string;
}

/** "apuntes_final (2).pdf" → "apuntes final" (igual que clean_title en el backend). */
export function cleanTitle(fileName: string): string {
  return fileName
    .replace(/\.pdf$/i, "")
    .replace(/\s*\(\d+\)\s*$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Blanco sobre fondos oscuros, casi negro sobre claros (luminancia WCAG, umbral 0.5, como el backend). */
export function textColorFor(hex: string): string {
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b >= 0.5 ? "#1a1a1a" : "#ffffff";
}

export function loadLastColor(): string {
  const saved = localStorage.getItem(COLOR_KEY);
  return saved && COLOR_RE.test(saved) ? saved : PRESET_COLORS[0];
}

export function saveLastColor(hex: string): void {
  if (COLOR_RE.test(hex)) localStorage.setItem(COLOR_KEY, hex);
}

export async function convertFile(file: File, cover?: CoverOptions): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  if (cover) {
    form.append("nueva_portada", "true");
    form.append("titulo", cover.title);
    form.append("autor", cover.author);
    form.append("color", cover.color);
  }
  const res = await fetch(`${API}/convertir`, { method: "POST", body: form });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Error desconocido" }));
    throw new Error(err.detail || "Error en la conversión");
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
