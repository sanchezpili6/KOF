import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const navigateMock = vi.fn();
vi.mock("react-router", () => ({
  useNavigate: () => navigateMock,
}));

vi.mock("../lib/authApi");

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
});
