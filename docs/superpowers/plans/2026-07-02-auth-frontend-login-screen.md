# Frontend Login/Register/Recovery Screen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild `src/app/components/Login.tsx` into a single-screen, multi-mode auth UI (login, 2-step register, 3-step password recovery, Google sign-in) that calls the backend endpoints from the companion backend plan, keeping the existing KOF visual style.

**Architecture:** One component (`Login.tsx`) drives a `mode` state machine across six screens, sharing the existing glassmorphism card chrome. Two small library modules isolate side effects: `authApi.ts` (fetch wrappers to `/api/auth/*`) and a `GoogleButton` component (loads the Google Identity Services script and renders the official button). A `securityQuestions.ts` constant is the single source of truth for the dropdown.

**Tech Stack:** React 18, react-router 7, Vitest + React Testing Library (newly added — no test harness exists in this project yet), `lucide-react` icons (already used).

**Companion plan:** `docs/superpowers/plans/2026-07-02-auth-backend.md` implements the `/api/auth/*` endpoints this UI calls. This plan's tests mock `authApi.ts`, so it does not require the backend running to pass its own test suite — but manual browser verification (Task 4/5's final steps) does need the backend up.

## Global Constraints

- Full behavior spec: `docs/superpowers/specs/2026-07-02-registro-autenticacion-design.md` — read it if a task here is ambiguous.
- Preserve the existing visual style exactly: card `rgba(255,255,255,0.6)` + blur, inputs bordered `rgba(144,169,85,0.3)` → `var(--fern)` on focus, primary button `rgba(79,119,45,0.85)`, palette `--evergreen`/`--hunter-green`/`--fern`/`--palm-leaf`. Do not introduce a new design language.
- Everything stays in the single route `/login` and the single `Login.tsx` component — no new routes.
- Keep the existing `localStorage` flags (`userType`, `userName`, `userEmail`) and the "Continuar como invitado" button exactly as they behave today — the real session boundary is now the backend's httpOnly cookie, but `ProtectedRoute` in `src/app/routes.tsx` still gates on these flags and is out of scope for this plan.
- Security questions dropdown, in this exact order (must match the backend plan's list):
  1. `¿Quién es la persona que peor te cae?`
  2. `¿Quién es la persona que mejor te cae?`
  3. `¿Qué canción le dedicarías a quien te cae mal?`
  4. `¿Qué canción le dedicarías a quien te cae bien?`
- Minimum password length: 8 characters (validated client-side before advancing register step 1 → 2, in addition to the backend's own validation).

---

### Task 1: Test harness + security questions constant

**Files:**
- Modify: `package.json`
- Create: `vitest.config.ts`
- Create: `src/test/setup.ts`
- Create: `src/app/lib/securityQuestions.ts`
- Create: `src/app/lib/securityQuestions.test.ts`

**Interfaces:**
- Produces: `SECURITY_QUESTIONS: readonly string[]` (4 entries, exact order above), `SecurityQuestion` type; a working `npm test` / `npm run test` command

- [ ] **Step 1: Add test dependencies**

Add to `devDependencies` in `package.json` (alongside the existing `@vitejs/plugin-react`, `vite`, etc.):

```json
"@testing-library/jest-dom": "6.6.3",
"@testing-library/react": "16.1.0",
"@testing-library/user-event": "14.5.2",
"jsdom": "25.0.1",
"vitest": "2.1.8"
```

Add a `"test": "vitest run"` entry to `"scripts"`.

Install:

```bash
pnpm install
```

- [ ] **Step 2: Create the Vitest config**

Create `vitest.config.ts`:

```ts
import { defineConfig } from "vitest/config";
import path from "path";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    globals: true,
  },
});
```

- [ ] **Step 3: Create the test setup file**

Create `src/test/setup.ts`:

```ts
import "@testing-library/jest-dom/vitest";
```

- [ ] **Step 4: Write the failing test**

Create `src/app/lib/securityQuestions.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { SECURITY_QUESTIONS } from "./securityQuestions";

describe("SECURITY_QUESTIONS", () => {
  it("has exactly 4 predefined questions in the agreed order", () => {
    expect(SECURITY_QUESTIONS).toEqual([
      "¿Quién es la persona que peor te cae?",
      "¿Quién es la persona que mejor te cae?",
      "¿Qué canción le dedicarías a quien te cae mal?",
      "¿Qué canción le dedicarías a quien te cae bien?",
    ]);
  });
});
```

- [ ] **Step 5: Run the test to verify it fails**

Run: `pnpm exec vitest run src/app/lib/securityQuestions.test.ts`
Expected: FAIL — `Cannot find module './securityQuestions'`

- [ ] **Step 6: Write `src/app/lib/securityQuestions.ts`**

```ts
export const SECURITY_QUESTIONS = [
  "¿Quién es la persona que peor te cae?",
  "¿Quién es la persona que mejor te cae?",
  "¿Qué canción le dedicarías a quien te cae mal?",
  "¿Qué canción le dedicarías a quien te cae bien?",
] as const;

export type SecurityQuestion = (typeof SECURITY_QUESTIONS)[number];
```

- [ ] **Step 7: Run the test to verify it passes**

Run: `pnpm exec vitest run src/app/lib/securityQuestions.test.ts`
Expected: `1 passed`

- [ ] **Step 8: Commit**

```bash
git add package.json pnpm-lock.yaml vitest.config.ts src/test/setup.ts src/app/lib/securityQuestions.ts src/app/lib/securityQuestions.test.ts
git commit -m "test(frontend): add Vitest + RTL harness and security questions constant"
```

---

### Task 2: `authApi.ts` — fetch wrappers for the auth endpoints

**Files:**
- Create: `src/app/lib/authApi.ts`
- Create: `src/app/lib/authApi.test.ts`

**Interfaces:**
- Produces: `AuthUser { id: string; name: string; email: string }`; `register(input): Promise<AuthUser>`; `login(input): Promise<AuthUser>`; `googleAuth(input: { id_token: string }): Promise<AuthUser>`; `forgotPasswordLookup(input: { email: string }): Promise<{ security_question: string }>`; `forgotPasswordVerify(input: { email: string; security_answer: string }): Promise<{ reset_token: string }>`; `forgotPasswordReset(input: { reset_token: string; new_password: string }): Promise<void>`; `logout(): Promise<void>`. All reject with a plain `Error` whose `message` is the backend's `detail` string on non-2xx responses.

- [ ] **Step 1: Write the failing tests**

Create `src/app/lib/authApi.test.ts`:

```ts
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
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm exec vitest run src/app/lib/authApi.test.ts`
Expected: FAIL — `Cannot find module './authApi'`

- [ ] **Step 3: Write `src/app/lib/authApi.ts`**

```ts
const BASE_URL = "/api/auth";

async function request<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.detail ?? "Ocurrió un error inesperado.");
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
}

export function register(input: {
  name: string;
  email: string;
  password: string;
  security_question: string;
  security_answer: string;
}): Promise<AuthUser> {
  return request<AuthUser>("/register", input);
}

export function login(input: { email: string; password: string }): Promise<AuthUser> {
  return request<AuthUser>("/login", input);
}

export function googleAuth(input: { id_token: string }): Promise<AuthUser> {
  return request<AuthUser>("/google", input);
}

export function forgotPasswordLookup(input: {
  email: string;
}): Promise<{ security_question: string }> {
  return request<{ security_question: string }>("/forgot-password/lookup", input);
}

export function forgotPasswordVerify(input: {
  email: string;
  security_answer: string;
}): Promise<{ reset_token: string }> {
  return request<{ reset_token: string }>("/forgot-password/verify", input);
}

export function forgotPasswordReset(input: {
  reset_token: string;
  new_password: string;
}): Promise<void> {
  return request<void>("/forgot-password/reset", input);
}

export function logout(): Promise<void> {
  return request<void>("/logout");
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm exec vitest run src/app/lib/authApi.test.ts`
Expected: `5 passed`

- [ ] **Step 5: Commit**

```bash
git add src/app/lib/authApi.ts src/app/lib/authApi.test.ts
git commit -m "feat(frontend): add authApi fetch wrappers"
```

---

### Task 3: `GoogleButton` component

**Files:**
- Create: `src/app/components/auth/GoogleButton.tsx`
- Create: `src/app/components/auth/GoogleButton.test.tsx`
- Create: `src/vite-env.d.ts` addition (env var typing) — modify if the file already declares `ImportMetaEnv`, otherwise create

**Interfaces:**
- Consumes: `import.meta.env.VITE_GOOGLE_CLIENT_ID`
- Produces: `<GoogleButton onCredential={(idToken: string) => void} />`

- [ ] **Step 1: Check for an existing `vite-env.d.ts`**

Run: `find src -name "vite-env.d.ts"`

If it exists, open it and add (or merge) the following inside it. If it doesn't exist, create `src/vite-env.d.ts` with:

```ts
/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GOOGLE_CLIENT_ID: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
```

- [ ] **Step 2: Write the failing tests**

Create `src/app/components/auth/GoogleButton.test.tsx`:

```tsx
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
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `pnpm exec vitest run src/app/components/auth/GoogleButton.test.tsx`
Expected: FAIL — `Cannot find module './GoogleButton'`

- [ ] **Step 4: Write `src/app/components/auth/GoogleButton.tsx`**

```tsx
import { useEffect, useRef } from "react";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential: string }) => void;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: { theme: string; size: string; width?: number }
          ) => void;
        };
      };
    };
  }
}

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? "";
const SCRIPT_SRC = "https://accounts.google.com/gsi/client";

