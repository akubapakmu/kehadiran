import { exportPKCS8, generateKeyPair } from "jose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ClassSummary, StudentRecord } from "../../shared/students.ts";
import { app } from "../index.ts";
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

describe("Classes API (/api/classes) CRUD, rename sync & RBAC", () => {
  const PROJECT_ID = "prima-classes-test";
  const SESSION_SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef";
  const ORIGIN = "https://absensi.contoh.sch.id";

  let docs: Map<string, MockDoc>;
  let authUsersByEmail: Map<string, { uid: string; password?: string; disabled: boolean }>;
  let authUsersByUid: Map<string, { email: string; password?: string; disabled: boolean }>;
  let env: Cloudflare.Env;

  beforeEach(async () => {
    resetAllLoginRateLimits();
    clearGoogleTokenCache();

    docs = new Map();
    authUsersByEmail = new Map();
    authUsersByUid = new Map();

    const svcKeys = await generateKeyPair("RS256", { extractable: true });
    const svcPkcs8 = await exportPKCS8(svcKeys.privateKey);

    env = {
      STORAGE: {} as unknown as R2Bucket,
      FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({
        type: "service_account",
        project_id: PROJECT_ID,
        client_email: "svc@prima-classes-test.iam.gserviceaccount.com",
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

        if (url.hostname === "identitytoolkit.googleapis.com") {
          const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
          if (url.pathname.endsWith("/accounts:signInWithPassword")) {
            const email = String(body.email ?? "");
            const password = String(body.password ?? "");
            const user = authUsersByEmail.get(email);
            if (!user || user.password !== password || user.disabled) {
              return new Response(
                JSON.stringify({ error: { message: "INVALID_LOGIN_CREDENTIALS" } }),
                { status: 400 },
              );
            }
            return new Response(JSON.stringify({ localId: user.uid, email }), { status: 200 });
          }

          if (url.pathname.endsWith("/accounts")) {
            const uid = String(body.localId ?? "");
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
            const parentSegment = decodedPath.slice(0, -":runQuery".length);
            const relParent = parentSegment.startsWith(dbPrefix)
              ? parentSegment.slice(dbPrefix.length)
              : "";
            const { structuredQuery } = JSON.parse(String(init?.body ?? "{}")) as {
              structuredQuery: StructuredQuery;
            };
            const collectionId = structuredQuery.from[0]?.collectionId ?? "";
            const prefix = relParent ? `${relParent}/${collectionId}/` : `${collectionId}/`;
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
            docs.set(relPath, { fields: body.fields ?? {} });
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

  async function setupStaffSessions() {
    const setupRes = await app.request(
      `${ORIGIN}/api/auth/setup`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify({
          schoolName: "SMP Negeri 1 Dawe Kudus",
          adminName: "Rina Kusuma, S.Pd.",
          username: "admin.rina",
          password: "PasswordRina123!",
          allowedGoogleEmail: "",
        }),
      },
      env,
    );
    const adminCookies = extractCookies(setupRes);
    const adminData = (await setupRes.json()) as { csrfToken: string };
    const adminCookie = formatCookieHeader(adminCookies);

    // Buat akun TU (Siti Rahmawati)
    await app.request(
      `${ORIGIN}/api/admin/staff`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: adminCookie,
          "x-csrf-token": adminData.csrfToken,
          Origin: ORIGIN,
        },
        body: JSON.stringify({
          name: "Siti Rahmawati",
          username: "siti.tu",
          password: "PasswordSiti123!",
          allowedGoogleEmail: "",
          roles: ["tu"],
          active: true,
          homeroomClassName: "",
        }),
      },
      env,
    );

    // Buat akun Guru Piket + Wali Kelas 7A (Budi Santoso, S.Pd.)
    await app.request(
      `${ORIGIN}/api/admin/staff`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: adminCookie,
          "x-csrf-token": adminData.csrfToken,
          Origin: ORIGIN,
        },
        body: JSON.stringify({
          name: "Budi Santoso, S.Pd.",
          username: "budi.piket",
          password: "PasswordBudi123!",
          allowedGoogleEmail: "",
          roles: ["duty_teacher", "homeroom_teacher"],
          active: true,
          homeroomClassName: "7A",
        }),
      },
      env,
    );

    const tuLogin = await app.request(
      `${ORIGIN}/api/auth/username`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify({ username: "siti.tu", password: "PasswordSiti123!" }),
      },
      env,
    );
    const tuCookie = formatCookieHeader(extractCookies(tuLogin));
    const tuCsrf = ((await tuLogin.json()) as { csrfToken: string }).csrfToken;

    const dutyLogin = await app.request(
      `${ORIGIN}/api/auth/username`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify({ username: "budi.piket", password: "PasswordBudi123!" }),
      },
      env,
    );
    const dutyCookie = formatCookieHeader(extractCookies(dutyLogin));
    const dutyCsrf = ((await dutyLogin.json()) as { csrfToken: string }).csrfToken;

    return {
      admin: { cookie: adminCookie, csrf: adminData.csrfToken },
      tu: { cookie: tuCookie, csrf: tuCsrf },
      duty: { cookie: dutyCookie, csrf: dutyCsrf },
    };
  }

  it("mengizinkan semua staf melihat daftar kelas, membatasi mutasi untuk TU/Admin, dan menolak duplikat 409", async () => {
    const { tu, duty } = await setupStaffSessions();

    // Guru piket tidak boleh menambah kelas (403)
    const dutyPost = await app.request(
      `${ORIGIN}/api/classes`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: duty.cookie,
          "x-csrf-token": duty.csrf,
          Origin: ORIGIN,
        },
        body: JSON.stringify({ name: "7A" }),
      },
      env,
    );
    expect(dutyPost.status).toBe(403);

    // TU berhasil menambah kelas 7A dan 8B
    const create7A = await app.request(
      `${ORIGIN}/api/classes`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: tu.cookie,
          "x-csrf-token": tu.csrf,
          Origin: ORIGIN,
        },
        body: JSON.stringify({ name: "7A" }),
      },
      env,
    );
    expect(create7A.status).toBe(201);
    const class7A = ((await create7A.json()) as { class: ClassSummary }).class;
    expect(class7A.id).toBe("2026-2027_7a");
    expect(class7A.name).toBe("7A");

    const create8B = await app.request(
      `${ORIGIN}/api/classes`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: tu.cookie,
          "x-csrf-token": tu.csrf,
          Origin: ORIGIN,
        },
        body: JSON.stringify({ name: "8B" }),
      },
      env,
    );
    expect(create8B.status).toBe(201);

    // Duplikat kelas 7a (case-insensitive pada kunci dokumen) ditolak 409
    const dup7A = await app.request(
      `${ORIGIN}/api/classes`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: tu.cookie,
          "x-csrf-token": tu.csrf,
          Origin: ORIGIN,
        },
        body: JSON.stringify({ name: " 7a " }),
      },
      env,
    );
    expect(dup7A.status).toBe(409);

    // Guru piket dapat membaca GET /api/classes (200)
    const dutyList = await app.request(
      `${ORIGIN}/api/classes`,
      { headers: { Cookie: duty.cookie } },
      env,
    );
    expect(dutyList.status).toBe(200);
    const listBody = (await dutyList.json()) as { classes: ClassSummary[]; academicYear: string };
    expect(listBody.academicYear).toBe("2026/2027");
    expect(listBody.classes.map((c) => c.name)).toEqual(["7A", "8B"]);
  });

  it("menyinkronkan className dan classId siswa saat rename kelas serta menolak hapus kelas yang masih berisi siswa", async () => {
    const { tu, duty } = await setupStaffSessions();

    await app.request(
      `${ORIGIN}/api/classes`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: tu.cookie,
          "x-csrf-token": tu.csrf,
          Origin: ORIGIN,
        },
        body: JSON.stringify({ name: "7A" }),
      },
      env,
    );

    await app.request(
      `${ORIGIN}/api/classes`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: tu.cookie,
          "x-csrf-token": tu.csrf,
          Origin: ORIGIN,
        },
        body: JSON.stringify({ name: "8B" }),
      },
      env,
    );

    // Tambahkan siswa Aisyah di kelas 7A
    const createStudent = await app.request(
      `${ORIGIN}/api/students`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: tu.cookie,
          "x-csrf-token": tu.csrf,
          Origin: ORIGIN,
        },
        body: JSON.stringify({
          nisn: "0091234561",
          nis: "2607001",
          name: "Aisyah Putri Ramadhani",
          gender: "P",
          birthDate: "2013-05-14",
          classId: "2026-2027_7a",
          active: true,
        }),
      },
      env,
    );
    expect(createStudent.status).toBe(201);
    const aisyah = ((await createStudent.json()) as { student: StudentRecord }).student;

    // Hapus kelas 7A yang masih memiliki Aisyah -> ditolak 409
    const delNonEmpty = await app.request(
      `${ORIGIN}/api/classes/2026-2027_7a`,
      {
        method: "DELETE",
        headers: {
          Cookie: tu.cookie,
          "x-csrf-token": tu.csrf,
          Origin: ORIGIN,
        },
      },
      env,
    );
    expect(delNonEmpty.status).toBe(409);

    // Rename 7A -> 8B (bentrok dengan kelas yang sudah ada) -> ditolak 409
    const renameConflict = await app.request(
      `${ORIGIN}/api/classes/2026-2027_7a`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: tu.cookie,
          "x-csrf-token": tu.csrf,
          Origin: ORIGIN,
        },
        body: JSON.stringify({ name: "8B" }),
      },
      env,
    );
    expect(renameConflict.status).toBe(409);

    // Rename 7A -> VII-A -> migrasi ID kelas ke 2026-2027_vii-a & sinkronkan siswa + wali kelas
    const renameOk = await app.request(
      `${ORIGIN}/api/classes/2026-2027_7a`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: tu.cookie,
          "x-csrf-token": tu.csrf,
          Origin: ORIGIN,
        },
        body: JSON.stringify({ name: "VII-A" }),
      },
      env,
    );
    expect(renameOk.status).toBe(200);
    const renamed = ((await renameOk.json()) as { class: ClassSummary }).class;
    expect(renamed.id).toBe("2026-2027_vii-a");
    expect(renamed.name).toBe("VII-A");
    expect(renamed.studentCount).toBe(1);
    expect(docs.has("classes/2026-2027_7a")).toBe(false);
    expect(docs.has("classes/2026-2027_vii-a")).toBe(true);

    const studentsRes = await app.request(
      `${ORIGIN}/api/students`,
      { headers: { Cookie: tu.cookie } },
      env,
    );
    const studentsPayload = (await studentsRes.json()) as { students: StudentRecord[] };
    expect(studentsPayload.students[0]).toMatchObject({
      id: aisyah.id,
      classId: "2026-2027_vii-a",
      className: "VII-A",
    });

    // Penugasan wali kelas Budi ikut tersinkron ke VII-A
    const budiMe = await app.request(`${ORIGIN}/api/me`, { headers: { Cookie: duty.cookie } }, env);
    const budiMeBody = (await budiMe.json()) as {
      homeroomAssignments: Array<{ className: string }>;
    };
    expect(budiMeBody.homeroomAssignments[0]?.className).toBe("VII-A");

    // Hapus kelas 8B yang kosong -> berhasil 200
    const delEmpty = await app.request(
      `${ORIGIN}/api/classes/2026-2027_8b`,
      {
        method: "DELETE",
        headers: {
          Cookie: tu.cookie,
          "x-csrf-token": tu.csrf,
          Origin: ORIGIN,
        },
      },
      env,
    );
    expect(delEmpty.status).toBe(200);
    expect(docs.has("classes/2026-2027_8b")).toBe(false);
  });
});
