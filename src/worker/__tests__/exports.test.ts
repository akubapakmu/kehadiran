import { exportPKCS8, generateKeyPair } from "jose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AttendanceListResponse } from "../../shared/attendance.ts";
import type { StaffRole } from "../../shared/domain.ts";
import { ArchiveExportResultSchema, EXPORT_CONTENT_TYPES } from "../../shared/exports.ts";
import type { AttendanceReportResponse } from "../../shared/reports.ts";
import { DEFAULT_SCHOOL_SETTINGS, type HomeroomAssignment } from "../../shared/schemas.ts";
import type {
  ClassRecord,
  StudentListResponse,
  StudentNisnIndexDoc,
  StudentRecord,
} from "../../shared/students.ts";
import { app } from "../index.ts";
import type { StoredClassAssignmentDoc, StoredStaffDoc } from "../lib/auth.ts";
import {
  clearGoogleTokenCache,
  decodeFirestoreFields,
  encodeFirestoreFields,
  type FirestoreValue,
  type FirestoreWrite,
  type StructuredQuery,
} from "../lib/firestore.ts";
import { CSRF_HEADER_NAME, createSessionToken, SESSION_COOKIE_NAME } from "../lib/session.ts";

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

describe("Exports API ABS-09 (limit=all dan arsip R2)", () => {
  const PROJECT_ID = "prima-exports-test";
  const SESSION_SECRET = "abcdef0123456789abcdef0123456789abcdef0123456789";
  const ORIGIN = "https://absensi.contoh.sch.id";
  const DATE_KEY = "2026-08-17";

  let docs: Map<string, MockDoc>;
  let env: Cloudflare.Env;
  let r2Objects: Map<string, { data: ArrayBuffer; metadata?: R2HTTPMetadata; etag: string }>;

  function putDoc(path: string, data: Record<string, unknown>): void {
    docs.set(path, { fields: encodeFirestoreFields(data) });
  }

  async function makeStaffAuthHeaders(staff: {
    uid: string;
    name: string;
    username: string;
    roles: StaffRole[];
  }): Promise<Record<string, string>> {
    const nowIso = "2026-08-01T00:00:00.000Z";
    const staffDoc: StoredStaffDoc = {
      uid: staff.uid,
      name: staff.name,
      username: staff.username,
      allowedGoogleEmail: null,
      hasPassword: true,
      roles: staff.roles,
      active: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    putDoc(`staff/${staff.uid}`, staffDoc as unknown as Record<string, unknown>);

    const csrf = `csrf-${staff.uid}`;
    const { token } = await createSessionToken(SESSION_SECRET, staff.uid, csrf);
    return {
      Origin: ORIGIN,
      Cookie: `${SESSION_COOKIE_NAME}=${token}`,
      [CSRF_HEADER_NAME]: csrf,
    };
  }

  function seedClasses(): void {
    const seededAt = "2026-07-15T01:00:00.000Z";
    const classes: ClassRecord[] = [
      {
        id: "2026-2027_7a",
        name: "7A",
        academicYear: "2026/2027",
        createdAt: seededAt,
        updatedAt: seededAt,
      },
      {
        id: "2026-2027_8b",
        name: "8B",
        academicYear: "2026/2027",
        createdAt: seededAt,
        updatedAt: seededAt,
      },
    ];
    for (const cls of classes) {
      putDoc(`classes/${cls.id}`, cls as unknown as Record<string, unknown>);
    }
  }

  function seedSampleStudents(): void {
    const seededAt = "2026-07-15T01:00:00.000Z";
    const sampleStudents: StudentRecord[] = [
      {
        id: "stu-aisyah",
        nisn: "0091234561",
        nis: "1001",
        name: "Aisyah Putri Ramadhani",
        nameLower: "aisyah putri ramadhani",
        gender: "P",
        birthDate: "2013-04-12",
        classId: "2026-2027_7a",
        className: "7A",
        academicYear: "2026/2027",
        active: true,
        lastAttendanceDate: null,
        createdAt: seededAt,
        updatedAt: seededAt,
        createdBy: "staff-tu-siti",
        updatedBy: "staff-tu-siti",
      },
      {
        id: "stu-bima",
        nisn: "0091234562",
        nis: "1002",
        name: "Bima Prasetyo",
        nameLower: "bima prasetyo",
        gender: "L",
        birthDate: "2013-09-21",
        classId: "2026-2027_7a",
        className: "7A",
        academicYear: "2026/2027",
        active: true,
        lastAttendanceDate: null,
        createdAt: seededAt,
        updatedAt: seededAt,
        createdBy: "staff-tu-siti",
        updatedBy: "staff-tu-siti",
      },
      {
        id: "stu-citra",
        nisn: "0081234563",
        nis: "1003",
        name: "Citra Lestari",
        nameLower: "citra lestari",
        gender: "P",
        birthDate: "2012-06-05",
        classId: "2026-2027_8b",
        className: "8B",
        academicYear: "2026/2027",
        active: false,
        lastAttendanceDate: null,
        createdAt: seededAt,
        updatedAt: seededAt,
        createdBy: "staff-tu-siti",
        updatedBy: "staff-tu-siti",
      },
      {
        id: "stu-dimas",
        nisn: "0081234564",
        nis: "1004",
        name: "Dimas Saputra",
        nameLower: "dimas saputra",
        gender: "L",
        birthDate: "2012-11-18",
        classId: "2026-2027_8b",
        className: "8B",
        academicYear: "2026/2027",
        active: true,
        lastAttendanceDate: null,
        createdAt: seededAt,
        updatedAt: seededAt,
        createdBy: "staff-tu-siti",
        updatedBy: "staff-tu-siti",
      },
    ];

    for (const student of sampleStudents) {
      putDoc(`students/${student.id}`, student as unknown as Record<string, unknown>);
      const indexDoc: StudentNisnIndexDoc = {
        nisn: student.nisn,
        studentId: student.id,
        createdAt: seededAt,
        updatedAt: seededAt,
      };
      putDoc(`studentNisns/${student.nisn}`, indexDoc as unknown as Record<string, unknown>);
    }
  }

  function seedAssignment(assignment: HomeroomAssignment): void {
    const doc: StoredClassAssignmentDoc = {
      id: assignment.id,
      staffUid: assignment.staffUid,
      classId: assignment.classId,
      className: assignment.className,
      academicYear: assignment.academicYear,
      startDate: assignment.startDate,
      endDate: assignment.endDate,
      active: assignment.active,
    };
    putDoc(`classAssignments/${assignment.id}`, doc as unknown as Record<string, unknown>);
  }

  function seedMondayRecords(): void {
    const entries = [
      {
        id: "stu-aisyah",
        dateKey: DATE_KEY,
        studentId: "stu-aisyah",
        nisn: "0091234561",
        studentName: "Aisyah Putri Ramadhani",
        classId: "2026-2027_7a",
        className: "7A",
        academicYear: "2026/2027",
        status: "present",
        arrivalTime: "06:50",
        lateThresholdTime: "07:00",
        source: "qr_scan",
        reason: null,
        recordedAt: "2026-08-16T23:50:00.000Z",
        recordedBy: "staff-duty-budi",
        recordedByName: "Budi Santoso, S.Pd.",
        updatedAt: "2026-08-16T23:50:00.000Z",
        updatedBy: "staff-duty-budi",
      },
      {
        id: "stu-bima",
        dateKey: DATE_KEY,
        studentId: "stu-bima",
        nisn: "0091234562",
        studentName: "Bima Prasetyo",
        classId: "2026-2027_7a",
        className: "7A",
        academicYear: "2026/2027",
        status: "late",
        arrivalTime: "07:12",
        lateThresholdTime: "07:00",
        source: "qr_scan",
        reason: null,
        recordedAt: "2026-08-16T23:50:00.000Z",
        recordedBy: "staff-duty-budi",
        recordedByName: "Budi Santoso, S.Pd.",
        updatedAt: "2026-08-16T23:50:00.000Z",
        updatedBy: "staff-duty-budi",
      },
      {
        id: "stu-dimas",
        dateKey: DATE_KEY,
        studentId: "stu-dimas",
        nisn: "0081234564",
        studentName: "Dimas Saputra",
        classId: "2026-2027_8b",
        className: "8B",
        academicYear: "2026/2027",
        status: "excused",
        arrivalTime: null,
        lateThresholdTime: "07:00",
        source: "correction",
        reason: "Surat izin dari orang tua.",
        recordedAt: "2026-08-16T23:50:00.000Z",
        recordedBy: "staff-wali-hendro",
        recordedByName: "Hendro Wijaya, S.Pd.",
        updatedAt: "2026-08-16T23:50:00.000Z",
        updatedBy: "staff-wali-hendro",
      },
    ];

    for (const entry of entries) {
      putDoc(
        `attendanceDays/${DATE_KEY}/entries/${entry.studentId}`,
        entry as unknown as Record<string, unknown>,
      );
    }
  }

  async function archiveExport(options: {
    headers: Record<string, string>;
    query: string;
    contentType: string;
    body: BodyInit;
  }): Promise<Response> {
    return app.request(
      `${ORIGIN}/api/exports?${options.query}`,
      {
        method: "POST",
        headers: {
          ...options.headers,
          "Content-Type": options.contentType,
        },
        body: options.body,
      },
      env,
    );
  }

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-16T23:50:00.000Z"));
    clearGoogleTokenCache();

    docs = new Map();
    const mockR2 = createMockR2Bucket();
    r2Objects = mockR2.objects;

    const svcKeys = await generateKeyPair("RS256", { extractable: true });
    const svcPkcs8 = await exportPKCS8(svcKeys.privateKey);

    env = {
      STORAGE: mockR2.bucket,
      FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({
        type: "service_account",
        project_id: PROJECT_ID,
        client_email: "svc@prima-exports-test.iam.gserviceaccount.com",
        private_key: svcPkcs8,
        token_uri: "https://oauth2.googleapis.com/token",
      }),
      FIREBASE_PROJECT_ID: PROJECT_ID,
      FIREBASE_WEB_API_KEY: "test-web-api-key",
      SESSION_SECRET,
    } as Cloudflare.Env;

    putDoc("settings/school", {
      ...DEFAULT_SCHOOL_SETTINGS,
      schoolName: "SMP Negeri 1 Dawe Kudus",
      timezone: "Asia/Jakarta",
      lateThresholdTime: "07:00",
      effectiveDays: ["mon", "tue", "wed", "thu", "fri", "sat"],
      academicYear: "2026/2027",
    });

    seedClasses();
    seedSampleStudents();

    const dbRoot = `projects/${PROJECT_ID}/databases/(default)/documents`;
    const dbPrefix = `${dbRoot}/`;
    let txCounter = 0;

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

        if (url.hostname === "firestore.googleapis.com") {
          const decodedPath = decodeURIComponent(url.pathname.replace(/^\/v1\//, ""));

          if (decodedPath.endsWith(":beginTransaction")) {
            txCounter += 1;
            return new Response(JSON.stringify({ transaction: `tx-${txCounter}` }), {
              status: 200,
            });
          }

          if (decodedPath.endsWith(":rollback")) {
            return new Response("{}", { status: 200 });
          }

          if (decodedPath.endsWith(":commit")) {
            const body = JSON.parse(String(init?.body ?? "{}")) as { writes?: FirestoreWrite[] };
            const writes = body.writes ?? [];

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
            const targetWithoutSuffix = decodedPath.slice(0, -":runQuery".length);
            const parentRel =
              targetWithoutSuffix === dbRoot
                ? ""
                : targetWithoutSuffix.startsWith(dbPrefix)
                  ? targetWithoutSuffix.slice(dbPrefix.length)
                  : "";

            const { structuredQuery } = JSON.parse(String(init?.body ?? "{}")) as {
              structuredQuery: StructuredQuery;
            };
            const collectionId = structuredQuery.from[0]?.collectionId ?? "";
            const prefix = parentRel ? `${parentRel}/${collectionId}/` : `${collectionId}/`;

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
            docs.set(relPath, { fields: body.fields ?? {} });
            return new Response(JSON.stringify({ name: `${dbPrefix}${relPath}` }), { status: 200 });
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

  it("mengembalikan seluruh baris terfilter dengan limit=all, lebih dari satu halaman", async () => {
    seedMondayRecords();
    const tuesdayAisyah = {
      id: "stu-aisyah",
      dateKey: "2026-08-18",
      studentId: "stu-aisyah",
      nisn: "0091234561",
      studentName: "Aisyah Putri Ramadhani",
      classId: "2026-2027_7a",
      className: "7A",
      academicYear: "2026/2027",
      status: "present",
      arrivalTime: "06:50",
      lateThresholdTime: "07:00",
      source: "qr_scan",
      reason: null,
      recordedAt: "2026-08-17T23:50:00.000Z",
      recordedBy: "staff-duty-budi",
      recordedByName: "Budi Santoso, S.Pd.",
      updatedAt: "2026-08-17T23:50:00.000Z",
      updatedBy: "staff-duty-budi",
    };
    putDoc(
      "attendanceDays/2026-08-18/entries/stu-aisyah",
      tuesdayAisyah as unknown as Record<string, unknown>,
    );

    const adminHeaders = await makeStaffAuthHeaders({
      uid: "staff-admin-rina",
      name: "Rina Kusuma, S.Pd.",
      username: "rina.admin",
      roles: ["admin"],
    });
    const tuHeaders = await makeStaffAuthHeaders({
      uid: "staff-tu-siti",
      name: "Siti Rahmawati",
      username: "siti.tu",
      roles: ["tu"],
    });

    const recapPage = await app.request(
      `${ORIGIN}/api/reports/attendance?fromDate=2026-08-17&toDate=2026-08-18&limit=2`,
      { method: "GET", headers: { Cookie: adminHeaders.Cookie ?? "" } },
      env,
    );
    const recapPageBody = (await recapPage.json()) as AttendanceReportResponse;
    expect(recapPage.status).toBe(200);
    expect(recapPageBody.rows).toHaveLength(2);
    expect(recapPageBody.nextCursor).toBeTruthy();
    expect(recapPageBody.filteredCount).toBe(4);

    const recapAll = await app.request(
      `${ORIGIN}/api/reports/attendance?fromDate=2026-08-17&toDate=2026-08-18&limit=all&cursor=${encodeURIComponent(recapPageBody.nextCursor ?? "")}`,
      { method: "GET", headers: { Cookie: adminHeaders.Cookie ?? "" } },
      env,
    );
    const recapAllBody = (await recapAll.json()) as AttendanceReportResponse;
    expect(recapAll.status).toBe(200);
    expect(recapAllBody.rows).toHaveLength(4);
    expect(recapAllBody.rows.length).toBeGreaterThan(recapPageBody.rows.length);
    expect(recapAllBody.nextCursor).toBeNull();
    expect(recapAllBody.filteredCount).toBe(4);
    expect(recapAllBody.rows.map((row) => `${row.dateKey}:${row.className}`)).toEqual([
      "2026-08-18:7A",
      "2026-08-18:8B",
      "2026-08-17:7A",
      "2026-08-17:8B",
    ]);

    const attendancePage = await app.request(
      `${ORIGIN}/api/attendance?dateKey=${DATE_KEY}&sort=studentName&dir=asc&limit=2`,
      { method: "GET", headers: { Cookie: tuHeaders.Cookie ?? "" } },
      env,
    );
    const attendancePageBody = (await attendancePage.json()) as AttendanceListResponse;
    expect(attendancePage.status).toBe(200);
    expect(attendancePageBody.rows).toHaveLength(2);
    expect(attendancePageBody.nextCursor).toBeTruthy();
    expect(attendancePageBody.filteredCount).toBe(3);

    const attendanceAll = await app.request(
      `${ORIGIN}/api/attendance?dateKey=${DATE_KEY}&sort=studentName&dir=asc&limit=all&cursor=${encodeURIComponent(attendancePageBody.nextCursor ?? "")}`,
      { method: "GET", headers: { Cookie: tuHeaders.Cookie ?? "" } },
      env,
    );
    const attendanceAllBody = (await attendanceAll.json()) as AttendanceListResponse;
    expect(attendanceAll.status).toBe(200);
    expect(attendanceAllBody.rows.map((row) => row.studentName)).toEqual([
      "Aisyah Putri Ramadhani",
      "Bima Prasetyo",
      "Dimas Saputra",
    ]);
    expect(attendanceAllBody.rows.length).toBeGreaterThan(attendancePageBody.rows.length);
    expect(attendanceAllBody.nextCursor).toBeNull();

    const studentsPage = await app.request(
      `${ORIGIN}/api/students?sort=nisn&dir=asc&limit=2`,
      { method: "GET", headers: { Cookie: tuHeaders.Cookie ?? "" } },
      env,
    );
    const studentsPageBody = (await studentsPage.json()) as StudentListResponse;
    expect(studentsPage.status).toBe(200);
    expect(studentsPageBody.students).toHaveLength(2);
    expect(studentsPageBody.nextCursor).toBeTruthy();
    expect(studentsPageBody.filteredCount).toBe(4);

    const studentsAll = await app.request(
      `${ORIGIN}/api/students?sort=nisn&dir=asc&limit=all&cursor=${encodeURIComponent(studentsPageBody.nextCursor ?? "")}`,
      { method: "GET", headers: { Cookie: tuHeaders.Cookie ?? "" } },
      env,
    );
    const studentsAllBody = (await studentsAll.json()) as StudentListResponse;
    expect(studentsAll.status).toBe(200);
    expect(studentsAllBody.students.map((student) => student.nisn)).toEqual([
      "0081234563",
      "0081234564",
      "0091234561",
      "0091234562",
    ]);
    expect(studentsAllBody.students.map((student) => student.name)).toEqual([
      "Citra Lestari",
      "Dimas Saputra",
      "Aisyah Putri Ramadhani",
      "Bima Prasetyo",
    ]);
    expect(studentsAllBody.students.length).toBeGreaterThan(studentsPageBody.students.length);
    expect(studentsAllBody.nextCursor).toBeNull();
  });

  it("menolak arsip guru piket dan flyer semua kelas dari wali kelas", async () => {
    seedAssignment({
      id: "asg-hendro-7a",
      staffUid: "staff-wali-hendro",
      classId: "2026-2027_7a",
      className: "7A",
      academicYear: "2026/2027",
      startDate: "2026-07-15",
      endDate: null,
      active: true,
    });

    const dutyHeaders = await makeStaffAuthHeaders({
      uid: "staff-duty-budi",
      name: "Budi Santoso, S.Pd.",
      username: "budi.piket",
      roles: ["duty_teacher"],
    });
    const dutyDenied = await archiveExport({
      headers: dutyHeaders,
      query: `kind=flyer_jpg&dateKey=${DATE_KEY}&filename=flyer-2026-08-17.jpg`,
      contentType: EXPORT_CONTENT_TYPES.flyer_jpg,
      body: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
    });
    expect(dutyDenied.status).toBe(403);
    expect(((await dutyDenied.json()) as { message: string }).message).toMatch(/izin/);

    const homeroomHeaders = await makeStaffAuthHeaders({
      uid: "staff-wali-hendro",
      name: "Hendro Wijaya, S.Pd.",
      username: "hendro.wali",
      roles: ["homeroom_teacher"],
    });
    const flyerAllDenied = await archiveExport({
      headers: homeroomHeaders,
      query: `kind=flyer_jpg&dateKey=${DATE_KEY}&filename=flyer-semua-2026-08-17.jpg`,
      contentType: EXPORT_CONTENT_TYPES.flyer_jpg,
      body: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
    });
    expect(flyerAllDenied.status).toBe(403);
    expect(((await flyerAllDenied.json()) as { message: string }).message).toMatch(/semua kelas/);

    const otherClassDenied = await archiveExport({
      headers: homeroomHeaders,
      query: `kind=flyer_jpg&dateKey=${DATE_KEY}&classId=2026-2027_8b&filename=flyer-8b-2026-08-17.jpg`,
      contentType: EXPORT_CONTENT_TYPES.flyer_jpg,
      body: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
    });
    expect(otherClassDenied.status).toBe(403);
  });

  it("mengizinkan TU mengarsipkan daftar siswa PDF dan menulis kunci exports/", async () => {
    const tuHeaders = await makeStaffAuthHeaders({
      uid: "staff-tu-siti",
      name: "Siti Rahmawati",
      username: "siti.tu",
      roles: ["tu"],
    });
    const pdfBytes = new TextEncoder().encode("%PDF-1.4 daftar siswa contoh");

    const archived = await archiveExport({
      headers: tuHeaders,
      query: "kind=students_pdf&filename=daftar-siswa-2026-08-17.pdf",
      contentType: EXPORT_CONTENT_TYPES.students_pdf,
      body: pdfBytes,
    });
    expect(archived.status).toBe(201);
    const payload = ArchiveExportResultSchema.parse(await archived.json());
    expect(payload.kind).toBe("students_pdf");
    expect(payload.filename).toBe("daftar-siswa-2026-08-17.pdf");
    expect(payload.contentType).toBe(EXPORT_CONTENT_TYPES.students_pdf);
    expect(payload.size).toBe(pdfBytes.byteLength);
    expect(payload.key).toBe("exports/2026-08-17/daftar-siswa-2026-08-17.pdf");
    expect(payload.key.startsWith("exports/")).toBe(true);

    const stored = r2Objects.get(payload.key);
    expect(stored).toBeTruthy();
    expect(stored?.metadata?.contentType).toBe(EXPORT_CONTENT_TYPES.students_pdf);
    expect(stored?.metadata?.cacheControl).toBe("private, no-store");
    expect(new TextDecoder().decode(stored?.data)).toBe("%PDF-1.4 daftar siswa contoh");
  });

  it("mengizinkan arsip laporan kelas tanpa classId untuk TU dan wali kelas yang punya penugasan", async () => {
    seedAssignment({
      id: "asg-hendro-7a",
      staffUid: "staff-wali-hendro",
      classId: "2026-2027_7a",
      className: "7A",
      academicYear: "2026/2027",
      startDate: "2026-07-15",
      endDate: null,
      active: true,
    });

    const pdfBytes = new TextEncoder().encode("%PDF-1.4 laporan kelas contoh");
    const tuHeaders = await makeStaffAuthHeaders({
      uid: "staff-tu-siti",
      name: "Siti Rahmawati",
      username: "siti.tu",
      roles: ["tu"],
    });
    const tuArchived = await archiveExport({
      headers: tuHeaders,
      query: `kind=class_report_pdf&dateKey=${DATE_KEY}&filename=laporan-kelas-semua-2026-08-17.pdf`,
      contentType: EXPORT_CONTENT_TYPES.class_report_pdf,
      body: pdfBytes,
    });
    expect(tuArchived.status).toBe(201);

    const homeroomHeaders = await makeStaffAuthHeaders({
      uid: "staff-wali-hendro",
      name: "Hendro Wijaya, S.Pd.",
      username: "hendro.wali",
      roles: ["homeroom_teacher"],
    });
    const homeroomArchived = await archiveExport({
      headers: homeroomHeaders,
      query: `kind=class_report_pdf&dateKey=${DATE_KEY}&filename=laporan-kelas-wali-2026-08-17.pdf`,
      contentType: EXPORT_CONTENT_TYPES.class_report_pdf,
      body: pdfBytes,
    });
    expect(homeroomArchived.status).toBe(201);

    const unassignedHeaders = await makeStaffAuthHeaders({
      uid: "staff-wali-tanpa-kelas",
      name: "Wali Tanpa Kelas",
      username: "wali.kosong",
      roles: ["homeroom_teacher"],
    });
    const unassignedDenied = await archiveExport({
      headers: unassignedHeaders,
      query: `kind=class_report_pdf&dateKey=${DATE_KEY}&filename=laporan-kelas-kosong-2026-08-17.pdf`,
      contentType: EXPORT_CONTENT_TYPES.class_report_pdf,
      body: pdfBytes,
    });
    expect(unassignedDenied.status).toBe(403);
  });

  it("menolak nama berkas yang memuat jalur dan berkas kosong", async () => {
    const tuHeaders = await makeStaffAuthHeaders({
      uid: "staff-tu-siti",
      name: "Siti Rahmawati",
      username: "siti.tu",
      roles: ["tu"],
    });

    const traversal = await archiveExport({
      headers: tuHeaders,
      query: "kind=students_pdf&filename=../rahasia.pdf",
      contentType: EXPORT_CONTENT_TYPES.students_pdf,
      body: new TextEncoder().encode("%PDF-1.4"),
    });
    expect(traversal.status).toBe(400);
    expect(r2Objects.size).toBe(0);

    const empty = await archiveExport({
      headers: tuHeaders,
      query: "kind=students_pdf&filename=daftar-siswa.pdf",
      contentType: EXPORT_CONTENT_TYPES.students_pdf,
      body: new Uint8Array(),
    });
    expect(empty.status).toBe(400);
  });
});
