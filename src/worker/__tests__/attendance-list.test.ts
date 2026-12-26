import { exportPKCS8, generateKeyPair } from "jose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  AttendanceChangeRecord,
  AttendanceCorrectionResult,
  AttendanceEntryRecord,
  AttendanceListResponse,
} from "../../shared/attendance.ts";
import type { StaffRole } from "../../shared/domain.ts";
import { DEFAULT_SCHOOL_SETTINGS, type HomeroomAssignment } from "../../shared/schemas.ts";
import type { ClassRecord, StudentNisnIndexDoc, StudentRecord } from "../../shared/students.ts";
import { app } from "../index.ts";
import type { StoredStaffDoc } from "../lib/auth.ts";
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

describe("Attendance list and correction API (ABS-08)", () => {
  const PROJECT_ID = "prima-attendance-test";
  const SESSION_SECRET = "abcdef0123456789abcdef0123456789abcdef0123456789";
  const ORIGIN = "https://absensi.contoh.sch.id";
  const DATE_KEY = "2026-08-17";

  let docs: Map<string, MockDoc>;
  let env: Cloudflare.Env;
  let commitWriteLog: Array<{ paths: string[] }>;

  function putDoc(path: string, data: Record<string, unknown>): void {
    docs.set(path, { fields: encodeFirestoreFields(data) });
  }

  function readDoc<T>(path: string): T | null {
    const raw = docs.get(path);
    if (!raw) {
      return null;
    }
    return decodeFirestoreFields(raw.fields) as T;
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
      "Content-Type": "application/json",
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
    putDoc(`classAssignments/${assignment.id}`, assignment as unknown as Record<string, unknown>);
  }

  function seedEntry(entry: AttendanceEntryRecord): void {
    putDoc(
      `attendanceDays/${entry.dateKey}/entries/${entry.studentId}`,
      entry as unknown as Record<string, unknown>,
    );
  }

  function makeEntry(
    partial: Pick<
      AttendanceEntryRecord,
      "studentId" | "nisn" | "studentName" | "classId" | "className"
    > &
      Partial<AttendanceEntryRecord>,
  ): AttendanceEntryRecord {
    return {
      id: partial.studentId,
      dateKey: partial.dateKey ?? DATE_KEY,
      studentId: partial.studentId,
      nisn: partial.nisn,
      studentName: partial.studentName,
      classId: partial.classId,
      className: partial.className,
      academicYear: "2026/2027",
      status: partial.status ?? "present",
      arrivalTime: partial.arrivalTime === undefined ? "06:50" : partial.arrivalTime,
      lateThresholdTime: "07:00",
      source: partial.source ?? "qr_scan",
      reason: partial.reason ?? null,
      recordedAt: partial.recordedAt ?? "2026-08-16T23:50:00.000Z",
      recordedBy: partial.recordedBy ?? "staff-duty-budi",
      recordedByName: partial.recordedByName ?? "Budi Santoso, S.Pd.",
      updatedAt: partial.updatedAt ?? "2026-08-16T23:50:00.000Z",
      updatedBy: partial.updatedBy ?? "staff-duty-budi",
    };
  }

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-16T23:50:00.000Z"));
    clearGoogleTokenCache();

    docs = new Map();
    commitWriteLog = [];

    const svcKeys = await generateKeyPair("RS256", { extractable: true });
    const svcPkcs8 = await exportPKCS8(svcKeys.privateKey);

    env = {
      STORAGE: {} as R2Bucket,
      FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({
        type: "service_account",
        project_id: PROJECT_ID,
        client_email: "svc@prima-attendance-test.iam.gserviceaccount.com",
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
            const paths: string[] = [];

            for (const write of writes) {
              if (write.update) {
                const rel = write.update.name.slice(dbPrefix.length);
                paths.push(rel);
                const exists = docs.has(rel);
                if (write.currentDocument?.exists === false && exists) {
                  return new Response(
                    JSON.stringify({
                      error: {
                        code: 409,
                        status: "ALREADY_EXISTS",
                        message: `Document already exists: ${rel}`,
                      },
                    }),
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

            commitWriteLog.push({ paths });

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
        }

        return new Response("Not mocked", { status: 404 });
      }),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("menolak guru piket pada GET daftar dan tetap menolak wali kelas/TU pada pindai", async () => {
    const dutyHeaders = await makeStaffAuthHeaders({
      uid: "staff-duty-budi",
      name: "Budi Santoso, S.Pd.",
      username: "budi.piket",
      roles: ["duty_teacher"],
    });
    const homeroomHeaders = await makeStaffAuthHeaders({
      uid: "staff-wali-hendro",
      name: "Hendro Wijaya, S.Pd.",
      username: "hendro.wali",
      roles: ["homeroom_teacher"],
    });
    const tuHeaders = await makeStaffAuthHeaders({
      uid: "staff-tu-siti",
      name: "Siti Rahmawati",
      username: "siti.tu",
      roles: ["tu"],
    });

    const dutyList = await app.request(
      `${ORIGIN}/api/attendance`,
      { method: "GET", headers: { Cookie: dutyHeaders.Cookie ?? "" } },
      env,
    );
    expect(dutyList.status).toBe(403);
    expect(await dutyList.json()).toMatchObject({
      code: "FORBIDDEN",
      message: "Anda tidak memiliki izin untuk melihat daftar absensi.",
    });

    for (const headers of [homeroomHeaders, tuHeaders]) {
      const todayRes = await app.request(
        `${ORIGIN}/api/attendance/today`,
        { method: "GET", headers: { Cookie: headers.Cookie ?? "" } },
        env,
      );
      expect(todayRes.status).toBe(403);

      const scanRes = await app.request(
        `${ORIGIN}/api/attendance/scans`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({ nisn: "0091234561" }),
        },
        env,
      );
      expect(scanRes.status).toBe(403);

      const manualRes = await app.request(
        `${ORIGIN}/api/attendance/manual`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            nisn: "0091234561",
            reason: "Kartu QR tertinggal di rumah.",
          }),
        },
        env,
      );
      expect(manualRes.status).toBe(403);
    }
  });

  it("mengizinkan wali kelas, TU, kepala sekolah, dan admin melihat daftar sesuai peran", async () => {
    seedAssignment({
      id: "asg-hendro-7a",
      staffUid: "staff-wali-hendro",
      classId: "7a",
      className: "7A",
      academicYear: "2026/2027",
      startDate: "2026-07-15",
      endDate: null,
      active: true,
    });
    seedEntry(
      makeEntry({
        studentId: "stu-aisyah",
        nisn: "0091234561",
        studentName: "Aisyah Putri Ramadhani",
        classId: "2026-2027_7a",
        className: "7A",
        status: "present",
        arrivalTime: "06:50",
      }),
    );

    const viewers: Array<{ uid: string; name: string; username: string; roles: StaffRole[] }> = [
      {
        uid: "staff-wali-hendro",
        name: "Hendro Wijaya, S.Pd.",
        username: "hendro.wali",
        roles: ["homeroom_teacher"],
      },
      { uid: "staff-tu-siti", name: "Siti Rahmawati", username: "siti.tu", roles: ["tu"] },
      {
        uid: "staff-kepsek",
        name: "Bambang Sutrisno, M.Pd.",
        username: "bambang.kepsek",
        roles: ["headmaster"],
      },
      {
        uid: "staff-admin-rina",
        name: "Rina Kusuma, S.Pd.",
        username: "rina.admin",
        roles: ["admin"],
      },
    ];

    for (const viewer of viewers) {
      const headers = await makeStaffAuthHeaders(viewer);
      const res = await app.request(
        `${ORIGIN}/api/attendance`,
        { method: "GET", headers: { Cookie: headers.Cookie ?? "" } },
        env,
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as AttendanceListResponse;
      expect(body.dateKey).toBe(DATE_KEY);
      expect(body.rows.length).toBeGreaterThan(0);
    }
  });

  it("menampilkan siswa aktif tanpa catatan sebagai unrecorded, bukan Alfa, dan menyembunyikan siswa nonaktif tanpa catatan", async () => {
    seedEntry(
      makeEntry({
        studentId: "stu-aisyah",
        nisn: "0091234561",
        studentName: "Aisyah Putri Ramadhani",
        classId: "2026-2027_7a",
        className: "7A",
      }),
    );

    const adminHeaders = await makeStaffAuthHeaders({
      uid: "staff-admin-rina",
      name: "Rina Kusuma, S.Pd.",
      username: "rina.admin",
      roles: ["admin"],
    });

    const res = await app.request(
      `${ORIGIN}/api/attendance?dateKey=${DATE_KEY}`,
      { method: "GET", headers: { Cookie: adminHeaders.Cookie ?? "" } },
      env,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as AttendanceListResponse;
    const names = body.rows.map((row) => row.studentName);
    expect(names).toEqual(["Aisyah Putri Ramadhani", "Bima Prasetyo", "Dimas Saputra"]);
    expect(names).not.toContain("Citra Lestari");

    const bima = body.rows.find((row) => row.studentId === "stu-bima");
    expect(bima).toMatchObject({
      kind: "unrecorded",
      status: null,
      arrivalTime: null,
      canCorrect: false,
      nisn: "0091234562",
      className: "7A",
    });
    expect(body.rows.some((row) => row.status === "absent")).toBe(false);
    expect(body.recordedCount).toBe(1);
    expect(body.unrecordedCount).toBe(2);

    seedEntry(
      makeEntry({
        studentId: "stu-citra",
        nisn: "0081234563",
        studentName: "Citra Lestari",
        classId: "2026-2027_8b",
        className: "8B",
        status: "sick",
        arrivalTime: null,
        source: "correction",
        reason: "Surat sakit dari orang tua.",
      }),
    );

    const withInactiveRes = await app.request(
      `${ORIGIN}/api/attendance?dateKey=${DATE_KEY}`,
      { method: "GET", headers: { Cookie: adminHeaders.Cookie ?? "" } },
      env,
    );
    const withInactive = (await withInactiveRes.json()) as AttendanceListResponse;
    expect(withInactive.rows.map((row) => row.studentName)).toContain("Citra Lestari");
    expect(withInactive.rows.find((row) => row.studentId === "stu-citra")).toMatchObject({
      kind: "recorded",
      status: "sick",
    });
  });

  it("membatasi wali kelas aktif ke kelasnya, termasuk penugasan classId pendek, dan wali lama hanya pada periode tugas", async () => {
    seedAssignment({
      id: "asg-hendro-7a",
      staffUid: "staff-wali-hendro",
      classId: "7a",
      className: "7A",
      academicYear: "2026/2027",
      startDate: "2026-07-15",
      endDate: null,
      active: true,
    });
    seedAssignment({
      id: "asg-lama-7a",
      staffUid: "staff-wali-lama",
      classId: "7a",
      className: "7A",
      academicYear: "2026/2027",
      startDate: "2026-07-15",
      endDate: "2026-08-10",
      active: false,
    });
    seedEntry(
      makeEntry({
        studentId: "stu-aisyah",
        nisn: "0091234561",
        studentName: "Aisyah Putri Ramadhani",
        classId: "2026-2027_7a",
        className: "7A",
      }),
    );
    seedEntry(
      makeEntry({
        dateKey: "2026-08-10",
        studentId: "stu-aisyah",
        nisn: "0091234561",
        studentName: "Aisyah Putri Ramadhani",
        classId: "2026-2027_7a",
        className: "7A",
      }),
    );
    seedEntry(
      makeEntry({
        studentId: "stu-dimas",
        nisn: "0081234564",
        studentName: "Dimas Saputra",
        classId: "2026-2027_8b",
        className: "8B",
      }),
    );

    const activeHeaders = await makeStaffAuthHeaders({
      uid: "staff-wali-hendro",
      name: "Hendro Wijaya, S.Pd.",
      username: "hendro.wali",
      roles: ["homeroom_teacher"],
    });
    const formerHeaders = await makeStaffAuthHeaders({
      uid: "staff-wali-lama",
      name: "Sari Wulandari, S.Pd.",
      username: "sari.wali",
      roles: ["homeroom_teacher"],
    });

    const activeRes = await app.request(
      `${ORIGIN}/api/attendance?dateKey=${DATE_KEY}`,
      { method: "GET", headers: { Cookie: activeHeaders.Cookie ?? "" } },
      env,
    );
    expect(activeRes.status).toBe(200);
    const activeBody = (await activeRes.json()) as AttendanceListResponse;
    expect(activeBody.visibleClasses).toEqual([{ classId: "2026-2027_7a", className: "7A" }]);
    expect(activeBody.rows.map((row) => row.studentName)).toEqual([
      "Aisyah Putri Ramadhani",
      "Bima Prasetyo",
    ]);
    expect(activeBody.canCorrectAny).toBe(true);
    expect(activeBody.rows.find((row) => row.studentId === "stu-aisyah")).toMatchObject({
      kind: "recorded",
      canCorrect: true,
    });

    const otherClassRes = await app.request(
      `${ORIGIN}/api/attendance?dateKey=${DATE_KEY}&classId=2026-2027_8b`,
      { method: "GET", headers: { Cookie: activeHeaders.Cookie ?? "" } },
      env,
    );
    expect(otherClassRes.status).toBe(403);

    const formerTodayRes = await app.request(
      `${ORIGIN}/api/attendance?dateKey=${DATE_KEY}`,
      { method: "GET", headers: { Cookie: formerHeaders.Cookie ?? "" } },
      env,
    );
    expect(formerTodayRes.status).toBe(200);
    const formerToday = (await formerTodayRes.json()) as AttendanceListResponse;
    expect(formerToday.rows).toEqual([]);
    expect(formerToday.visibleClasses).toEqual([]);
    expect(formerToday.canCorrectAny).toBe(false);

    const formerPeriodRes = await app.request(
      `${ORIGIN}/api/attendance?dateKey=2026-08-10`,
      { method: "GET", headers: { Cookie: formerHeaders.Cookie ?? "" } },
      env,
    );
    expect(formerPeriodRes.status).toBe(200);
    const formerPeriod = (await formerPeriodRes.json()) as AttendanceListResponse;
    expect(formerPeriod.visibleClasses).toEqual([{ classId: "2026-2027_7a", className: "7A" }]);
    expect(formerPeriod.rows.map((row) => row.studentName)).toEqual([
      "Aisyah Putri Ramadhani",
      "Bima Prasetyo",
    ]);
    expect(formerPeriod.canCorrectAny).toBe(false);
    expect(formerPeriod.rows.find((row) => row.studentId === "stu-aisyah")).toMatchObject({
      kind: "recorded",
      canCorrect: false,
    });
  });

  it("menerapkan filter status, urutan, dan paginasi cursor sebelum memotong halaman", async () => {
    seedEntry(
      makeEntry({
        studentId: "stu-aisyah",
        nisn: "0091234561",
        studentName: "Aisyah Putri Ramadhani",
        classId: "2026-2027_7a",
        className: "7A",
        status: "present",
        arrivalTime: "06:50",
      }),
    );
    seedEntry(
      makeEntry({
        studentId: "stu-bima",
        nisn: "0091234562",
        studentName: "Bima Prasetyo",
        classId: "2026-2027_7a",
        className: "7A",
        status: "late",
        arrivalTime: "07:10",
      }),
    );
    seedEntry(
      makeEntry({
        studentId: "stu-dimas",
        nisn: "0081234564",
        studentName: "Dimas Saputra",
        classId: "2026-2027_8b",
        className: "8B",
        status: "excused",
        arrivalTime: null,
        source: "manual",
        reason: "Izin keluarga.",
      }),
    );

    const tuHeaders = await makeStaffAuthHeaders({
      uid: "staff-tu-siti",
      name: "Siti Rahmawati",
      username: "siti.tu",
      roles: ["tu"],
    });

    const unrecordedRes = await app.request(
      `${ORIGIN}/api/attendance?dateKey=${DATE_KEY}&status=unrecorded`,
      { method: "GET", headers: { Cookie: tuHeaders.Cookie ?? "" } },
      env,
    );
    const unrecordedBody = (await unrecordedRes.json()) as AttendanceListResponse;
    expect(unrecordedBody.rows).toEqual([]);
    expect(unrecordedBody.filteredCount).toBe(0);

    const lateRes = await app.request(
      `${ORIGIN}/api/attendance?dateKey=${DATE_KEY}&status=late`,
      { method: "GET", headers: { Cookie: tuHeaders.Cookie ?? "" } },
      env,
    );
    const lateBody = (await lateRes.json()) as AttendanceListResponse;
    expect(lateBody.rows.map((row) => row.studentName)).toEqual(["Bima Prasetyo"]);

    const classRes = await app.request(
      `${ORIGIN}/api/attendance?dateKey=${DATE_KEY}&classId=2026-2027_7a&sort=arrivalTime&dir=asc`,
      { method: "GET", headers: { Cookie: tuHeaders.Cookie ?? "" } },
      env,
    );
    const classBody = (await classRes.json()) as AttendanceListResponse;
    expect(classBody.rows.map((row) => row.studentName)).toEqual([
      "Aisyah Putri Ramadhani",
      "Bima Prasetyo",
    ]);

    const page1Res = await app.request(
      `${ORIGIN}/api/attendance?dateKey=${DATE_KEY}&sort=studentName&dir=asc&limit=2`,
      { method: "GET", headers: { Cookie: tuHeaders.Cookie ?? "" } },
      env,
    );
    const page1 = (await page1Res.json()) as AttendanceListResponse;
    expect(page1.rows.map((row) => row.studentName)).toEqual([
      "Aisyah Putri Ramadhani",
      "Bima Prasetyo",
    ]);
    expect(page1.nextCursor).toBeTruthy();
    expect(page1.filteredCount).toBe(3);

    const page2Res = await app.request(
      `${ORIGIN}/api/attendance?dateKey=${DATE_KEY}&sort=studentName&dir=asc&limit=2&cursor=${encodeURIComponent(page1.nextCursor ?? "")}`,
      { method: "GET", headers: { Cookie: tuHeaders.Cookie ?? "" } },
      env,
    );
    const page2 = (await page2Res.json()) as AttendanceListResponse;
    expect(page2.rows.map((row) => row.studentName)).toEqual(["Dimas Saputra"]);
    expect(page2.nextCursor).toBeNull();
  });

  it("menolak koreksi TU, kepala sekolah, wali lama, dan alasan yang terlalu pendek", async () => {
    seedAssignment({
      id: "asg-lama-7a",
      staffUid: "staff-wali-lama",
      classId: "7a",
      className: "7A",
      academicYear: "2026/2027",
      startDate: "2026-07-15",
      endDate: "2026-08-10",
      active: false,
    });
    seedEntry(
      makeEntry({
        studentId: "stu-aisyah",
        nisn: "0091234561",
        studentName: "Aisyah Putri Ramadhani",
        classId: "2026-2027_7a",
        className: "7A",
      }),
    );

    const tuHeaders = await makeStaffAuthHeaders({
      uid: "staff-tu-siti",
      name: "Siti Rahmawati",
      username: "siti.tu",
      roles: ["tu"],
    });
    const headmasterHeaders = await makeStaffAuthHeaders({
      uid: "staff-kepsek",
      name: "Bambang Sutrisno, M.Pd.",
      username: "bambang.kepsek",
      roles: ["headmaster"],
    });
    const formerHeaders = await makeStaffAuthHeaders({
      uid: "staff-wali-lama",
      name: "Sari Wulandari, S.Pd.",
      username: "sari.wali",
      roles: ["homeroom_teacher"],
    });
    const adminHeaders = await makeStaffAuthHeaders({
      uid: "staff-admin-rina",
      name: "Rina Kusuma, S.Pd.",
      username: "rina.admin",
      roles: ["admin"],
    });
    const dutyHeaders = await makeStaffAuthHeaders({
      uid: "staff-duty-budi",
      name: "Budi Santoso, S.Pd.",
      username: "budi.piket",
      roles: ["duty_teacher"],
    });

    const dutyCorrect = await app.request(
      `${ORIGIN}/api/attendance/${DATE_KEY}/stu-aisyah`,
      {
        method: "PATCH",
        headers: dutyHeaders,
        body: JSON.stringify({
          status: "excused",
          reason: "Surat izin dari orang tua.",
        }),
      },
      env,
    );
    expect(dutyCorrect.status).toBe(403);

    for (const headers of [tuHeaders, headmasterHeaders]) {
      const res = await app.request(
        `${ORIGIN}/api/attendance/${DATE_KEY}/stu-aisyah`,
        {
          method: "PATCH",
          headers,
          body: JSON.stringify({
            status: "excused",
            reason: "Surat izin dari orang tua.",
          }),
        },
        env,
      );
      expect(res.status).toBe(403);
    }

    const formerRes = await app.request(
      `${ORIGIN}/api/attendance/${DATE_KEY}/stu-aisyah`,
      {
        method: "PATCH",
        headers: formerHeaders,
        body: JSON.stringify({
          status: "excused",
          reason: "Surat izin dari orang tua.",
        }),
      },
      env,
    );
    expect(formerRes.status).toBe(403);
    expect(await formerRes.json()).toMatchObject({ code: "FORBIDDEN" });

    const shortReasonRes = await app.request(
      `${ORIGIN}/api/attendance/${DATE_KEY}/stu-aisyah`,
      {
        method: "PATCH",
        headers: adminHeaders,
        body: JSON.stringify({ status: "excused", reason: "ab" }),
      },
      env,
    );
    expect(shortReasonRes.status).toBe(400);
    expect(await shortReasonRes.json()).toMatchObject({
      message: "Alasan koreksi minimal 3 karakter.",
    });
  });

  it("mengoreksi catatan yang ada dalam satu transaksi bersama audit, tanpa mengubah jam dan kelas", async () => {
    seedAssignment({
      id: "asg-hendro-7a",
      staffUid: "staff-wali-hendro",
      classId: "7a",
      className: "7A",
      academicYear: "2026/2027",
      startDate: "2026-07-15",
      endDate: null,
      active: true,
    });
    seedEntry(
      makeEntry({
        studentId: "stu-bima",
        nisn: "0091234562",
        studentName: "Bima Prasetyo",
        classId: "2026-2027_7a",
        className: "7A",
        status: "late",
        arrivalTime: "07:10",
      }),
    );

    const homeroomHeaders = await makeStaffAuthHeaders({
      uid: "staff-wali-hendro",
      name: "Hendro Wijaya, S.Pd.",
      username: "hendro.wali",
      roles: ["homeroom_teacher"],
    });

    const missingRes = await app.request(
      `${ORIGIN}/api/attendance/${DATE_KEY}/stu-aisyah`,
      {
        method: "PATCH",
        headers: homeroomHeaders,
        body: JSON.stringify({
          status: "excused",
          reason: "Surat izin dari orang tua.",
        }),
      },
      env,
    );
    expect(missingRes.status).toBe(404);
    expect(await missingRes.json()).toMatchObject({ code: "NOT_FOUND" });

    const unchangedRes = await app.request(
      `${ORIGIN}/api/attendance/${DATE_KEY}/stu-bima`,
      {
        method: "PATCH",
        headers: homeroomHeaders,
        body: JSON.stringify({
          status: "late",
          reason: "Tetap terlambat menurut catatan.",
        }),
      },
      env,
    );
    expect(unchangedRes.status).toBe(409);
    expect(await unchangedRes.json()).toMatchObject({ code: "UNCHANGED" });

    vi.setSystemTime(new Date("2026-08-17T02:00:00.000Z"));
    const correctRes = await app.request(
      `${ORIGIN}/api/attendance/${DATE_KEY}/stu-bima`,
      {
        method: "PATCH",
        headers: homeroomHeaders,
        body: JSON.stringify({
          status: "present",
          reason: "  Siswa sudah hadir sebelum bel, pemindai sempat antre.  ",
        }),
      },
      env,
    );
    expect(correctRes.status).toBe(200);
    const correction = (await correctRes.json()) as AttendanceCorrectionResult;
    expect(correction.entry).toMatchObject({
      studentId: "stu-bima",
      studentName: "Bima Prasetyo",
      classId: "2026-2027_7a",
      className: "7A",
      status: "present",
      arrivalTime: "07:10",
      source: "correction",
      reason: "Siswa sudah hadir sebelum bel, pemindai sempat antre.",
      recordedAt: "2026-08-16T23:50:00.000Z",
      recordedBy: "staff-duty-budi",
      updatedBy: "staff-wali-hendro",
      updatedAt: "2026-08-17T02:00:00.000Z",
    });
    expect(correction.change).toMatchObject({
      dateKey: DATE_KEY,
      studentId: "stu-bima",
      actorUid: "staff-wali-hendro",
      actorName: "Hendro Wijaya, S.Pd.",
      changedAt: "2026-08-17T02:00:00.000Z",
      reason: "Siswa sudah hadir sebelum bel, pemindai sempat antre.",
      before: {
        status: "late",
        arrivalTime: "07:10",
        source: "qr_scan",
        reason: null,
      },
      after: {
        status: "present",
        arrivalTime: "07:10",
        source: "correction",
        reason: "Siswa sudah hadir sebelum bel, pemindai sempat antre.",
      },
    });

    const storedEntry = readDoc<AttendanceEntryRecord>(
      `attendanceDays/${DATE_KEY}/entries/stu-bima`,
    );
    expect(storedEntry?.status).toBe("present");
    expect(storedEntry?.arrivalTime).toBe("07:10");
    expect(storedEntry?.classId).toBe("2026-2027_7a");
    expect(storedEntry?.source).toBe("correction");

    const changeDocs = Array.from(docs.keys()).filter((key) =>
      key.startsWith(`attendanceDays/${DATE_KEY}/entries/stu-bima/changes/`),
    );
    expect(changeDocs).toHaveLength(1);
    const storedChange = readDoc<AttendanceChangeRecord>(changeDocs[0] ?? "");
    expect(storedChange?.before.status).toBe("late");
    expect(storedChange?.after.status).toBe("present");

    const correctionCommit = commitWriteLog.find(
      (entry) =>
        entry.paths.includes(`attendanceDays/${DATE_KEY}/entries/stu-bima`) &&
        entry.paths.some((path) => path.includes("/changes/")),
    );
    expect(correctionCommit).toBeTruthy();

    const otherClassHeaders = await makeStaffAuthHeaders({
      uid: "staff-wali-hendro",
      name: "Hendro Wijaya, S.Pd.",
      username: "hendro.wali",
      roles: ["homeroom_teacher"],
    });
    seedEntry(
      makeEntry({
        studentId: "stu-dimas",
        nisn: "0081234564",
        studentName: "Dimas Saputra",
        classId: "2026-2027_8b",
        className: "8B",
      }),
    );
    const otherClassCorrect = await app.request(
      `${ORIGIN}/api/attendance/${DATE_KEY}/stu-dimas`,
      {
        method: "PATCH",
        headers: otherClassHeaders,
        body: JSON.stringify({
          status: "sick",
          reason: "Surat sakit dari orang tua.",
        }),
      },
      env,
    );
    expect(otherClassCorrect.status).toBe(403);

    const adminHeaders = await makeStaffAuthHeaders({
      uid: "staff-admin-rina",
      name: "Rina Kusuma, S.Pd.",
      username: "rina.admin",
      roles: ["admin"],
    });
    const adminCorrect = await app.request(
      `${ORIGIN}/api/attendance/${DATE_KEY}/stu-dimas`,
      {
        method: "PATCH",
        headers: adminHeaders,
        body: JSON.stringify({
          status: "sick",
          reason: "Surat sakit dari orang tua.",
        }),
      },
      env,
    );
    expect(adminCorrect.status).toBe(200);
    const adminBody = (await adminCorrect.json()) as AttendanceCorrectionResult;
    expect(adminBody.entry).toMatchObject({
      studentId: "stu-dimas",
      studentName: "Dimas Saputra",
      classId: "2026-2027_8b",
      status: "sick",
      source: "correction",
      updatedBy: "staff-admin-rina",
    });
  });
});