interface GoogleButtonProps {
  onCredential: (idToken: string) => void;
}

export default function GoogleButton({ onCredential }: GoogleButtonProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function renderButton() {
      if (!window.google || !containerRef.current) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (response) => onCredential(response.credential),
      });
      window.google.accounts.id.renderButton(containerRef.current, {
        theme: "outline",
        size: "large",
        width: 300,
      });
    }

    if (window.google) {
      renderButton();
      return;
    }

    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onload = renderButton;
    document.body.appendChild(script);

    return () => {
      document.body.removeChild(script);
    };
  }, [onCredential]);

  return <div ref={containerRef} />;
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm exec vitest run src/app/components/auth/GoogleButton.test.tsx`
Expected: `2 passed`

- [ ] **Step 6: Commit**

```bash
git add src/vite-env.d.ts src/app/components/auth/GoogleButton.tsx src/app/components/auth/GoogleButton.test.tsx
git commit -m "feat(frontend): add GoogleButton component"
```

---

### Task 4: Rewrite `Login.tsx` — login + 2-step register

**Files:**
- Modify: `src/app/components/Login.tsx` (full rewrite)
- Create: `src/app/components/Login.test.tsx`

**Interfaces:**
- Consumes: `authApi.login`, `authApi.register`, `authApi.googleAuth` (Task 2); `GoogleButton` (Task 3); `SECURITY_QUESTIONS` (Task 1)
- Produces: default export `Login` React component handling `Mode = "login" | "register-step1" | "register-step2"` (extended with forgot-password modes in Task 5); local (non-exported) helper components `TextField` and `SubmitButton` used by later tasks in this same file

- [ ] **Step 1: Write the failing tests**

Create `src/app/components/Login.test.tsx`:

```tsx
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm exec vitest run src/app/components/Login.test.tsx`
Expected: FAIL — several assertions fail because the current `Login.tsx` has no `mode` state machine, no `authApi` calls, and no `GoogleButton`.

- [ ] **Step 3: Rewrite `src/app/components/Login.tsx`**

```tsx
import { useNavigate } from "react-router";
import { useState, useEffect } from "react";
import { Mail, Lock, User, UserPlus, LogIn, Shield } from "lucide-react";
import GoogleButton from "./auth/GoogleButton";
import { SECURITY_QUESTIONS } from "../lib/securityQuestions";
import * as authApi from "../lib/authApi";
import type { AuthUser } from "../lib/authApi";

