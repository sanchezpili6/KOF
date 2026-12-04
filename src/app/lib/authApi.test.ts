import { afterEach, describe, expect, it, vi } from "vitest";
import * as authApi from "./authApi";

function mockFetchOnce(status: number, body: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    })
  );
}

describe("authApi", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("login posts credentials and returns the user", async () => {
    mockFetchOnce(200, { id: "1", name: "Ana", email: "ana@example.com" });

    const user = await authApi.login({ email: "ana@example.com", password: "supersecret123" });

    expect(user).toEqual({ id: "1", name: "Ana", email: "ana@example.com" });
    expect(fetch).toHaveBeenCalledWith(
      "/api/auth/login",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        body: JSON.stringify({ email: "ana@example.com", password: "supersecret123" }),
      })
    );
  });

  it("register posts the full payload including the security question", async () => {
    mockFetchOnce(201, { id: "2", name: "Beto", email: "beto@example.com" });

    const user = await authApi.register({
      name: "Beto",
      email: "beto@example.com",
      password: "supersecret123",
      security_question: "¿Quién es la persona que peor te cae?",
      security_answer: "Nadie",
    });

    expect(user.email).toBe("beto@example.com");
  });

  it("rejects with the backend's error detail on failure", async () => {
    mockFetchOnce(401, { detail: "Correo o contraseña incorrectos." });

    await expect(
      authApi.login({ email: "ana@example.com", password: "wrong" })
    ).rejects.toThrow("Correo o contraseña incorrectos.");
  });

  it("forgotPasswordLookup returns the security question", async () => {
    mockFetchOnce(200, { security_question: "¿Quién es la persona que peor te cae?" });

    const result = await authApi.forgotPasswordLookup({ email: "ana@example.com" });

    expect(result.security_question).toBe("¿Quién es la persona que peor te cae?");
  });

  it("resolves to undefined for 204 responses", async () => {
    mockFetchOnce(204, null);

    const result = await authApi.logout();

    expect(result).toBeUndefined();
  });
  it("me performs a GET with credentials", async () => {
    const user = {
      id: "1",
      name: "Ana",
      email: "ana@example.com",
      drive_folder_url: null,
      drive_tutorial_dismissed: false,
    };
    mockFetchOnce(200, user);

    const result = await authApi.me();

    expect(fetch).toHaveBeenCalledWith(
      "/api/auth/me",
      expect.objectContaining({ method: "GET", credentials: "include" })
    );
    expect(result).toEqual(user);
  });

  it("updatePreferences sends a PATCH with the body", async () => {
    mockFetchOnce(200, { id: "1" });

    await authApi.updatePreferences({ drive_folder_url: "https://drive.google.com/drive/folders/X" });

    expect(fetch).toHaveBeenCalledWith(
      "/api/auth/me/preferences",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ drive_folder_url: "https://drive.google.com/drive/folders/X" }),
      })
    );
  });

  it("updatePreferences surfaces the validation message", async () => {
    mockFetchOnce(422, {
      detail: [
        {
          msg: "Value error, Pega el link de una carpeta de Google Drive (https://drive.google.com/drive/folders/...).",
        },
      ],
    });

    await expect(
      authApi.updatePreferences({ drive_folder_url: "https://example.com" })
    ).rejects.toThrow(/^Pega el link de una carpeta de Google Drive/);
  });
});
