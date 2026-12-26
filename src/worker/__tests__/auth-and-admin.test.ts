import { exportJWK, exportPKCS8, generateKeyPair, SignJWT } from "jose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../index.ts";
import { clearFirebaseJwksCache } from "../lib/firebase-auth.ts";
import {
  clearGoogleTokenCache,
  decodeFirestoreFields,
  type FirestoreValue,
  type FirestoreWrite,
  type StructuredQuery,
} from "../lib/firestore.ts";
import { resetAllLoginRateLimits } from "../lib/rate-limit.ts";

interface MockDoc {
  fields: Record<string, FirestoreValue>;
}

function createMockR2Bucket(): R2Bucket {
  const objects = new Map<string, { data: ArrayBuffer; metadata?: R2HTTPMetadata; etag: string }>();

  return {
    put: async (
      key: string,
      value: ArrayBuffer | ArrayBufferView | string,
      opts?: R2PutOptions,
    ) => {
      const buffer =
        value instanceof ArrayBuffer
          ? value.slice(0)
          : typeof value === "string"
            ? new TextEncoder().encode(value).buffer
            : value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength);
      const etag = `"etag-${key}-${buffer.byteLength}"`;
      objects.set(key, {
        data: buffer as ArrayBuffer,
        metadata: opts?.httpMetadata as R2HTTPMetadata | undefined,
        etag,
      });
      return { key, httpEtag: etag } as unknown as R2Object;
    },
    get: async (key: string) => {
      const entry = objects.get(key);
      if (!entry) {
        return null;
      }
      return {
        key,
        body: new Blob([entry.data]).stream(),
        httpMetadata: entry.metadata,
        httpEtag: entry.etag,
        arrayBuffer: async () => entry.data.slice(0),
      } as unknown as R2ObjectBody;
    },
  } as unknown as R2Bucket;
}

function extractCookies(response: Response): Record<string, string> {
  const cookies: Record<string, string> = {};
  const setCookies = response.headers.getSetCookie?.() ?? [];
  for (const raw of setCookies) {
    const firstPart = raw.split(";")[0] ?? "";
    const eqIndex = firstPart.indexOf("=");
    if (eqIndex > 0) {
      cookies[firstPart.slice(0, eqIndex).trim()] = firstPart.slice(eqIndex + 1).trim();
    }
  }
  return cookies;
}

