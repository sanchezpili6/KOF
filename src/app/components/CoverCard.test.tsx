import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CoverCard from "./CoverCard";

describe("CoverCard", () => {
  beforeEach(() => localStorage.clear());

  it("prefills title and default color, previews them", () => {
    render(<CoverCard fileName="apuntes_final.pdf" onConvert={vi.fn()} onDiscard={vi.fn()} />);
    expect(screen.getByLabelText("Título")).toHaveValue("apuntes final");
    expect(screen.getByLabelText("Autor")).toHaveValue("");
    expect(screen.getByTestId("cover-preview")).toHaveStyle({ backgroundColor: "#31572c" });
    expect(screen.getByTestId("cover-preview")).toHaveTextContent("apuntes final");
  });

  it("converts with edited fields and chosen preset", async () => {
    const onConvert = vi.fn();
    render(<CoverCard fileName="apuntes_final.pdf" onConvert={onConvert} onDiscard={vi.fn()} />);
    const title = screen.getByLabelText("Título");
    await userEvent.clear(title);
    await userEvent.type(title, "Derecho civil");
    await userEvent.click(screen.getByRole("radio", { name: "#1d3557" }));
    await userEvent.click(screen.getByRole("button", { name: "Convertir" }));
    expect(onConvert).toHaveBeenCalledWith({ title: "Derecho civil", author: "", color: "#1d3557" });
    expect(localStorage.getItem("kof.portada.color")).toBe("#1d3557");
  });

  it("uses dark text on a light background", async () => {
    render(<CoverCard fileName="a.pdf" onConvert={vi.fn()} onDiscard={vi.fn()} />);
    await userEvent.click(screen.getByRole("radio", { name: "#e9c46a" }));
    expect(screen.getByTestId("cover-preview")).toHaveStyle({ color: "#1a1a1a" });
  });

  it("can be discarded", async () => {
    const onDiscard = vi.fn();
    render(<CoverCard fileName="a.pdf" onConvert={vi.fn()} onDiscard={onDiscard} />);
    await userEvent.click(screen.getByRole("button", { name: "Descartar" }));
    expect(onDiscard).toHaveBeenCalledTimes(1);
  });
});
