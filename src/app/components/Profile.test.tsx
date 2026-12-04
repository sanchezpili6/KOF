import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const navigateMock = vi.fn();
vi.mock("react-router", () => ({
  useNavigate: () => navigateMock,
}));

vi.mock("../lib/authApi");

const FOLDER = "https://drive.google.com/drive/folders/X";
const saveFolderUrl = vi.fn();
vi.mock("../lib/useDrivePreferences", () => ({
  useDrivePreferences: () => ({
    status: "ready",
    folderUrl: FOLDER,
    tutorialDismissed: false,
    saveFolderUrl,
    dismissTutorial: vi.fn(),
  }),
}));

import * as authApi from "../lib/authApi";
import Profile from "./Profile";

describe("Profile", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    localStorage.setItem("userType", "registered");
    localStorage.setItem("userName", "Ana");
  });

  it("closes the server session on logout", async () => {
    vi.mocked(authApi.logout).mockResolvedValue(undefined);
    render(<Profile />);

    await userEvent.click(screen.getByRole("button", { name: /cerrar sesión/i }));

    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith("/login"));
    expect(authApi.logout).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem("userType")).toBeNull();
  });

  it("still logs out locally if the server call fails", async () => {
    vi.mocked(authApi.logout).mockRejectedValue(new Error("offline"));
    render(<Profile />);

    await userEvent.click(screen.getByRole("button", { name: /cerrar sesión/i }));

    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith("/login"));
    expect(localStorage.getItem("userType")).toBeNull();
  });

  it("shows the saved folder from the server", () => {
    render(<Profile />);

    expect(screen.getByPlaceholderText(/drive\.google\.com/)).toHaveValue(FOLDER);
  });

  it("saves the folder and confirms inline", async () => {
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    saveFolderUrl.mockResolvedValue(undefined);
    render(<Profile />);
    const input = screen.getByPlaceholderText(/drive\.google\.com/);

    await userEvent.clear(input);
    await userEvent.type(input, "https://drive.google.com/drive/folders/NEW");
    await userEvent.click(screen.getByRole("button", { name: /guardar/i }));

    expect(saveFolderUrl).toHaveBeenCalledWith("https://drive.google.com/drive/folders/NEW");
    expect(await screen.findByText("Carpeta guardada.")).toBeInTheDocument();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it("shows the server validation error and keeps the text", async () => {
    saveFolderUrl.mockRejectedValue(new Error("Pega el link de una carpeta de Google Drive (…)."));
    render(<Profile />);
    const input = screen.getByPlaceholderText(/drive\.google\.com/);

    await userEvent.clear(input);
    await userEvent.type(input, "https://example.com");
    await userEvent.click(screen.getByRole("button", { name: /guardar/i }));

    expect(await screen.findByText(/Pega el link de una carpeta de Google Drive/)).toBeInTheDocument();
    expect(input).toHaveValue("https://example.com");
  });

  it("hides automatic deliveries", () => {
    render(<Profile />);

    expect(screen.queryByText("Entrega automática del DOF")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /pausar|reanudar|activar/i })).not.toBeInTheDocument();
  });
});
