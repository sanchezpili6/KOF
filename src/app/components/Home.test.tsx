import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react-router", () => ({ useNavigate: () => vi.fn() }));
vi.mock("./RequestBookModal", () => ({ default: () => null }));
vi.mock("../lib/portada", async (orig) => ({
  ...(await orig<typeof import("../lib/portada")>()),
  convertFile: vi.fn(async () => "blob:x"),
}));

import { convertFile } from "../lib/portada";
import Home from "./Home";

const pdf = (name: string) => new File(["%PDF"], name, { type: "application/pdf" });
const fileInput = () => document.querySelector('input[type="file"]') as HTMLInputElement;

describe("Home converter", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(convertFile).mockClear();
    HTMLAnchorElement.prototype.click = vi.fn();
  });

  it("converts immediately when the checkbox is off", async () => {
    render(<Home />);
    await userEvent.upload(fileInput(), pdf("a.pdf"));
    await waitFor(() => expect(convertFile).toHaveBeenCalledTimes(1));
    expect(vi.mocked(convertFile).mock.calls[0][1]).toBeUndefined();
  });

  it("shows a card per file and waits when the checkbox is on", async () => {
    render(<Home />);
    await userEvent.click(screen.getByRole("checkbox", { name: "Crear una nueva portada" }));
    await userEvent.upload(fileInput(), pdf("apuntes_final.pdf"));
    expect(convertFile).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Convertir" }));
    await waitFor(() => expect(convertFile).toHaveBeenCalledTimes(1));
    expect(vi.mocked(convertFile).mock.calls[0][1]).toEqual({
      title: "apuntes final",
      author: "",
      color: "#31572c",
    });
    expect(screen.queryByRole("button", { name: "Convertir" })).not.toBeInTheDocument();
  });

  it("shows the card on plain HTTP, where crypto.randomUUID is missing", async () => {
    const original = crypto.randomUUID;
    // @ts-expect-error simulamos un contexto no seguro (http:// en la red local)
    crypto.randomUUID = undefined;
    try {
      render(<Home />);
      await userEvent.click(screen.getByRole("checkbox", { name: "Crear una nueva portada" }));
      await userEvent.upload(fileInput(), pdf("a.pdf"));
      expect(screen.getAllByTestId("cover-card")).toHaveLength(1);
    } finally {
      crypto.randomUUID = original;
    }
  });

  it("keeps separate fields for two files with the same name", async () => {
    render(<Home />);
    await userEvent.click(screen.getByRole("checkbox", { name: "Crear una nueva portada" }));
    await userEvent.upload(fileInput(), pdf("igual.pdf"));
    await userEvent.upload(fileInput(), pdf("igual.pdf"));
    const cards = screen.getAllByTestId("cover-card");
    expect(cards).toHaveLength(2);
    const first = within(cards[0]).getByLabelText("Título");
    await userEvent.clear(first);
    await userEvent.type(first, "Uno");
    expect(within(cards[1]).getByLabelText("Título")).toHaveValue("igual");
  });
});
