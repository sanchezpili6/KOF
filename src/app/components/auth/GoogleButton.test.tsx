import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import GoogleButton from "./GoogleButton";

describe("GoogleButton", () => {
  beforeEach(() => {
    (window as any).google = {
      accounts: {
        id: {
          initialize: vi.fn(),
          renderButton: vi.fn(),
        },
      },
    };
  });

  it("initializes Google Identity Services and renders the button", () => {
    render(<GoogleButton onCredential={vi.fn()} />);

    expect((window as any).google.accounts.id.initialize).toHaveBeenCalledWith(
      expect.objectContaining({ client_id: expect.any(String) })
    );
    expect((window as any).google.accounts.id.renderButton).toHaveBeenCalled();
  });

  it("calls onCredential with the token when Google responds", () => {
    const onCredential = vi.fn();
    render(<GoogleButton onCredential={onCredential} />);

    const initializeCall = (window as any).google.accounts.id.initialize.mock.calls[0][0];
    initializeCall.callback({ credential: "fake-id-token" });

    expect(onCredential).toHaveBeenCalledWith("fake-id-token");
  });
});