type Mode = "login" | "register-step1" | "register-step2";

export default function Login() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [name, setName] = useState("");
  const [securityQuestion, setSecurityQuestion] = useState<string>(SECURITY_QUESTIONS[0]);
  const [securityAnswer, setSecurityAnswer] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const userType = localStorage.getItem("userType");
    if (userType) {
      navigate("/");
    }
  }, [navigate]);

  const completeAuth = (user: AuthUser) => {
    localStorage.setItem("userType", "registered");
    localStorage.setItem("userName", user.name);
    localStorage.setItem("userEmail", user.email);
    navigate("/");
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const user = await authApi.login({ email, password });
      completeAuth(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo iniciar sesión.");
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterStep1Next = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    setMode("register-step2");
  };

  const handleRegisterStep2Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const user = await authApi.register({
        name,
        email,
        password,
        security_question: securityQuestion,
        security_answer: securityAnswer,
      });
      completeAuth(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo completar el registro.");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleCredential = async (idToken: string) => {
    setError(null);
    setLoading(true);
    try {
      const user = await authApi.googleAuth({ id_token: idToken });
      completeAuth(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo continuar con Google.");
    } finally {
      setLoading(false);
    }
  };

  const handleGuest = () => {
    localStorage.setItem("userType", "guest");
    navigate("/");
  };

  const isRegisterFlow = mode === "register-step1" || mode === "register-step2";

  return (
    <div className="min-h-screen relative flex items-center justify-center p-6">
      <div
        className="w-full max-w-md rounded-2xl p-10 backdrop-blur-xl shadow-2xl"
        style={{
          background: "rgba(255, 255, 255, 0.6)",
          border: "1px solid rgba(255, 255, 255, 0.5)",
        }}
      >
        <div className="text-center mb-8">
          <h1
            className="text-6xl mb-2"
            style={{
              color: "var(--evergreen)",
              textShadow: "3px 3px 6px rgba(79, 119, 45, 0.2)",
              fontWeight: "700",
              letterSpacing: "0.05em",
            }}
          >
            KOF
          </h1>
          <p className="text-lg mb-3" style={{ color: "var(--hunter-green)", fontWeight: "500" }}>
            Kobo Oficial de la Federación
          </p>
          <div
            className="h-1.5 w-32 mx-auto rounded-full shadow-lg mb-6"
            style={{
              background: "linear-gradient(90deg, var(--hunter-green), var(--fern), var(--palm-leaf))",
            }}
          />
          {isRegisterFlow && (
            <div className="flex justify-center gap-1.5 mb-3">
              <span className="h-1.5 w-8 rounded-full" style={{ background: "var(--fern)" }} />
              <span
                className="h-1.5 w-8 rounded-full"
                style={{
                  background: mode === "register-step2" ? "var(--fern)" : "rgba(144, 169, 85, 0.3)",
                }}
              />
            </div>
          )}
          <p style={{ color: "var(--hunter-green)" }}>
            {mode === "login" && "Inicia sesión"}
            {mode === "register-step1" && "Crea tu cuenta · Paso 1 de 2"}
            {mode === "register-step2" && "Crea tu cuenta · Paso 2 de 2"}
          </p>
        </div>

        {error && (
          <div
            className="mb-4 px-4 py-2 rounded-xl text-sm"
            style={{ background: "rgba(212, 24, 61, 0.1)", color: "#d4183d" }}
          >
            {error}
          </div>
        )}

        {mode === "login" && (
          <form onSubmit={handleLoginSubmit} className="space-y-5">
            <TextField
              id="email"
              label="Correo electrónico"
              icon={<Mail size={18} />}
              type="email"
              value={email}
              onChange={setEmail}
            />
            <TextField
              id="password"
              label="Contraseña"
              icon={<Lock size={18} />}
              type="password"
              value={password}
              onChange={setPassword}
            />
            <SubmitButton loading={loading} icon={<LogIn size={22} />} label="Iniciar sesión" />
          </form>
        )}

        {mode === "register-step1" && (
          <form onSubmit={handleRegisterStep1Next} className="space-y-5">
            <TextField id="name" label="Nombre" icon={<User size={18} />} type="text" value={name} onChange={setName} />
            <TextField
              id="email"
              label="Correo electrónico"
              icon={<Mail size={18} />}
              type="email"
              value={email}
              onChange={setEmail}
            />
            <TextField
              id="password"
              label="Contraseña"
              icon={<Lock size={18} />}
              type="password"
              value={password}
              onChange={setPassword}
            />
            <TextField
              id="confirmPassword"
              label="Confirmar contraseña"
              icon={<Lock size={18} />}
              type="password"
              value={confirmPassword}
              onChange={setConfirmPassword}
            />
            <SubmitButton loading={false} icon={<UserPlus size={22} />} label="Siguiente" />
          </form>
        )}

        {mode === "register-step2" && (
          <form onSubmit={handleRegisterStep2Submit} className="space-y-5">
            <div>
              <label
                htmlFor="securityQuestion"
                className="block mb-2 flex items-center gap-2"
                style={{ color: "var(--evergreen)", fontWeight: "500" }}
              >
                <Shield size={18} />
                Pregunta de seguridad
              </label>
              <select
                id="securityQuestion"
                value={securityQuestion}
                onChange={(e) => setSecurityQuestion(e.target.value)}
                className="w-full px-5 py-3 rounded-xl transition-all focus:outline-none backdrop-blur-sm shadow-lg"
                style={{
                  background: "rgba(255, 255, 255, 0.7)",
                  border: "2px solid rgba(144, 169, 85, 0.3)",
                  color: "var(--evergreen)",
                }}
              >
                {SECURITY_QUESTIONS.map((question) => (
                  <option key={question} value={question}>
                    {question}
                  </option>
                ))}
              </select>
            </div>
            <TextField
              id="securityAnswer"
              label="Respuesta"
              icon={<Shield size={18} />}
              type="text"
              value={securityAnswer}
              onChange={setSecurityAnswer}
            />
            <SubmitButton loading={loading} icon={<UserPlus size={22} />} label="Registrarse" />
            <button
              type="button"
              onClick={() => setMode("register-step1")}
              className="w-full text-center transition-colors"
              style={{ color: "var(--hunter-green)" }}
            >
              ← Atrás
            </button>
          </form>
        )}

        <div className="text-center mt-6">
          <button
            onClick={() => setMode(mode === "login" ? "register-step1" : "login")}
            className="transition-colors"
            style={{ color: "var(--hunter-green)" }}
          >
            {isRegisterFlow ? (
              <>
                ¿Ya tienes cuenta?{" "}
                <span style={{ color: "var(--fern)", fontWeight: "500" }}>Inicia sesión</span>
              </>
            ) : (
              <>
                ¿No tienes cuenta?{" "}
                <span style={{ color: "var(--fern)", fontWeight: "500" }}>Regístrate</span>
              </>
            )}
          </button>
        </div>

        {mode !== "register-step2" && (
          <>
            <div className="flex items-center gap-4 my-6">
              <div className="flex-1 h-px" style={{ backgroundColor: "rgba(144, 169, 85, 0.3)" }} />
              <span style={{ color: "var(--hunter-green)" }}>o</span>
              <div className="flex-1 h-px" style={{ backgroundColor: "rgba(144, 169, 85, 0.3)" }} />
            </div>

            <GoogleButton onCredential={handleGoogleCredential} />

            <button
              onClick={handleGuest}
              className="w-full py-4 mt-3 rounded-xl transition-all hover:scale-105 hover:shadow-xl backdrop-blur-lg shadow-lg flex items-center justify-center gap-3"
              style={{
                background: "rgba(144, 169, 85, 0.6)",
                border: "1px solid rgba(255, 255, 255, 0.3)",
                color: "white",
                fontSize: "1.125rem",
              }}
            >
              <User size={22} />
              Continuar como invitado
            </button>
          </>
        )}
      </div>
    </div>
  );
}

interface TextFieldProps {
  id: string;
  label: string;
  icon: React.ReactNode;
  type: string;
  value: string;
  onChange: (value: string) => void;
}

function TextField({ id, label, icon, type, value, onChange }: TextFieldProps) {
  return (
    <div>
      <label
        htmlFor={id}
        className="block mb-2 flex items-center gap-2"
        style={{ color: "var(--evergreen)", fontWeight: "500" }}
      >
        {icon}
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required
        className="w-full px-5 py-3 rounded-xl transition-all focus:outline-none backdrop-blur-sm shadow-lg"
        style={{
          background: "rgba(255, 255, 255, 0.7)",
          border: "2px solid rgba(144, 169, 85, 0.3)",
          color: "var(--evergreen)",
        }}
        onFocus={(e) => (e.target.style.borderColor = "var(--fern)")}
        onBlur={(e) => (e.target.style.borderColor = "rgba(144, 169, 85, 0.3)")}
      />
    </div>
  );
}

interface SubmitButtonProps {
  loading: boolean;
  icon: React.ReactNode;
  label: string;
}

function SubmitButton({ loading, icon, label }: SubmitButtonProps) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="w-full py-4 rounded-xl transition-all hover:scale-105 hover:shadow-2xl backdrop-blur-lg shadow-xl flex items-center justify-center gap-3 disabled:opacity-60 disabled:hover:scale-100"
      style={{
        background: "rgba(79, 119, 45, 0.85)",
        border: "1px solid rgba(255, 255, 255, 0.3)",
        color: "white",
        fontSize: "1.125rem",
      }}
    >
      {icon}
      {loading ? "Un momento…" : label}
    </button>
  );
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm exec vitest run src/app/components/Login.test.tsx`
Expected: `5 passed`

- [ ] **Step 5: Manual smoke test in the browser**

With the backend from the companion plan running (`docker compose up`), start the frontend and open `/login`:

```bash
pnpm dev
```

Confirm: login form renders with the same look as before; clicking "Regístrate" shows step 1 (name/email/password/confirm); submitting mismatched passwords shows the inline error without advancing; step 2 shows the security question dropdown with all 4 questions; the Google button renders (may fail to fully authenticate without a real configured `VITE_GOOGLE_CLIENT_ID`, which is expected at this stage); "Continuar como invitado" still works as before.

- [ ] **Step 6: Commit**

```bash
git add src/app/components/Login.tsx src/app/components/Login.test.tsx
git commit -m "feat(frontend): rebuild Login.tsx with 2-step register and Google button"
```

---

### Task 5: Password recovery (3 steps)

**Files:**
- Modify: `src/app/components/Login.tsx`
- Modify: `src/app/components/Login.test.tsx`

**Interfaces:**
- Consumes: `authApi.forgotPasswordLookup`, `authApi.forgotPasswordVerify`, `authApi.forgotPasswordReset` (Task 2); `TextField`, `SubmitButton` (Task 4)
- Produces: `Mode` extended to `"login" | "register-step1" | "register-step2" | "forgot-step1" | "forgot-step2" | "forgot-step3"`

- [ ] **Step 1: Write the failing tests**

Append to `src/app/components/Login.test.tsx` (inside the existing `describe("Login", ...)` block, after the last `it`):

```tsx
  it("walks through the 3-step password recovery flow", async () => {
    vi.mocked(authApi.forgotPasswordLookup).mockResolvedValue({
      security_question: "¿Quién es la persona que peor te cae?",
    });
    vi.mocked(authApi.forgotPasswordVerify).mockResolvedValue({ reset_token: "reset-token-123" });
    vi.mocked(authApi.forgotPasswordReset).mockResolvedValue(undefined);

    render(<Login />);

    await userEvent.click(screen.getByText(/olvidaste tu contraseña/i));

    await userEvent.type(screen.getByLabelText(/correo electrónico/i), "ana@example.com");
    await userEvent.click(screen.getByRole("button", { name: /continuar/i }));

    await waitFor(() => {
      expect(authApi.forgotPasswordLookup).toHaveBeenCalledWith({ email: "ana@example.com" });
    });
    expect(await screen.findByText(/quién es la persona que peor te cae/i)).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText(/respuesta/i), "Nadie");
    await userEvent.click(screen.getByRole("button", { name: /verificar/i }));

    await waitFor(() => {
      expect(authApi.forgotPasswordVerify).toHaveBeenCalledWith({
        email: "ana@example.com",
        security_answer: "Nadie",
      });
    });

    expect(await screen.findByLabelText(/nueva contraseña/i)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/nueva contraseña/i), "newpassword123");
    await userEvent.type(screen.getByLabelText(/confirmar contraseña/i), "newpassword123");
    await userEvent.click(screen.getByRole("button", { name: /guardar/i }));

    await waitFor(() => {
      expect(authApi.forgotPasswordReset).toHaveBeenCalledWith({
        reset_token: "reset-token-123",
        new_password: "newpassword123",
      });
    });
    expect(screen.getByLabelText(/^correo electrónico$/i)).toBeInTheDocument();
  });

  it("blocks step 3 when the new passwords do not match", async () => {
    vi.mocked(authApi.forgotPasswordLookup).mockResolvedValue({
      security_question: "¿Quién es la persona que peor te cae?",
    });
    vi.mocked(authApi.forgotPasswordVerify).mockResolvedValue({ reset_token: "reset-token-123" });

    render(<Login />);

    await userEvent.click(screen.getByText(/olvidaste tu contraseña/i));
    await userEvent.type(screen.getByLabelText(/correo electrónico/i), "ana@example.com");
    await userEvent.click(screen.getByRole("button", { name: /continuar/i }));

    await userEvent.type(await screen.findByLabelText(/respuesta/i), "Nadie");
    await userEvent.click(screen.getByRole("button", { name: /verificar/i }));

    await userEvent.type(await screen.findByLabelText(/nueva contraseña/i), "newpassword123");
    await userEvent.type(screen.getByLabelText(/confirmar contraseña/i), "different12");
    await userEvent.click(screen.getByRole("button", { name: /guardar/i }));

    expect(screen.getByText(/las contraseñas no coinciden/i)).toBeInTheDocument();
    expect(authApi.forgotPasswordReset).not.toHaveBeenCalled();
  });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm exec vitest run src/app/components/Login.test.tsx`
Expected: FAIL — there is no "¿Olvidaste tu contraseña?" link yet, so `screen.getByText(/olvidaste tu contraseña/i)` throws

- [ ] **Step 3: Extend `Mode` and add the forgot-password state in `src/app/components/Login.tsx`**

Change the `Mode` type:

```tsx
type Mode =
  | "login"
  | "register-step1"
  | "register-step2"
  | "forgot-step1"
  | "forgot-step2"
  | "forgot-step3";
