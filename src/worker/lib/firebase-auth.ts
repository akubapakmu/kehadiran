import { createRemoteJWKSet, jwtVerify } from "jose";
import { normalizeEmail } from "../../shared/domain.ts";

const GOOGLE_SECURETOKEN_JWKS_URL =
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

let cachedJwks: ReturnType<typeof createRemoteJWKSet> | null = null;

export function clearFirebaseJwksCache(): void {
  cachedJwks = null;
}

function getGoogleSecureTokenJwks() {
  if (!cachedJwks) {
    cachedJwks = createRemoteJWKSet(new URL(GOOGLE_SECURETOKEN_JWKS_URL));
  }
  return cachedJwks;
}

function normalizeEmulatorBase(emulatorHost?: string): string | null {
  if (!emulatorHost) {
    return null;
  }
  const normalized =
    emulatorHost.startsWith("http://") || emulatorHost.startsWith("https://")
      ? emulatorHost.replace(/\/+$/, "")
      : `http://${emulatorHost.replace(/\/+$/, "")}`;
  return `${normalized}/identitytoolkit.googleapis.com`;
}

export function internalStaffAuthEmail(uid: string): string {
  return `${uid}@staff-auth.spensada.internal`;
}

const defaultFetch: typeof fetch = (input, init) => fetch(input, init);

export type PasswordVerifyResult =
  { ok: true } | { ok: false; reason: "invalid_credentials" | "rate_limited" | "upstream_error" };

export async function verifyPasswordWithIdentityToolkit(params: {
  apiKey?: string;
  email: string;
  password: string;
  emulatorHost?: string;
  fetchFn?: typeof fetch;
}): Promise<PasswordVerifyResult> {
  const fetchFn = params.fetchFn ?? defaultFetch;
  const emulatorBase = normalizeEmulatorBase(params.emulatorHost);
  const baseUrl = emulatorBase ?? "https://identitytoolkit.googleapis.com";
  const effectiveKey = params.apiKey || (emulatorBase ? "local-emulator-key" : "");

  if (!effectiveKey) {
    return { ok: false, reason: "upstream_error" };
  }

  let response: Response;
  try {
    response = await fetchFn(
      `${baseUrl}/v1/accounts:signInWithPassword?key=${encodeURIComponent(effectiveKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: params.email,
          password: params.password,
          returnSecureToken: false,
        }),
      },
    );
  } catch {
    return { ok: false, reason: "upstream_error" };
  }

  if (response.ok) {
    return { ok: true };
  }

  try {
    const body = (await response.json()) as { error?: { message?: string } };
    const code = body.error?.message ?? "";
    if (code.includes("TOO_MANY_ATTEMPTS_TRY_LATER")) {
      return { ok: false, reason: "rate_limited" };
    }
    if (
      code.includes("INVALID_PASSWORD") ||
      code.includes("EMAIL_NOT_FOUND") ||
      code.includes("INVALID_LOGIN_CREDENTIALS") ||
      code.includes("USER_DISABLED") ||
      code.includes("INVALID_EMAIL") ||
      response.status === 400
    ) {
      return { ok: false, reason: "invalid_credentials" };
    }
  } catch {
    // Biarkan jatuh ke galat upstream
  }

  return { ok: false, reason: "upstream_error" };
}

export async function upsertIdentityToolkitUser(params: {
  projectId: string;
  accessToken: string;
  uid: string;
  email: string;
  password?: string;
  disabled?: boolean;
  emulatorHost?: string;
  fetchFn?: typeof fetch;
}): Promise<void> {
  const fetchFn = params.fetchFn ?? defaultFetch;
  const emulatorBase = normalizeEmulatorBase(params.emulatorHost);
  const baseUrl = emulatorBase ?? "https://identitytoolkit.googleapis.com";
  const authHeader = `Bearer ${params.accessToken || "owner"}`;

  const updateAccount = async () => {
    const updateBody: Record<string, unknown> = {
      localId: params.uid,
      email: params.email,
      emailVerified: true,
    };
    if (params.password) {
      updateBody.password = params.password;
    }
    if (params.disabled !== undefined) {
      updateBody.disableUser = params.disabled;
    }

    const updateResponse = await fetchFn(
      `${baseUrl}/v1/projects/${params.projectId}/accounts:update`,
      {
        method: "POST",
        headers: {
          Authorization: authHeader,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(updateBody),
      },
    );

    if (!updateResponse.ok) {
      throw new Error(`Gagal memperbarui akun autentikasi staf (HTTP ${updateResponse.status}).`);
    }
  };

  if (!params.password) {
    await updateAccount();
    return;
  }

  const createResponse = await fetchFn(`${baseUrl}/v1/projects/${params.projectId}/accounts`, {
    method: "POST",
    headers: {
      Authorization: authHeader,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      localId: params.uid,
      email: params.email,
      password: params.password,
      emailVerified: true,
      disabled: params.disabled ?? false,
    }),
  });

  if (createResponse.ok) {
    return;
  }

  let errorCode = "";
  try {
    const errJson = (await createResponse.json()) as { error?: { message?: string } };
    errorCode = errJson.error?.message ?? "";
  } catch {
    errorCode = "";
  }

  if (
    createResponse.status === 400 ||
    createResponse.status === 409 ||
    errorCode.includes("DUPLICATE_LOCAL_ID") ||
    errorCode.includes("EMAIL_EXISTS")
  ) {
    await updateAccount();
    return;
  }

  throw new Error(`Gagal membuat akun autentikasi staf (HTTP ${createResponse.status}).`);
}

export interface VerifiedFirebaseIdentity {
  firebaseUid: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
}

/**
 * Memverifikasi Firebase ID Token menggunakan JWKS publik Google via `jose`.
 * Ketika `emulatorHost` dikonfigurasi secara eksplisit (pengembangan lokal),
 * validasi diarahkan ke endpoint `accounts:lookup` emulator lokal.
 */
export async function verifyFirebaseIdToken(params: {
  idToken: string;
  projectId: string;
  apiKey?: string;
  emulatorHost?: string;
  fetchFn?: typeof fetch;
}): Promise<VerifiedFirebaseIdentity | null> {
  const emulatorBase = normalizeEmulatorBase(params.emulatorHost);

  if (emulatorBase) {
    const fetchFn = params.fetchFn ?? defaultFetch;
    const response = await fetchFn(
      `${emulatorBase}/v1/accounts:lookup?key=${encodeURIComponent(params.apiKey || "local-emulator-key")}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: params.idToken }),
      },
    );

    if (!response.ok) {
      return null;
    }

    const body = (await response.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        displayName?: string;
      }>;
    };
    const user = body.users?.[0];
    if (!user?.localId || !user.email) {
      return null;
    }

    return {
      firebaseUid: user.localId,
      email: normalizeEmail(user.email),
      emailVerified: user.emailVerified === true,
      name: user.displayName ?? null,
    };
  }

  try {
    const { payload } = await jwtVerify(params.idToken, getGoogleSecureTokenJwks(), {
      issuer: `https://securetoken.google.com/${params.projectId}`,
      audience: params.projectId,
      algorithms: ["RS256"],
    });

    if (typeof payload.sub !== "string" || !payload.sub || typeof payload.email !== "string") {
      return null;
    }

    return {
      firebaseUid: payload.sub,
      email: normalizeEmail(payload.email),
      emailVerified: payload.email_verified === true,
      name: typeof payload.name === "string" ? payload.name : null,
    };
  } catch {
    return null;
  }
}
