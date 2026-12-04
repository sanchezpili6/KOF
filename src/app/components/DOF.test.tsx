import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react-router", () => ({ useNavigate: () => vi.fn() }));
vi.mock("./drive/DriveFolderAccess", () => ({
  default: () => <div data-testid="drive-access" />,
}));

import DOF from "./DOF";

function mockFetch(...bodies: unknown[]) {
  const fn = vi.fn();
  for (const body of bodies) fn.mockResolvedValueOnce({ json: async () => body });
  vi.stubGlobal("fetch", fn);
  return fn;
}

// Los <a target="_blank"> no navegan en jsdom, pero evitamos el aviso de "navigation".
function silenceNavigation() {
  document.addEventListener("click", (e) => {
    if ((e.target as HTMLElement).closest("a")) e.preventDefault();
  });
}

describe("DOF downloads offer the Drive folder", () => {
  beforeEach(() => {
    silenceNavigation();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("Documentos: shows Drive access after downloading", async () => {
    mockFetch({ messageCode: 200, diario: { codDiario: 1 } });
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
    render(<DOF />);
    await userEvent.click(screen.getByRole("button", { name: /Documentos/ }));

    expect(screen.queryByTestId("drive-access")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /PDF/ }));

    expect(openSpy).toHaveBeenCalledWith("/api/documentos/pdf/1", "_blank");
    expect(await screen.findByTestId("drive-access")).toBeInTheDocument();
  });

  it("Documentos: no Drive access when the diary does not exist", async () => {
    mockFetch({ messageCode: 404 });
    vi.spyOn(window, "open").mockImplementation(() => null);
    render(<DOF />);
    await userEvent.click(screen.getByRole("button", { name: /Documentos/ }));

    await userEvent.click(screen.getByRole("button", { name: /PDF/ }));

    expect(await screen.findByText(/No hay diario/)).toBeInTheDocument();
    expect(screen.queryByTestId("drive-access")).not.toBeInTheDocument();
  });

  it("Consultar Diario: shows Drive access after clicking ePub", async () => {
    mockFetch({
      messageCode: 200,
      Matutina: [{ codDiario: 7, orden: 0, codSeccion: "UNICA", paginaMax: "4" }],
    });
    render(<DOF />);
    await userEvent.click(screen.getByRole("button", { name: /Consultar Diario/ }));
    await userEvent.click(screen.getByRole("button", { name: /Buscar/ }));

    const epub = await screen.findByRole("link", { name: /ePub/ });
    expect(screen.queryByTestId("drive-access")).not.toBeInTheDocument();
    await userEvent.click(epub);

    expect(screen.getByTestId("drive-access")).toBeInTheDocument();
  });

  it("Notas: shows Drive access after downloading the DOC", async () => {
    mockFetch(
      { messageCode: 200, NotasMatutinas: [{ codNota: 5, titulo: "Decreto" }] },
      { Nota: { codNota: 5, codSeccion: "PRIMERA", existeDoc: "S", cadenaContenido: "<p>x</p>" } }
    );
    render(<DOF />);
    await userEvent.click(screen.getByRole("button", { name: /Notas/ }));
    await userEvent.click(screen.getByRole("button", { name: /Buscar/ }));
    await userEvent.click(await screen.findByRole("button", { name: /Decreto/ }));

    const doc = await screen.findByRole("link", { name: /Descargar DOC/ });
    expect(screen.queryByTestId("drive-access")).not.toBeInTheDocument();
    await userEvent.click(doc);

    expect(screen.getByTestId("drive-access")).toBeInTheDocument();
  });
});
