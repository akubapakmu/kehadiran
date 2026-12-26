import ExcelJS from "exceljs";
import { exportPKCS8, generateKeyPair } from "jose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseStudentImportWorkbook } from "@/lib/student-xlsx";
import type {
  ImportCommitResult,
  ImportPreviewResult,
  StudentListResponse,
  StudentRecord,
} from "../../shared/students.ts";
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

function createMockR2Bucket(): {
  bucket: R2Bucket;
  objects: Map<string, { data: ArrayBuffer; metadata?: R2HTTPMetadata; etag: string }>;
} {
  const objects = new Map<string, { data: ArrayBuffer; metadata?: R2HTTPMetadata; etag: string }>();

  const bucket = {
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

  return { bucket, objects };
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

describe("Students API (/api/students), transactional studentNisns, D-32 delete guard & XLSX import", () => {
  const PROJECT_ID = "prima-students-test";
  const SESSION_SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef";
  const ORIGIN = "https://absensi.contoh.sch.id";

  let docs: Map<string, MockDoc>;
  let authUsersByEmail: Map<string, { uid: string; password?: string; disabled: boolean }>;
  let authUsersByUid: Map<string, { email: string; password?: string; disabled: boolean }>;
  let r2Objects: Map<string, { data: ArrayBuffer; metadata?: R2HTTPMetadata; etag: string }>;
  let env: Cloudflare.Env;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    // Rabu, 15 Juli 2026 pukul 06:45 WIB (hari efektif sekolah)
    vi.setSystemTime(new Date("2026-07-14T23:45:00.000Z"));

    resetAllLoginRateLimits();
    clearGoogleTokenCache();

    docs = new Map();
    authUsersByEmail = new Map();
    authUsersByUid = new Map();
    const mockR2 = createMockR2Bucket();
    r2Objects = mockR2.objects;

    const svcKeys = await generateKeyPair("RS256", { extractable: true });
    const svcPkcs8 = await exportPKCS8(svcKeys.privateKey);

    env = {
      STORAGE: mockR2.bucket,
      FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({
        type: "service_account",
        project_id: PROJECT_ID,
        client_email: "svc@prima-students-test.iam.gserviceaccount.com",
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
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  async function seedSchoolAndStaff() {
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
    const adminCookie = formatCookieHeader(extractCookies(setupRes));
    const adminCsrf = ((await setupRes.json()) as { csrfToken: string }).csrfToken;

    await app.request(
      `${ORIGIN}/api/admin/staff`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: adminCookie,
          "x-csrf-token": adminCsrf,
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

    await app.request(
      `${ORIGIN}/api/admin/staff`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: adminCookie,
          "x-csrf-token": adminCsrf,
          Origin: ORIGIN,
        },
        body: JSON.stringify({
          name: "Budi Santoso, S.Pd.",
          username: "budi.piket",
          password: "PasswordBudi123!",
          allowedGoogleEmail: "",
          roles: ["duty_teacher"],
          active: true,
          homeroomClassName: "",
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
    const tu = {
      cookie: formatCookieHeader(extractCookies(tuLogin)),
      csrf: ((await tuLogin.json()) as { csrfToken: string }).csrfToken,
    };

    const dutyLogin = await app.request(
      `${ORIGIN}/api/auth/username`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify({ username: "budi.piket", password: "PasswordBudi123!" }),
      },
      env,
    );
    const duty = {
      cookie: formatCookieHeader(extractCookies(dutyLogin)),
      csrf: ((await dutyLogin.json()) as { csrfToken: string }).csrfToken,
    };

    for (const className of ["7A", "8B"]) {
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
          body: JSON.stringify({ name: className }),
        },
        env,
      );
    }

    return { tu, duty, admin: { cookie: adminCookie, csrf: adminCsrf } };
  }

  async function createStudentAsTu(
    tu: { cookie: string; csrf: string },
    payload: {
      nisn: string;
      nis?: string | null;
      name: string;
      gender: "L" | "P";
      birthDate?: string | null;
      classId: string;
      active: boolean;
    },
  ) {
    return app.request(
      `${ORIGIN}/api/students`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: tu.cookie,
          "x-csrf-token": tu.csrf,
          Origin: ORIGIN,
        },
        body: JSON.stringify(payload),
      },
      env,
    );
  }

  it("menolak duty_teacher (403), menjaga indeks transaksional studentNisns pada create/update, serta menerapkan aturan hapus D-32", async () => {
    const { tu, duty } = await seedSchoolAndStaff();

    // RBAC: Guru Piket ditolak membuka maupun menambah data siswa (403)
    const dutyGet = await app.request(
      `${ORIGIN}/api/students`,
      { headers: { Cookie: duty.cookie } },
      env,
    );
    expect(dutyGet.status).toBe(403);

    const dutyPost = await app.request(
      `${ORIGIN}/api/students`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: duty.cookie,
          "x-csrf-token": duty.csrf,
          Origin: ORIGIN,
        },
        body: JSON.stringify({
          nisn: "0091234561",
          name: "Aisyah Putri Ramadhani",
          gender: "P",
          classId: "2026-2027_7a",
          active: true,
        }),
      },
      env,
    );
    expect(dutyPost.status).toBe(403);

    // TU menambah Aisyah & Bima
    const aisyahRes = await createStudentAsTu(tu, {
      nisn: "0091234561",
      nis: "2607001",
      name: "Aisyah Putri Ramadhani",
      gender: "P",
      birthDate: "2013-05-14",
      classId: "2026-2027_7a",
      active: true,
    });
    expect(aisyahRes.status).toBe(201);
    const aisyah = ((await aisyahRes.json()) as { student: StudentRecord }).student;
    expect(docs.has("studentNisns/0091234561")).toBe(true);

    const bimaRes = await createStudentAsTu(tu, {
      nisn: "0091234562",
      nis: "2607002",
      name: "Bima Prasetyo",
      gender: "L",
      birthDate: "2013-08-21",
      classId: "2026-2027_7a",
      active: true,
    });
    expect(bimaRes.status).toBe(201);
    const bima = ((await bimaRes.json()) as { student: StudentRecord }).student;

    // Duplikat NISN pada create ditolak 409
    const dupRes = await createStudentAsTu(tu, {
      nisn: "0091234561",
      name: "Siswa Duplikat",
      gender: "L",
      classId: "2026-2027_8b",
      active: true,
    });
    expect(dupRes.status).toBe(409);

    // Mengubah NISN Bima ke NISN Aisyah -> ditolak 409
    const patchDupNisn = await app.request(
      `${ORIGIN}/api/students/${bima.id}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: tu.cookie,
          "x-csrf-token": tu.csrf,
          Origin: ORIGIN,
        },
        body: JSON.stringify({ nisn: "0091234561" }),
      },
      env,
    );
    expect(patchDupNisn.status).toBe(409);

    // Mengubah NISN Bima ke NISN baru yang unik -> memindahkan dokumen indeks studentNisns secara atomik
    const patchNewNisn = await app.request(
      `${ORIGIN}/api/students/${bima.id}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: tu.cookie,
          "x-csrf-token": tu.csrf,
          Origin: ORIGIN,
        },
        body: JSON.stringify({ nisn: "0091234599" }),
      },
      env,
    );
    expect(patchNewNisn.status).toBe(200);
    expect(docs.has("studentNisns/0091234562")).toBe(false);
    expect(docs.has("studentNisns/0091234599")).toBe(true);

    // D-32: Bima belum pernah absen (lastAttendanceDate === null) -> DELETE berhasil & melepas indeks NISN
    const deleteBima = await app.request(
      `${ORIGIN}/api/students/${bima.id}`,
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
    expect(deleteBima.status).toBe(200);
    expect(docs.has(`students/${bima.id}`)).toBe(false);
    expect(docs.has("studentNisns/0091234599")).toBe(false);

    // Guru piket memindai QR Aisyah -> mengisi lastAttendanceDate pada students/{aisyah.id}
    const scanAisyah = await app.request(
      `${ORIGIN}/api/attendance/scans`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: duty.cookie,
          "x-csrf-token": duty.csrf,
          Origin: ORIGIN,
        },
        body: JSON.stringify({ nisn: "0091234561" }),
      },
      env,
    );
    expect(scanAisyah.status).toBe(201);

    // D-32: Aisyah sudah punya riwayat absensi -> DELETE ditolak 409 dan mengarahkan ke nonaktifkan
    const deleteAisyah = await app.request(
      `${ORIGIN}/api/students/${aisyah.id}`,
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
    expect(deleteAisyah.status).toBe(409);
    const deleteErrBody = (await deleteAisyah.json()) as { message: string };
    expect(deleteErrBody.message.toLowerCase()).toContain("nonaktifkan");
    expect(docs.has(`students/${aisyah.id}`)).toBe(true);
    expect(docs.has("studentNisns/0091234561")).toBe(true);
  });

  it("mendukung filter, pengurutan, paginasi cursor stabil lintas halaman, dan pindah kelas massal", async () => {
    const { tu } = await seedSchoolAndStaff();

    const samples = [
      {
        nisn: "0091234561",
        nis: "2607001",
        name: "Aisyah Putri Ramadhani",
        gender: "P" as const,
        classId: "2026-2027_7a",
        active: true,
      },
      {
        nisn: "0091234562",
        nis: "2607002",
        name: "Bima Prasetyo",
        gender: "L" as const,
        classId: "2026-2027_7a",
        active: true,
      },
      {
        nisn: "0081234563",
        nis: "2508003",
        name: "Citra Lestari",
        gender: "P" as const,
        classId: "2026-2027_8b",
        active: false,
      },
      {
        nisn: "0081234564",
        nis: "2508004",
        name: "Dimas Saputra",
        gender: "L" as const,
        classId: "2026-2027_8b",
        active: true,
      },
    ];

    const created: StudentRecord[] = [];
    for (const sample of samples) {
      const res = await createStudentAsTu(tu, sample);
      expect(res.status).toBe(201);
      created.push(((await res.json()) as { student: StudentRecord }).student);
    }

    // Paginasi cursor urut NISN menaik (0081234563, 0081234564, 0091234561, 0091234562) dengan limit=2
    const page1Res = await app.request(
      `${ORIGIN}/api/students?sort=nisn&dir=asc&limit=2`,
      { headers: { Cookie: tu.cookie } },
      env,
    );
    expect(page1Res.status).toBe(200);
    const page1 = (await page1Res.json()) as StudentListResponse;
    expect(page1.totalCount).toBe(4);
    expect(page1.filteredCount).toBe(4);
    expect(page1.students.map((s) => s.nisn)).toEqual(["0081234563", "0081234564"]);
    expect(page1.nextCursor).toBeTruthy();

    const page2Res = await app.request(
      `${ORIGIN}/api/students?sort=nisn&dir=asc&limit=2&cursor=${encodeURIComponent(page1.nextCursor ?? "")}`,
      { headers: { Cookie: tu.cookie } },
      env,
    );
    expect(page2Res.status).toBe(200);
    const page2 = (await page2Res.json()) as StudentListResponse;
    expect(page2.students.map((s) => s.nisn)).toEqual(["0091234561", "0091234562"]);
    expect(page2.nextCursor).toBeNull();

    // Filter status nonaktif -> hanya Citra Lestari
    const inactiveRes = await app.request(
      `${ORIGIN}/api/students?active=inactive`,
      { headers: { Cookie: tu.cookie } },
      env,
    );
    const inactiveBody = (await inactiveRes.json()) as StudentListResponse;
    expect(inactiveBody.students.map((s) => s.name)).toEqual(["Citra Lestari"]);

    // Filter pencarian NISN dengan nol di depan
    const searchRes = await app.request(
      `${ORIGIN}/api/students?q=0091234561`,
      { headers: { Cookie: tu.cookie } },
      env,
    );
    const searchBody = (await searchRes.json()) as StudentListResponse;
    expect(searchBody.students.map((s) => s.name)).toEqual(["Aisyah Putri Ramadhani"]);

    // Pindah kelas massal Aisyah & Bima dari 7A ke 8B
    const moveRes = await app.request(
      `${ORIGIN}/api/students/move`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: tu.cookie,
          "x-csrf-token": tu.csrf,
          Origin: ORIGIN,
        },
        body: JSON.stringify({
          studentIds: [created[0]?.id, created[1]?.id],
          targetClassId: "2026-2027_8b",
        }),
      },
      env,
    );
    expect(moveRes.status).toBe(200);
    const moveBody = (await moveRes.json()) as {
      movedCount: number;
      targetClass: { studentCount: number };
    };
    expect(moveBody.movedCount).toBe(2);
    expect(moveBody.targetClass.studentCount).toBe(4);
  });

  it("memproses preview & commit impor XLSX dengan staging R2, diff akurat, deteksi NISN ganda dalam file, dan seleksi updateNisns (D-21 & D-30)", async () => {
    const { tu } = await seedSchoolAndStaff();

    // Seed data awal sekolah: Aisyah (7A), Bima (7A), Citra (8B, Nonaktif)
    await createStudentAsTu(tu, {
      nisn: "0091234561",
      nis: "2607001",
      name: "Aisyah Putri Ramadhani",
      gender: "P",
      birthDate: "2013-05-14",
      classId: "2026-2027_7a",
      active: true,
    });
    await createStudentAsTu(tu, {
      nisn: "0091234562",
      nis: "2607002",
      name: "Bima Prasetyo",
      gender: "L",
      birthDate: "2013-08-21",
      classId: "2026-2027_7a",
      active: true,
    });
    await createStudentAsTu(tu, {
      nisn: "0081234563",
      nis: "2508003",
      name: "Citra Lestari",
      gender: "P",
      birthDate: "2012-11-03",
      classId: "2026-2027_8b",
      active: false,
    });

    // Susun file .xlsx sungguhan dengan exceljs lalu parse lewat helper browser
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Data Siswa");
    ws.addRow([
      "NISN",
      "NIS",
      "Nama Lengkap",
      "Kelas",
      "Jenis Kelamin",
      "Tanggal Lahir",
      "Status Aktif",
    ]);
    // Baris 2: NEW (Dimas Saputra di kelas baru 9C dengan nol di depan NISN)
    ws.addRow(["0081234564", "2509004", "Dimas Saputra", "9C", "L", "2012-04-19", "Aktif"]);
    // Baris 3: UNCHANGED (Bima Prasetyo persis sama)
    ws.addRow(["0091234562", "2607002", "Bima Prasetyo", "7A", "L", "2013-08-21", "Aktif"]);
    // Baris 4: UPDATE #1 (Aisyah pindah ke 8B dan NIS berubah — akan dipilih TU untuk diperbarui)
    ws.addRow([
      "0091234561",
      "2608001",
      "Aisyah Putri Ramadhani",
      "8B",
      "P",
      "2013-05-14",
      "Aktif",
    ]);
    // Baris 5: UPDATE #2 (Citra Lestari diaktifkan — akan DILEWATI TU saat commit)
    ws.addRow(["0081234563", "2508003", "Citra Lestari", "8B", "P", "2012-11-03", "Aktif"]);
    // Baris 6: ERROR #1 (NISN ganda dalam 1 file sama dengan baris 2)
    ws.addRow(["0081234564", "2509999", "Dimas Duplikat File", "9C", "L", "2012-04-19", "Aktif"]);
    // Baris 7: ERROR #2 (NISN terpotong 8 digit / bukan 10 digit)
    ws.addRow(["91234577", "2607077", "Galat Format NISN", "7A", "L", "2013-01-10", "Aktif"]);

    for (let r = 2; r <= 7; r += 1) {
      ws.getRow(r).getCell(1).numFmt = "@";
      ws.getRow(r).getCell(2).numFmt = "@";
    }

    const xlsxBuffer = await wb.xlsx.writeBuffer();
    const parsedRows = await parseStudentImportWorkbook(new Uint8Array(xlsxBuffer));
    expect(parsedRows).toHaveLength(6);
    expect(parsedRows[0]?.nisn).toBe("0081234564");

    const previewRes = await app.request(
      `${ORIGIN}/api/students/imports/preview`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: tu.cookie,
          "x-csrf-token": tu.csrf,
          Origin: ORIGIN,
        },
        body: JSON.stringify({
          fileName: "impor-siswa-semester-ganjil.xlsx",
          rows: parsedRows,
        }),
      },
      env,
    );
    expect(previewRes.status).toBe(200);
    const preview = (await previewRes.json()) as ImportPreviewResult;

    expect(preview.summary).toEqual({
      totalRows: 6,
      newCount: 1,
      updateCount: 2,
      unchangedCount: 1,
      errorCount: 2,
    });
    expect(preview.newClassNames).toEqual(["9C"]);
    expect(r2Objects.has(`imports/${preview.importId}.json`)).toBe(true);

    const aisyahPreviewRow = preview.rows.find((r) => r.rowNumber === 4);
    expect(aisyahPreviewRow?.status).toBe("update");
    expect(aisyahPreviewRow?.diffs).toEqual([
      { field: "nis", label: "NIS", before: "2607001", after: "2608001" },
      { field: "className", label: "Kelas", before: "7A", after: "8B" },
    ]);

    const dupInFileRow = preview.rows.find((r) => r.rowNumber === 6);
    expect(dupInFileRow?.status).toBe("error");
    expect(dupInFileRow?.errors[0]).toContain("baris 2");

    // Commit hanya memilih updateNisns: ["0091234561"] (Citra 0081234563 dilewati!)
    const commitRes = await app.request(
      `${ORIGIN}/api/students/imports/${preview.importId}/commit`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: tu.cookie,
          "x-csrf-token": tu.csrf,
          Origin: ORIGIN,
        },
        body: JSON.stringify({
          updateNisns: ["0091234561"],
        }),
      },
      env,
    );
    expect(commitRes.status).toBe(200);
    const commitResult = (await commitRes.json()) as ImportCommitResult;
    expect(commitResult).toMatchObject({
      importId: preview.importId,
      createdCount: 1,
      updatedCount: 1,
      skippedUpdateCount: 1,
      unchangedCount: 1,
      errorCount: 2,
      createdClasses: ["9C"],
      conflicts: [],
    });

    // Double commit pada importId yang sama wajib ditolak 409
    const secondCommitRes = await app.request(
      `${ORIGIN}/api/students/imports/${preview.importId}/commit`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: tu.cookie,
          "x-csrf-token": tu.csrf,
          Origin: ORIGIN,
        },
        body: JSON.stringify({
          updateNisns: ["0091234561"],
        }),
      },
      env,
    );
    expect(secondCommitRes.status).toBe(409);

    // Verifikasi hasil akhir di database
    const finalListRes = await app.request(
      `${ORIGIN}/api/students?sort=nisn&dir=asc`,
      { headers: { Cookie: tu.cookie } },
      env,
    );
    const finalList = (await finalListRes.json()) as StudentListResponse;
    expect(finalList.totalCount).toBe(4);

    const byNisn = new Map(finalList.students.map((s) => [s.nisn, s]));
    // Dimas (baru, kelas baru 9C)
    expect(byNisn.get("0081234564")).toMatchObject({
      name: "Dimas Saputra",
      className: "9C",
      classId: "2026-2027_9c",
      active: true,
    });
    // Aisyah (diperbarui karena masuk updateNisns)
    expect(byNisn.get("0091234561")).toMatchObject({
      nis: "2608001",
      className: "8B",
      classId: "2026-2027_8b",
    });
    // Citra (dilewati karena tidak masuk updateNisns -> tetap Nonaktif!)
    expect(byNisn.get("0081234563")?.active).toBe(false);
    // Baris error 91234577 tidak pernah tersimpan
    expect(byNisn.has("91234577")).toBe(false);
  });
});
