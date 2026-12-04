import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DrivePreferences } from "../../lib/useDrivePreferences";

const navigateMock = vi.fn();
vi.mock("react-router", () => ({ useNavigate: () => navigateMock }));

const isMobileMock = vi.fn(() => false);
vi.mock("../ui/use-mobile", () => ({ useIsMobile: () => isMobileMock() }));

const prefsMock = vi.fn<() => DrivePreferences>();
vi.mock("../../lib/useDrivePreferences", () => ({ useDrivePreferences: () => prefsMock() }));

import DriveFolderAccess from "./DriveFolderAccess";

const FOLDER = "https://drive.google.com/drive/folders/X";

function prefs(overrides: Partial<DrivePreferences> = {}): DrivePreferences {
  return {
    status: "ready",
    folderUrl: FOLDER,
    tutorialDismissed: false,
    saveFolderUrl: vi.fn(),
    dismissTutorial: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe("DriveFolderAccess", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isMobileMock.mockReturnValue(false);
  });

  it.each(["guest", "loading", "error"] as const)("renders nothing when status is %s", (status) => {
    prefsMock.mockReturnValue(prefs({ status }));

    const { container } = render(<DriveFolderAccess />);

    expect(container).toBeEmptyDOMElement();
  });

  it("asks to configure when there is no folder", async () => {
    prefsMock.mockReturnValue(prefs({ folderUrl: null }));
    render(<DriveFolderAccess />);

    await userEvent.click(screen.getByRole("button", { name: "Configura tu carpeta de Drive" }));

    expect(navigateMock).toHaveBeenCalledWith("/profile");
  });

  it("first time opens the tutorial with the folder link", async () => {
    prefsMock.mockReturnValue(prefs());
    render(<DriveFolderAccess />);

    await userEvent.click(screen.getByRole("button", { name: "Ir a mi carpeta de Drive" }));

    expect(await screen.findByText("Guarda el archivo en tu carpeta")).toBeInTheDocument();
    expect(screen.getByRole("img")).toHaveAttribute("src", "/drive-tutorial.gif");
    const open = screen.getByRole("link", { name: /Abrir mi carpeta/ });
    expect(open).toHaveAttribute("href", FOLDER);
    expect(open).toHaveAttribute("target", "_blank");
    expect(open).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("dismissing calls dismissTutorial", async () => {
    const p = prefs();
    prefsMock.mockReturnValue(p);
    render(<DriveFolderAccess />);
    await userEvent.click(screen.getByRole("button", { name: "Ir a mi carpeta de Drive" }));

    await userEvent.click(await screen.findByRole("checkbox", { name: "No volver a mostrar" }));

    expect(p.dismissTutorial).toHaveBeenCalledTimes(1);
  });

  it("after dismissing the main button links straight to Drive", () => {
    prefsMock.mockReturnValue(prefs({ tutorialDismissed: true }));
    render(<DriveFolderAccess />);

    const link = screen.getByRole("link", { name: /Ir a mi carpeta de Drive/ });

    expect(link).toHaveAttribute("href", FOLDER);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("question button always reopens the tutorial", async () => {
    prefsMock.mockReturnValue(prefs({ tutorialDismissed: true }));
    render(<DriveFolderAccess />);

    await userEvent.click(screen.getByRole("button", { name: "¿Cómo guardo el archivo en Drive?" }));

    expect(await screen.findByText("Guarda el archivo en tu carpeta")).toBeInTheDocument();
  });

  it("uses a bottom sheet on mobile", async () => {
    isMobileMock.mockReturnValue(true);
    prefsMock.mockReturnValue(prefs());
    render(<DriveFolderAccess />);

    await userEvent.click(screen.getByRole("button", { name: "Ir a mi carpeta de Drive" }));

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Guarda el archivo en tu carpeta");
  });
});