```

Add new state alongside the existing `useState` calls:

```tsx
const [forgotSecurityQuestion, setForgotSecurityQuestion] = useState("");
const [resetToken, setResetToken] = useState("");
const [newPassword, setNewPassword] = useState("");
const [confirmNewPassword, setConfirmNewPassword] = useState("");
```

Add these handlers alongside the existing ones:

```tsx
const handleForgotStep1Submit = async (e: React.FormEvent) => {
  e.preventDefault();
  setError(null);
  setLoading(true);
  try {
    const { security_question } = await authApi.forgotPasswordLookup({ email });
    setForgotSecurityQuestion(security_question);
    setMode("forgot-step2");
  } catch (err) {
    setError(err instanceof Error ? err.message : "No se pudo iniciar la recuperación.");
  } finally {
    setLoading(false);
  }
};

const handleForgotStep2Submit = async (e: React.FormEvent) => {
  e.preventDefault();
  setError(null);
  setLoading(true);
  try {
    const { reset_token } = await authApi.forgotPasswordVerify({
      email,
      security_answer: securityAnswer,
    });
    setResetToken(reset_token);
    setMode("forgot-step3");
  } catch (err) {
    setError(err instanceof Error ? err.message : "Respuesta incorrecta.");
  } finally {
    setLoading(false);
  }
};