function formatCookieHeader(cookies: Record<string, string>): string {
  return Object.entries(cookies)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

function matchesFilter(data: Record<string, unknown>, where?: StructuredQuery["where"]): boolean {
  if (!where) {
    return true;
  }
  if (where.fieldFilter) {
    const fieldValue = data[where.fieldFilter.field.fieldPath];
    const target = decodeFirestoreFields({ v: where.fieldFilter.value }).v;
    if (where.fieldFilter.op === "EQUAL") {
      return fieldValue === target;
    }
    return false;
  }
  if (where.compositeFilter) {
    if (where.compositeFilter.op === "AND") {
      return where.compositeFilter.filters.every((f) => matchesFilter(data, f));
    }
    return where.compositeFilter.filters.some((f) => matchesFilter(data, f));
  }
  return true;
}

describe("Auth, RBAC, Admin API & R2 Assets integration", () => {
  const PROJECT_ID = "prima-test-project";
  const SESSION_SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef";
  const ORIGIN = "https://absensi.contoh.sch.id";

  let docs: Map<string, MockDoc>;
  let authUsersByEmail: Map<string, { uid: string; password?: string; disabled: boolean }>;
  let authUsersByUid: Map<string, { email: string; password?: string; disabled: boolean }>;
  let mockR2: R2Bucket;
  let env: Cloudflare.Env;
  let googleIdPublicJwk: Record<string, unknown>;
  let googleIdPrivateKey: CryptoKey;

  beforeEach(async () => {
    resetAllLoginRateLimits();
    clearGoogleTokenCache();
    clearFirebaseJwksCache();

    docs = new Map();
    authUsersByEmail = new Map();
    authUsersByUid = new Map();
    mockR2 = createMockR2Bucket();

    const svcKeys = await generateKeyPair("RS256", { extractable: true });
    const svcPkcs8 = await exportPKCS8(svcKeys.privateKey);
    const idKeys = await generateKeyPair("RS256", { extractable: true });
    googleIdPrivateKey = idKeys.privateKey;
    googleIdPublicJwk = {
      ...(await exportJWK(idKeys.publicKey)),
      kid: "test-google-kid",
      alg: "RS256",
      use: "sig",
    };

    env = {
      STORAGE: mockR2,
      FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({
        type: "service_account",
        project_id: PROJECT_ID,
        client_email: "svc@prima-test-project.iam.gserviceaccount.com",
        private_key: svcPkcs8,
        token_uri: "https://oauth2.googleapis.com/token",
      }),
      FIREBASE_PROJECT_ID: PROJECT_ID,
      FIREBASE_WEB_API_KEY: "test-web-api-key",
      SESSION_SECRET,
    } as Cloudflare.Env;

    const dbPrefix = `projects/${PROJECT_ID}/databases/(default)/documents/`;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(
          typeof input === "string" ? input : input instanceof URL ? input.href : input.url,
        );
        const method = init?.method ?? "GET";

        if (url.hostname === "oauth2.googleapis.com") {
          return new Response(
            JSON.stringify({ access_token: "mock-google-access-token", expires_in: 3600 }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }

        if (
          url.hostname === "www.googleapis.com" &&
          url.pathname.includes("securetoken@system.gserviceaccount.com")
        ) {
          return new Response(JSON.stringify({ keys: [googleIdPublicJwk] }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }

        if (url.hostname === "identitytoolkit.googleapis.com") {
          const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
          if (url.pathname.endsWith("/accounts:signInWithPassword")) {
            const email = String(body.email ?? "");
            const password = String(body.password ?? "");
            const user = authUsersByEmail.get(email);
            if (!user || user.password !== password) {
              return new Response(
                JSON.stringify({ error: { message: "INVALID_LOGIN_CREDENTIALS" } }),
                { status: 400 },
              );
            }
            if (user.disabled) {
              return new Response(JSON.stringify({ error: { message: "USER_DISABLED" } }), {
                status: 400,
              });
            }
            return new Response(JSON.stringify({ localId: user.uid, email }), { status: 200 });
          }

          if (url.pathname.endsWith("/accounts:update")) {
            const uid = String(body.localId ?? "");
            const existing = authUsersByUid.get(uid);
            const email = String(body.email ?? existing?.email ?? "");
            const next = {
              email,
              password: body.password ? String(body.password) : existing?.password,
              disabled:
                typeof body.disableUser === "boolean"
                  ? body.disableUser
                  : (existing?.disabled ?? false),
            };
            authUsersByUid.set(uid, next);
            authUsersByEmail.set(email, { uid, password: next.password, disabled: next.disabled });
            return new Response(JSON.stringify({ localId: uid }), { status: 200 });
          }

          if (url.pathname.endsWith("/accounts")) {
            const uid = String(body.localId ?? "");
            if (authUsersByUid.has(uid)) {
              return new Response(JSON.stringify({ error: { message: "DUPLICATE_LOCAL_ID" } }), {
                status: 400,
              });
            }
            const email = String(body.email ?? "");
            const password = body.password ? String(body.password) : undefined;
            const disabled = Boolean(body.disabled);
            authUsersByUid.set(uid, { email, password, disabled });
            authUsersByEmail.set(email, { uid, password, disabled });
            return new Response(JSON.stringify({ localId: uid }), { status: 200 });
          }
        }

        if (url.hostname === "firestore.googleapis.com") {
          const decodedPath = decodeURIComponent(url.pathname.replace(/^\/v1\//, ""));

          if (decodedPath.endsWith(":beginTransaction")) {
            return new Response(JSON.stringify({ transaction: `tx-${Math.random()}` }), {
              status: 200,
            });
          }

          if (decodedPath.endsWith(":rollback")) {
            return new Response("{}", { status: 200 });
          }

          if (decodedPath.endsWith(":commit")) {
            const body = JSON.parse(String(init?.body ?? "{}")) as { writes: FirestoreWrite[] };
            const writes = body.writes ?? [];

            for (const write of writes) {
              if (write.update) {
                const rel = write.update.name.slice(dbPrefix.length);
                const exists = docs.has(rel);
                if (write.currentDocument?.exists === false && exists) {
                  return new Response(
                    JSON.stringify({ error: { code: 409, status: "ALREADY_EXISTS" } }),
                    { status: 409 },
                  );
                }
                if (write.currentDocument?.exists === true && !exists) {
                  return new Response(
                    JSON.stringify({ error: { code: 404, status: "NOT_FOUND" } }),
                    { status: 404 },
                  );
                }
              }
            }

            for (const write of writes) {
              if (write.delete) {
                docs.delete(write.delete.slice(dbPrefix.length));
              } else if (write.update) {
                const rel = write.update.name.slice(dbPrefix.length);
                const existing = docs.get(rel)?.fields ?? {};
                if (write.updateMask) {
                  const nextFields = { ...existing };
                  for (const fieldPath of write.updateMask.fieldPaths) {
                    const nextVal = write.update.fields[fieldPath];
                    if (nextVal !== undefined) {
                      nextFields[fieldPath] = nextVal;
                    }
                  }
                  docs.set(rel, { fields: nextFields });
                } else {
                  docs.set(rel, { fields: write.update.fields });
                }
              }
            }
            return new Response("{}", { status: 200 });
          }

          if (decodedPath.endsWith(":runQuery")) {
            const { structuredQuery } = JSON.parse(String(init?.body ?? "{}")) as {
              structuredQuery: StructuredQuery;
            };
            const collectionId = structuredQuery.from[0]?.collectionId ?? "";
            const prefix = `${collectionId}/`;
            const results: Array<{
              document: { name: string; fields: Record<string, FirestoreValue> };
            }> = [];

            for (const [docPath, doc] of docs.entries()) {
              if (!docPath.startsWith(prefix)) {
                continue;
              }
              const sub = docPath.slice(prefix.length);
              if (sub.includes("/")) {
                continue;
              }
              const decoded = decodeFirestoreFields(doc.fields);
              if (matchesFilter(decoded, structuredQuery.where)) {
                results.push({
                  document: { name: `${dbPrefix}${docPath}`, fields: doc.fields },
                });
              }
              if (structuredQuery.limit && results.length >= structuredQuery.limit) {
                break;
              }
            }

            if (results.length === 0) {
              return new Response(JSON.stringify([{ readTime: new Date().toISOString() }]), {
                status: 200,
              });
            }
            return new Response(JSON.stringify(results), { status: 200 });
          }

          const relPath = decodedPath.slice(dbPrefix.length);

          if (method === "GET") {
            const existing = docs.get(relPath);
            if (!existing) {
              return new Response(JSON.stringify({ error: { status: "NOT_FOUND" } }), {
                status: 404,
              });
            }
            return new Response(
              JSON.stringify({ name: `${dbPrefix}${relPath}`, fields: existing.fields }),
              { status: 200 },
            );
          }

          if (method === "PATCH") {
            const body = JSON.parse(String(init?.body ?? "{}")) as {
              fields?: Record<string, FirestoreValue>;
            };
            const maskFields = url.searchParams.getAll("updateMask.fieldPaths");
            const existing = docs.get(relPath)?.fields ?? {};
            if (maskFields.length > 0) {
              const nextFields = { ...existing };
              for (const key of maskFields) {
                const value = body.fields?.[key];
                if (value !== undefined) {
                  nextFields[key] = value;
                }
              }
              docs.set(relPath, { fields: nextFields });
            } else {
              docs.set(relPath, { fields: body.fields ?? {} });
            }
            return new Response(JSON.stringify({ name: `${dbPrefix}${relPath}` }), { status: 200 });
          }

          if (method === "DELETE") {
            docs.delete(relPath);
            return new Response("{}", { status: 200 });
          }
        }

        return new Response("Not mocked", { status: 404 });
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function signGoogleIdToken(email: string, emailVerified = true, sub = "google-sub-123") {
    return new SignJWT({ email, email_verified: emailVerified, name: "Staf Google Contoh" })
      .setProtectedHeader({ alg: "RS256", kid: "test-google-kid" })
      .setIssuer(`https://securetoken.google.com/${PROJECT_ID}`)
      .setAudience(PROJECT_ID)
      .setSubject(sub)
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(googleIdPrivateKey);
  }

  async function bootstrapAdmin() {
    const setupRes = await app.request(
      `${ORIGIN}/api/auth/setup`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify({
          schoolName: "SMP Negeri 1 Dawe Kudus",
          adminName: "Rina Kusuma, S.Pd.",
          username: "admin.rina",
          password: "PasswordKuat123!",
          allowedGoogleEmail: "rina.admin@contoh.sch.id",
        }),
      },
      env,
    );
    const body = (await setupRes.json()) as { user: { uid: string }; csrfToken: string };
    return { response: setupRes, cookies: extractCookies(setupRes), body };
  }

  it("menjalankan alur bootstrap sekali pakai lalu mengunci setup secara otomatis", async () => {
    const statusBefore = await app.request(`${ORIGIN}/api/auth/setup-status`, {}, env);
    expect(statusBefore.status).toBe(200);
    expect(await statusBefore.json()).toEqual({
      configured: true,
      needsBootstrap: true,
      passwordAuthReady: true,
      backendError: null,
    });

    const first = await bootstrapAdmin();
    expect(first.response.status).toBe(201);
    expect(first.cookies.prima_session).toBeTruthy();
    expect(first.cookies.prima_csrf).toBeTruthy();

    const statusAfter = await app.request(`${ORIGIN}/api/auth/setup-status`, {}, env);
    expect(await statusAfter.json()).toEqual({
      configured: true,
      needsBootstrap: false,
      passwordAuthReady: true,
      backendError: null,
    });

    const second = await app.request(
      `${ORIGIN}/api/auth/setup`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify({
          schoolName: "SMP Lain",
          adminName: "Penyerang",
          username: "attacker",
          password: "PasswordKuat123!",
          allowedGoogleEmail: "",
        }),
      },
      env,
    );
    expect(second.status).toBe(409);
  });

  it("menyatukan UID login username dan Google JWKS serta menolak email tidak diizinkan", async () => {
    const { body: adminBody } = await bootstrapAdmin();

    const badUserRes = await app.request(
      `${ORIGIN}/api/auth/username`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify({ username: "tidak.ada", password: "salah" }),
      },
      env,
    );
    const badPassRes = await app.request(
      `${ORIGIN}/api/auth/username`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify({ username: "admin.rina", password: "salah" }),
      },
      env,
    );
    expect(badUserRes.status).toBe(401);
    expect(badPassRes.status).toBe(401);
    expect(await badUserRes.json()).toEqual(await badPassRes.json());

    const usernameRes = await app.request(
      `${ORIGIN}/api/auth/username`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify({ username: "  ADMIN.RINA ", password: "PasswordKuat123!" }),
      },
      env,
    );
    expect(usernameRes.status).toBe(200);
    const usernameData = (await usernameRes.json()) as { user: { uid: string } };
    expect(usernameData.user.uid).toBe(adminBody.user.uid);

    const unverifiedToken = await signGoogleIdToken("rina.admin@contoh.sch.id", false);
    const unverifiedRes = await app.request(
      `${ORIGIN}/api/auth/google`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify({ idToken: unverifiedToken }),
      },
      env,
    );
    expect(unverifiedRes.status).toBe(403);

    const unlistedToken = await signGoogleIdToken("asing@gmail.com", true);
    const unlistedRes = await app.request(
      `${ORIGIN}/api/auth/google`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify({ idToken: unlistedToken }),
      },
      env,
    );
    expect(unlistedRes.status).toBe(403);

    const validGoogleToken = await signGoogleIdToken("rina.admin@contoh.sch.id", true);
    const googleRes = await app.request(
      `${ORIGIN}/api/auth/google`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify({ idToken: validGoogleToken }),
      },
      env,
    );
    expect(googleRes.status).toBe(200);
    const googleData = (await googleRes.json()) as { user: { uid: string } };
    expect(googleData.user.uid).toBe(adminBody.user.uid);
  });

  it("menegakkan CSRF, RBAC multi-peran, penonaktifan akun langsung, dan CRUD staf/pengaturan/libur", async () => {
    const admin = await bootstrapAdmin();
    const adminCookie = formatCookieHeader(admin.cookies);

    // Tolak mutasi tanpa X-CSRF-Token
    const noCsrfRes = await app.request(
      `${ORIGIN}/api/admin/settings`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json", Cookie: adminCookie, Origin: ORIGIN },
        body: JSON.stringify({
          schoolName: "SMP Negeri 1 Dawe Kudus",
          timezone: "Asia/Jakarta",
          lateThresholdTime: "07:05",
          effectiveDays: ["mon", "tue", "wed", "thu", "fri"],
          academicYear: "2026/2027",
        }),
      },
      env,
    );
    expect(noCsrfRes.status).toBe(403);

    // Tolak mutasi cross-site
    const crossSiteRes = await app.request(
      `${ORIGIN}/api/admin/settings`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Cookie: adminCookie,
          "x-csrf-token": admin.body.csrfToken,
          Origin: "https://jahat.example",
          "Sec-Fetch-Site": "cross-site",
        },
        body: JSON.stringify({
          schoolName: "SMP Negeri 1 Dawe Kudus",
          timezone: "Asia/Jakarta",
          lateThresholdTime: "07:05",
          effectiveDays: ["mon", "tue", "wed", "thu", "fri"],
          academicYear: "2026/2027",
        }),
      },
      env,
    );
    expect(crossSiteRes.status).toBe(403);

    // Simpan pengaturan sekolah valid
    const updateSettingsRes = await app.request(
      `${ORIGIN}/api/admin/settings`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Cookie: adminCookie,
          "x-csrf-token": admin.body.csrfToken,
          Origin: ORIGIN,
        },
        body: JSON.stringify({
          schoolName: "SMP Negeri 1 Dawe Kudus",
          timezone: "Asia/Jakarta",
          lateThresholdTime: "07:10",
          effectiveDays: ["mon", "tue", "wed", "thu", "fri", "sat"],
          academicYear: "2026/2027",
        }),
      },
      env,
    );
    expect(updateSettingsRes.status).toBe(200);

    // Tambah dan hapus hari libur
    const addHolidayRes = await app.request(
      `${ORIGIN}/api/admin/holidays`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: adminCookie,
          "x-csrf-token": admin.body.csrfToken,
          Origin: ORIGIN,
        },
        body: JSON.stringify({ date: "2026-12-25", name: "Hari Raya Natal" }),
      },
      env,
    );
    expect(addHolidayRes.status).toBe(201);

    const listHolidayRes = await app.request(
      `${ORIGIN}/api/admin/holidays`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    const holidayList = (await listHolidayRes.json()) as { holidays: Array<{ date: string }> };
    expect(holidayList.holidays).toHaveLength(1);

    const delHolidayRes = await app.request(
      `${ORIGIN}/api/admin/holidays/2026-12-25`,
      {
        method: "DELETE",
        headers: {
          Cookie: adminCookie,
          "x-csrf-token": admin.body.csrfToken,
          Origin: ORIGIN,
        },
      },
      env,
    );
    expect(delHolidayRes.status).toBe(200);

    // Admin tidak boleh menonaktifkan diri sendiri
    const selfDisableRes = await app.request(
      `${ORIGIN}/api/admin/staff/${admin.body.user.uid}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: adminCookie,
          "x-csrf-token": admin.body.csrfToken,
          Origin: ORIGIN,
        },
        body: JSON.stringify({ active: false }),
      },
      env,
    );
    expect(selfDisableRes.status).toBe(400);

    // Tambah staf multi-peran non-admin (Guru Piket + Wali Kelas 7A)
    const createStaffRes = await app.request(
      `${ORIGIN}/api/admin/staff`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: adminCookie,
          "x-csrf-token": admin.body.csrfToken,
          Origin: ORIGIN,
        },
        body: JSON.stringify({
          name: "Budi Santoso, S.Pd.",
          username: "budi.piket",
          password: "PasswordBudi123!",
          allowedGoogleEmail: "budi.piket@contoh.sch.id",
          roles: ["duty_teacher", "homeroom_teacher"],
          active: true,
          homeroomClassName: "7A",
        }),
      },
      env,
    );
    expect(createStaffRes.status).toBe(201);
    const createdStaff = (await createStaffRes.json()) as {
      staff: { uid: string; homeroomClassName: string | null };
    };
    expect(createdStaff.staff.homeroomClassName).toBe("7A");

    // Tolak username duplikat (409)
    const dupRes = await app.request(
      `${ORIGIN}/api/admin/staff`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: adminCookie,
          "x-csrf-token": admin.body.csrfToken,
          Origin: ORIGIN,
        },
        body: JSON.stringify({
          name: "Duplikat Contoh",
          username: "budi.piket",
          password: "PasswordDup123!",
          allowedGoogleEmail: "",
          roles: ["tu"],
          active: true,
          homeroomClassName: "",
        }),
      },
      env,
    );
    expect(dupRes.status).toBe(409);

    // Staf non-admin dapat masuk & melihat /api/me beserta kelas wali aktif, tetapi ditolak dari /api/admin/*
    const budiLogin = await app.request(
      `${ORIGIN}/api/auth/username`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify({ username: "budi.piket", password: "PasswordBudi123!" }),
      },
      env,
    );
    expect(budiLogin.status).toBe(200);
    const budiCookie = formatCookieHeader(extractCookies(budiLogin));

    const budiMe = await app.request(`${ORIGIN}/api/me`, { headers: { Cookie: budiCookie } }, env);
    expect(budiMe.status).toBe(200);
    const budiMeData = (await budiMe.json()) as {
      homeroomAssignments: Array<{ className: string }>;
    };
    expect(budiMeData.homeroomAssignments[0]?.className).toBe("7A");

    const budiAdminDenied = await app.request(
      `${ORIGIN}/api/admin/staff`,
      { headers: { Cookie: budiCookie } },
      env,
    );
    expect(budiAdminDenied.status).toBe(403);

    // Nonaktifkan Budi lalu pastikan sesinya langsung ditolak di /api/me
    const disableBudi = await app.request(
      `${ORIGIN}/api/admin/staff/${createdStaff.staff.uid}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: adminCookie,
          "x-csrf-token": admin.body.csrfToken,
          Origin: ORIGIN,
        },
        body: JSON.stringify({ active: false, username: "budi.nonaktif" }),
      },
      env,
    );
    expect(disableBudi.status).toBe(200);
    expect(docs.has("staffUsernames/budi.piket")).toBe(false);
    expect(docs.has("staffUsernames/budi.nonaktif")).toBe(true);

    const budiMeAfterDisable = await app.request(
      `${ORIGIN}/api/me`,
      { headers: { Cookie: budiCookie } },
      env,
    );
    expect(budiMeAfterDisable.status).toBe(403);
  });

  it("mengunggah aset sekolah lewat Admin ke R2 dan menyajikannya publik ber-cache", async () => {
    const admin = await bootstrapAdmin();
    const adminCookie = formatCookieHeader(admin.cookies);
    const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

    const uploadRes = await app.request(
      `${ORIGIN}/api/admin/assets/school/logo-prima.png`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "image/png",
          Cookie: adminCookie,
          "x-csrf-token": admin.body.csrfToken,
          Origin: ORIGIN,
        },
        body: pngBytes,
      },
      env,
    );
    expect(uploadRes.status).toBe(200);
    expect(await uploadRes.json()).toMatchObject({
      key: "school-assets/logo-prima.png",
      url: "/api/assets/school/logo-prima.png",
    });

    const badMimeRes = await app.request(
      `${ORIGIN}/api/admin/assets/school/bad.txt`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "text/plain",
          Cookie: adminCookie,
          "x-csrf-token": admin.body.csrfToken,
          Origin: ORIGIN,
        },
        body: "bukan gambar",
      },
      env,
    );
    expect(badMimeRes.status).toBe(400);

    const getAssetRes = await app.request(`${ORIGIN}/api/assets/school/logo-prima.png`, {}, env);
    expect(getAssetRes.status).toBe(200);
    expect(getAssetRes.headers.get("Cache-Control")).toContain("public, max-age=3600");
    expect(getAssetRes.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("membatasi laju percobaan gagal login username berulang", async () => {
    await bootstrapAdmin();
    for (let i = 0; i < 8; i++) {
      const res = await app.request(
        `${ORIGIN}/api/auth/username`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: ORIGIN },
          body: JSON.stringify({ username: "admin.rina", password: "salah-terus" }),
        },
        env,
      );
      expect(res.status).toBe(401);
    }

    const blockedRes = await app.request(
      `${ORIGIN}/api/auth/username`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify({ username: "admin.rina", password: "PasswordKuat123!" }),
      },
      env,
    );
    expect(blockedRes.status).toBe(429);
  });
});
