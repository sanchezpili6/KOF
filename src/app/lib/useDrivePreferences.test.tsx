import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./authApi");

import * as authApi from "./authApi";
import { useDrivePreferences } from "./useDrivePreferences";

const FOLDER = "https://drive.google.com/drive/folders/X";

function user(overrides: Partial<authApi.AuthUser> = {}): authApi.AuthUser {
  return {
    id: "1",
    name: "Ana",
    email: "ana@example.com",
    drive_folder_url: null,
    drive_tutorial_dismissed: false,
    ...overrides,
  };
}

describe("useDrivePreferences", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("guest never calls the API", () => {
    localStorage.setItem("userType", "guest");

    const { result } = renderHook(() => useDrivePreferences());

    expect(result.current.status).toBe("guest");
    expect(authApi.me).not.toHaveBeenCalled();
  });

  it("loads preferences for registered users", async () => {
    localStorage.setItem("userType", "registered");
    vi.mocked(authApi.me).mockResolvedValue(
      user({ drive_folder_url: FOLDER, drive_tutorial_dismissed: true })
    );

    const { result } = renderHook(() => useDrivePreferences());

    expect(result.current.status).toBe("loading");
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.folderUrl).toBe(FOLDER);
    expect(result.current.tutorialDismissed).toBe(true);
  });

  it("expired session yields error", async () => {
    localStorage.setItem("userType", "registered");
    vi.mocked(authApi.me).mockRejectedValue(new Error("No autenticado."));

    const { result } = renderHook(() => useDrivePreferences());

    await waitFor(() => expect(result.current.status).toBe("error"));
  });

  it("saveFolderUrl updates state and propagates errors", async () => {
    localStorage.setItem("userType", "registered");
    vi.mocked(authApi.me).mockResolvedValue(user());
    const { result } = renderHook(() => useDrivePreferences());
    await waitFor(() => expect(result.current.status).toBe("ready"));

    vi.mocked(authApi.updatePreferences).mockResolvedValueOnce(user({ drive_folder_url: FOLDER }));
    await act(() => result.current.saveFolderUrl(FOLDER));
    expect(authApi.updatePreferences).toHaveBeenCalledWith({ drive_folder_url: FOLDER });
    expect(result.current.folderUrl).toBe(FOLDER);

    vi.mocked(authApi.updatePreferences).mockRejectedValueOnce(new Error("Pega el link…"));
    await act(async () => {
      await expect(result.current.saveFolderUrl("https://example.com")).rejects.toThrow(
        "Pega el link…"
      );
    });
    expect(result.current.folderUrl).toBe(FOLDER);
  });

  it("dismissTutorial reverts on failure", async () => {
    localStorage.setItem("userType", "registered");
    vi.mocked(authApi.me).mockResolvedValue(user({ drive_folder_url: FOLDER }));
    const { result } = renderHook(() => useDrivePreferences());
    await waitFor(() => expect(result.current.status).toBe("ready"));

    vi.mocked(authApi.updatePreferences).mockRejectedValueOnce(new Error("offline"));
    await act(() => result.current.dismissTutorial());

    expect(authApi.updatePreferences).toHaveBeenCalledWith({ drive_tutorial_dismissed: true });
    expect(result.current.tutorialDismissed).toBe(false);
  });
});
