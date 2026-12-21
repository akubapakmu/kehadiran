import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { EncryptJWT, jwtDecrypt } from "jose";

export const SESSION_COOKIE_NAME = "prima_session";
export const CSRF_COOKIE_NAME = "prima_csrf";
export const CSRF_HEADER_NAME = "x-csrf-token";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 12;

export interface SessionPayload {
  uid: string;
  csrf: string;
}

async function deriveEncryptionKey(secret: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return new Uint8Array(digest);
}

export function generateCsrfToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function constantTimeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const bufA = encoder.encode(a);
  const bufB = encoder.encode(b);
  if (bufA.length !== bufB.length) {
    return false;
  }
  let diff = 0;
  for (let index = 0; index < bufA.length; index++) {
    diff |= (bufA[index] ?? 0) ^ (bufB[index] ?? 0);
  }
  return diff === 0;
}

export async function createSessionToken(
  secret: string,
  staffUid: string,
  csrfToken: string = generateCsrfToken(),
): Promise<{ token: string; csrfToken: string }> {
  const key = await deriveEncryptionKey(secret);
  const token = await new EncryptJWT({ csrf: csrfToken })
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setSubject(staffUid)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .encrypt(key);

  return { token, csrfToken };
}

export async function verifySessionToken(
  secret: string,
  token: string,
): Promise<SessionPayload | null> {
  try {
    const key = await deriveEncryptionKey(secret);
    const { payload } = await jwtDecrypt(token, key, {
      maxTokenAge: `${SESSION_MAX_AGE_SECONDS}s`,
    });

    if (typeof payload.sub !== "string" || !payload.sub || typeof payload.csrf !== "string") {
      return null;
    }

    return { uid: payload.sub, csrf: payload.csrf };
  } catch {
    return null;
  }
}

export function isHttpsRequest(context: Context): boolean {
  const forwardedProto = context.req.header("x-forwarded-proto");
  if (forwardedProto) {
    return forwardedProto.split(",")[0]?.trim() === "https";
  }
  try {
    return new URL(context.req.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function setAuthCookies(context: Context, sessionToken: string, csrfToken: string): void {
  const secure = isHttpsRequest(context);
  setCookie(context, SESSION_COOKIE_NAME, sessionToken, {
    httpOnly: true,
    sameSite: "Lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure,
  });
  setCookie(context, CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    sameSite: "Lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure,
  });
}

export function setCsrfCookie(context: Context, csrfToken: string): void {
  setCookie(context, CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    sameSite: "Lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure: isHttpsRequest(context),
  });
}

export function clearAuthCookies(context: Context): void {
  const secure = isHttpsRequest(context);
  deleteCookie(context, SESSION_COOKIE_NAME, { path: "/", secure, sameSite: "Lax" });
  deleteCookie(context, CSRF_COOKIE_NAME, { path: "/", secure, sameSite: "Lax" });
}

export function getSessionCookie(context: Context): string | undefined {
  return getCookie(context, SESSION_COOKIE_NAME);
}

export function verifySameOriginRequest(context: Context): boolean {
  const secFetchSite = context.req.header("sec-fetch-site");
  if (secFetchSite && secFetchSite.toLowerCase() === "cross-site") {
    return false;
  }

  const originHeader = context.req.header("origin");
  if (!originHeader) {
    return true;
  }

  try {
    const requestOrigin = new URL(originHeader).origin;
    const targetUrl = new URL(context.req.url);
    const forwardedProto = context.req.header("x-forwarded-proto")?.split(",")[0]?.trim();
    const host = context.req.header("host")?.trim();

    if (requestOrigin === targetUrl.origin) {
      return true;
    }

    if (forwardedProto && host && requestOrigin === `${forwardedProto}://${host}`) {
      return true;
    }

    return false;
  } catch {
    return false;
  }
}
