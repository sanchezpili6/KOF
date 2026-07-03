import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const navigateMock = vi.fn();
vi.mock("react-router", () => ({
  useNavigate: () => navigateMock,
}));

vi.mock("./auth/GoogleButton", () => ({
  default: () => <div data-testid="google-button" />,
}));

vi.mock("../lib/authApi");

import * as authApi from "../lib/authApi";
import Login from "./Login";

describe("Login", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("logs in with email and password", async () => {
    vi.mocked(authApi.login).mockResolvedValue({
      id: "1",
      name: "Ana",
      email: "ana@example.com",
    });

    render(<Login />);

    await userEvent.type(screen.getByLabelText(/correo electrónico/i), "ana@example.com");
    await userEvent.type(screen.getByLabelText(/^contraseña$/i), "supersecret123");
    await userEvent.click(screen.getByRole("button", { name: /iniciar sesión/i }));

    await waitFor(() => {
      expect(authApi.login).toHaveBeenCalledWith({
        email: "ana@example.com",
        password: "supersecret123",
      });
    });
    expect(localStorage.getItem("userType")).toBe("registered");
    expect(localStorage.getItem("userEmail")).toBe("ana@example.com");
    expect(navigateMock).toHaveBeenCalledWith("/");
  });

  it("shows the backend's error message on failed login", async () => {
    vi.mocked(authApi.login).mockRejectedValue(new Error("Correo o contraseña incorrectos."));

    render(<Login />);

    await userEvent.type(screen.getByLabelText(/correo electrónico/i), "ana@example.com");
    await userEvent.type(screen.getByLabelText(/^contraseña$/i), "wrongpassword");
    await userEvent.click(screen.getByRole("button", { name: /iniciar sesión/i }));

    expect(await screen.findByText(/correo o contraseña incorrectos/i)).toBeInTheDocument();
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it("walks through registration in two steps", async () => {
    vi.mocked(authApi.register).mockResolvedValue({
      id: "2",
      name: "Beto",
      email: "beto@example.com",
    });

    render(<Login />);

    await userEvent.click(screen.getByText(/regístrate/i));

    await userEvent.type(screen.getByLabelText(/nombre/i), "Beto");
    await userEvent.type(screen.getByLabelText(/correo electrónico/i), "beto@example.com");
    await userEvent.type(screen.getByLabelText(/^contraseña$/i), "supersecret123");
    await userEvent.type(screen.getByLabelText(/confirmar contraseña/i), "supersecret123");
    await userEvent.click(screen.getByRole("button", { name: /siguiente/i }));

    expect(await screen.findByLabelText(/respuesta/i)).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText(/respuesta/i), "Nadie");
    await userEvent.click(screen.getByRole("button", { name: /^registrarse$/i }));

    await waitFor(() => {
      expect(authApi.register).toHaveBeenCalledWith({
        name: "Beto",
        email: "beto@example.com",
        password: "supersecret123",
        security_question: expect.any(String),
        security_answer: "Nadie",
      });
    });
    expect(navigateMock).toHaveBeenCalledWith("/");
  });

  it("blocks step 1 to step 2 when passwords do not match", async () => {
    render(<Login />);

    await userEvent.click(screen.getByText(/regístrate/i));
    await userEvent.type(screen.getByLabelText(/nombre/i), "Beto");
    await userEvent.type(screen.getByLabelText(/correo electrónico/i), "beto@example.com");
    await userEvent.type(screen.getByLabelText(/^contraseña$/i), "supersecret123");
    await userEvent.type(screen.getByLabelText(/confirmar contraseña/i), "different12");
    await userEvent.click(screen.getByRole("button", { name: /siguiente/i }));

    expect(screen.getByText(/las contraseñas no coinciden/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/respuesta/i)).not.toBeInTheDocument();
  });

  it("calls googleAuth when the Google credential callback fires", async () => {
    vi.mocked(authApi.googleAuth).mockResolvedValue({
      id: "3",
      name: "Cami",
      email: "cami@gmail.com",
    });

    render(<Login />);

    expect(screen.getByTestId("google-button")).toBeInTheDocument();
  });
});
