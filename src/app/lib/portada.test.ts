import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanTitle, convertFile, loadLastColor, PRESET_COLORS, saveLastColor, textColorFor } from "./portada";

describe("portada helpers", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it("cleans titles", () => {
    expect(cleanTitle("apuntes_final (2).pdf")).toBe("apuntes final");
    expect(cleanTitle("Mi-Libro.PDF")).toBe("Mi Libro");
  });

  it("picks readable text color", () => {
    expect(textColorFor("#2b2d42")).toBe("#ffffff");
    expect(textColorFor("#e9c46a")).toBe("#1a1a1a");
  });

  it("remembers the last color, defaults to KOF green", () => {
    expect(PRESET_COLORS[0]).toBe("#31572c");
    expect(loadLastColor()).toBe("#31572c");
    saveLastColor("#6d2e46");
    expect(loadLastColor()).toBe("#6d2e46");
  });

  it("ignores a corrupt stored color", () => {
    localStorage.setItem("kof.portada.color", "javascript:alert(1)");
    expect(loadLastColor()).toBe("#31572c");
  });

  it("sends cover fields only when given", async () => {
    const forms: FormData[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        forms.push(init.body as FormData);
        return new Response(new Blob(["epub"]), { status: 200 });
      }),
    );
    vi.stubGlobal("URL", { ...URL, createObjectURL: () => "blob:x" });
    const file = new File(["%PDF"], "a.pdf", { type: "application/pdf" });

    await convertFile(file);
    expect(forms[0].has("nueva_portada")).toBe(false);

    await convertFile(file, { title: "T", author: "A", color: "#1d3557" });
    expect(forms[1].get("nueva_portada")).toBe("true");
    expect(forms[1].get("titulo")).toBe("T");
    expect(forms[1].get("autor")).toBe("A");
    expect(forms[1].get("color")).toBe("#1d3557");
  });
});
