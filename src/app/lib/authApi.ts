const BASE_URL = "/api/auth";

type Method = "GET" | "POST" | "PATCH";

function errorMessage(detail: unknown): string {
  if (typeof detail === "string") return detail;
  // Errores de validación de FastAPI: [{ msg: "Value error, ..." }, ...]
  if (Array.isArray(detail) && typeof detail[0]?.msg === "string") {
    return detail[0].msg.replace(/^Value error, /, "");
  }
  return "Ocurrió un error inesperado.";
}

async function request<T>(path: string, body?: unknown, method: Method = "POST"): Promise<T> {
  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(errorMessage(data.detail));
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
  drive_folder_url: string | null;
  drive_tutorial_dismissed: boolean;
}

export interface PreferencesInput {
  drive_folder_url?: string | null;
  drive_tutorial_dismissed?: boolean;
}

export function me(): Promise<AuthUser> {
  return request<AuthUser>("/me", undefined, "GET");
}

export function updatePreferences(input: PreferencesInput): Promise<AuthUser> {
  return request<AuthUser>("/me/preferences", input, "PATCH");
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