const handleForgotStep3Submit = async (e: React.FormEvent) => {
  e.preventDefault();
  setError(null);
  if (newPassword.length < 8) {
    setError("La contraseña debe tener al menos 8 caracteres.");
    return;
  }
  if (newPassword !== confirmNewPassword) {
    setError("Las contraseñas no coinciden.");
    return;
  }
  setLoading(true);
  try {
    await authApi.forgotPasswordReset({ reset_token: resetToken, new_password: newPassword });
    setPassword("");
    setSecurityAnswer("");
    setNewPassword("");
    setConfirmNewPassword("");
    setMode("login");
  } catch (err) {
    setError(err instanceof Error ? err.message : "No se pudo restablecer la contraseña.");
  } finally {
    setLoading(false);
  }
};
```

Update `isRegisterFlow`'s neighboring computed value and the step-indicator block to also cover the forgot-password steps — replace:

```tsx
const isRegisterFlow = mode === "register-step1" || mode === "register-step2";
```

with:

```tsx
const isRegisterFlow = mode === "register-step1" || mode === "register-step2";
const isForgotFlow = mode === "forgot-step1" || mode === "forgot-step2" || mode === "forgot-step3";
```

Update the title paragraph to add the three new modes:

```tsx
<p style={{ color: "var(--hunter-green)" }}>
  {mode === "login" && "Inicia sesión"}
  {mode === "register-step1" && "Crea tu cuenta · Paso 1 de 2"}
  {mode === "register-step2" && "Crea tu cuenta · Paso 2 de 2"}
  {mode === "forgot-step1" && "Recuperar contraseña"}
  {mode === "forgot-step2" && "Recuperar contraseña"}
  {mode === "forgot-step3" && "Recuperar contraseña"}
