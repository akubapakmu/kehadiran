import type { AppType } from "@worker/index";
import { hc } from "hono/client";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const CSRF_COOKIE_NAME = "prima_csrf";

let memoryCsrfToken: string | null = null;

export function setCsrfToken(token: string | null): void {
  memoryCsrfToken = token;
}

export function readCsrfToken(): string | null {
  if (memoryCsrfToken) {
    return memoryCsrfToken;
  }
  if (typeof document === "undefined") {
    return null;
  }
  const cookies = document.cookie.split(";");
  for (const part of cookies) {
    const trimmed = part.trim();
    if (trimmed.startsWith(`${CSRF_COOKIE_NAME}=`)) {
      return decodeURIComponent(trimmed.slice(CSRF_COOKIE_NAME.length + 1));
    }
  }
  return null;
}

const apiFetch: typeof fetch = async (input, init) => {
  const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  const headers = new Headers(
    init?.headers ?? (input instanceof Request ? input.headers : undefined),
  );

  if (MUTATING_METHODS.has(method)) {
    const csrfToken = readCsrfToken();
    if (csrfToken && !headers.has("x-csrf-token")) {
      headers.set("x-csrf-token", csrfToken);
    }
  }

  return fetch(input, {
    ...init,
    headers,
    credentials: "include",
  });
};

export const apiClient = hc<AppType>("/", { fetch: apiFetch });

export async function readApiErrorMessage(
  response: { json: () => Promise<unknown> },
  fallback: string,
): Promise<string> {
  try {
    const body = (await response.json()) as { message?: string };
    if (body.message && body.message.trim().length > 0) {
      return sanitizeStaffMessage(body.message);
    }
  } catch {
    // Abaikan jika respons error bukan JSON
  }
  return fallback;
}

function sanitizeStaffMessage(message: string): string {
  const lowered = message.toLowerCase();
  if (
    lowered.includes("firestore") ||
    lowered.includes("r2") ||
    lowered.includes("cloudflare") ||
    lowered.includes("worker") ||
    lowered.includes("service account") ||
    lowered.includes("hono")
  ) {
    return "Layanan sekolah sedang tidak bisa dihubungi. Coba lagi sebentar lagi.";
  }
  return message;
}