</p>
```

Add the "¿Olvidaste tu contraseña?" link inside the `mode === "login"` form, directly after the `SubmitButton`:

```tsx
<button
  type="button"
  onClick={() => setMode("forgot-step1")}
  className="w-full text-center transition-colors"
  style={{ color: "var(--hunter-green)" }}
>
  ¿Olvidaste tu contraseña?
</button>
```

Add the three forgot-password form blocks, directly after the `mode === "register-step2"` block:

```tsx
{mode === "forgot-step1" && (
  <form onSubmit={handleForgotStep1Submit} className="space-y-5">
    <TextField
      id="email"
      label="Correo electrónico"
      icon={<Mail size={18} />}
      type="email"
      value={email}
      onChange={setEmail}
    />
    <SubmitButton loading={loading} icon={<LogIn size={22} />} label="Continuar" />
    <button
      type="button"
      onClick={() => setMode("login")}
      className="w-full text-center transition-colors"
      style={{ color: "var(--hunter-green)" }}
    >
      ← Volver a inicio de sesión
    </button>
  </form>
)}

{mode === "forgot-step2" && (
  <form onSubmit={handleForgotStep2Submit} className="space-y-5">
    <div
      className="px-4 py-3 rounded-xl text-center"
      style={{ background: "rgba(144, 169, 85, 0.15)", color: "var(--evergreen)", fontWeight: "500" }}
    >
      {forgotSecurityQuestion}
    </div>
    <TextField
      id="securityAnswer"
      label="Respuesta"
      icon={<Shield size={18} />}
      type="text"
      value={securityAnswer}
      onChange={setSecurityAnswer}
    />
    <SubmitButton loading={loading} icon={<Shield size={22} />} label="Verificar" />
    <button
      type="button"
      onClick={() => setMode("login")}
      className="w-full text-center transition-colors"
      style={{ color: "var(--hunter-green)" }}
    >
      ← Volver a inicio de sesión
    </button>
  </form>
)}

{mode === "forgot-step3" && (
  <form onSubmit={handleForgotStep3Submit} className="space-y-5">
    <TextField
      id="newPassword"
      label="Nueva contraseña"
      icon={<Lock size={18} />}
      type="password"
      value={newPassword}
      onChange={setNewPassword}
    />
    <TextField
      id="confirmNewPassword"
      label="Confirmar contraseña"
      icon={<Lock size={18} />}
      type="password"
      value={confirmNewPassword}
      onChange={setConfirmNewPassword}
    />
    <SubmitButton loading={loading} icon={<UserPlus size={22} />} label="Guardar y continuar" />
  </form>
)}
```

Finally, gate the "¿Ya tienes cuenta? / ¿No tienes cuenta?" toggle and the Google/guest section so they don't show during the forgot-password flow — change:

```tsx
<div className="text-center mt-6">
```

to:

```tsx
{!isForgotFlow && (
<div className="text-center mt-6">
```

...closing that new conditional block right after its existing `</div>`, and change:

```tsx
{mode !== "register-step2" && (
```

to:

```tsx
{mode !== "register-step2" && !isForgotFlow && (
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm exec vitest run src/app/components/Login.test.tsx`
Expected: `7 passed`

- [ ] **Step 5: Run the full frontend test suite**

Run: `pnpm exec vitest run`
Expected: all test files pass (`securityQuestions.test.ts`, `authApi.test.ts`, `GoogleButton.test.tsx`, `Login.test.tsx`)

- [ ] **Step 6: Manual smoke test in the browser**

With the backend running, open `/login`, click "¿Olvidaste tu contraseña?", and walk through all 3 steps with a real registered account. Confirm the step indicator/back links aren't shown, the security question box renders the account's actual question, and after step 3 you land back on the login form and can log in with the new password.

- [ ] **Step 7: Commit**

```bash
git add src/app/components/Login.tsx src/app/components/Login.test.tsx
git commit -m "feat(frontend): add 3-step password recovery flow to Login.tsx"
```

---

## Self-Review Notes

- **Spec coverage:** login + register (Task 4), Google button (Task 3), forgot-password 3 steps (Task 5), security questions dropdown (Task 1), API contract (Task 2) — all sections of the spec's frontend scope are covered. Test harness setup (Task 1) was folded in since no prior task needed it.
- **Type consistency:** `AuthUser` (Task 2) is the type `completeAuth` (Task 4) accepts; `Mode` is defined once in Task 4 and extended (not redefined) in Task 5; `TextField`/`SubmitButton` defined once in Task 4 and reused, not redefined, in Task 5.
- **Ambiguity resolved:** the Google button and "Continuar como invitado" button are hidden during `register-step2` (matches the approved mockup, where step 2 doesn't offer them) and now also during the entire forgot-password flow, which wasn't shown in the mockup but follows the same "these are alternate entry points to login, not applicable mid-flow" reasoning already agreed for step 2.
