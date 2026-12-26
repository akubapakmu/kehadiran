import { exportPKCS8, generateKeyPair } from "jose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AttendanceEntryRecord } from "../../shared/attendance.ts";
import type { StaffRole } from "../../shared/domain.ts";
import type { AttendanceReportResponse } from "../../shared/reports.ts";
import {
  DEFAULT_SCHOOL_SETTINGS,
  type HolidayEntry,
  type HomeroomAssignment,
} from "../../shared/schemas.ts";
import type { ClassRecord, StudentNisnIndexDoc, StudentRecord } from "../../shared/students.ts";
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

function makeEntry(
  partial: Pick<
    AttendanceEntryRecord,
    "studentId" | "nisn" | "studentName" | "classId" | "className" | "status"
  > &
    Partial<AttendanceEntryRecord>,
): AttendanceEntryRecord {
  const recordedAt = partial.recordedAt ?? "2026-08-16T23:50:00.000Z";
  return {
    id: partial.studentId,
    dateKey: partial.dateKey ?? "2026-08-17",
    studentId: partial.studentId,
    nisn: partial.nisn,
    studentName: partial.studentName,
    classId: partial.classId,
    className: partial.className,
    academicYear: partial.academicYear ?? "2026/2027",
    status: partial.status,
    arrivalTime: partial.arrivalTime ?? (partial.status === "late" ? "07:12" : "06:50"),
    lateThresholdTime: partial.lateThresholdTime ?? "07:00",
    source: partial.source ?? "qr_scan",
    reason: partial.reason ?? null,
    recordedAt,
    recordedBy: partial.recordedBy ?? "staff-duty-budi",
    recordedByName: partial.recordedByName ?? "Budi Santoso, S.Pd.",
    updatedAt: partial.updatedAt ?? recordedAt,
    updatedBy: partial.updatedBy ?? "staff-duty-budi",
  };
}

describe("Reports API (/api/reports/attendance) rekap kehadiran", () => {
  const PROJECT_ID = "prima-attendance-test";
  const SESSION_SECRET = "abcdef0123456789abcdef0123456789abcdef0123456789";
  const ORIGIN = "https://absensi.contoh.sch.id";

  let docs: Map<string, MockDoc>;
  let env: Cloudflare.Env;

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
    const aisyah = makeEntry({
      studentId: "stu-aisyah",
      nisn: "0091234561",
      studentName: "Aisyah Putri Ramadhani",
      classId: "2026-2027_7a",
      className: "7A",
      status: "present",
      dateKey: "2026-08-17",
    });
    const bima = makeEntry({
      studentId: "stu-bima",
      nisn: "0091234562",
      studentName: "Bima Prasetyo",
      classId: "2026-2027_7a",
      className: "7A",
      status: "late",
      dateKey: "2026-08-17",
    });
    const dimas = makeEntry({
      studentId: "stu-dimas",
      nisn: "0081234564",
      studentName: "Dimas Saputra",
      classId: "2026-2027_8b",
      className: "8B",
      status: "excused",
      arrivalTime: null,
      source: "correction",
      reason: "Surat izin dari orang tua.",
      dateKey: "2026-08-17",
    });
    putDoc(
      "attendanceDays/2026-08-17/entries/stu-aisyah",
      aisyah as unknown as Record<string, unknown>,
    );
    putDoc(
      "attendanceDays/2026-08-17/entries/stu-bima",
      bima as unknown as Record<string, unknown>,
    );
    putDoc(
      "attendanceDays/2026-08-17/entries/stu-dimas",
      dimas as unknown as Record<string, unknown>,
    );
  }

  async function getReport(
    headers: Record<string, string>,
    query = "",
  ): Promise<{ status: number; body: AttendanceReportResponse | { message: string } }> {
    const suffix = query ? `?${query}` : "";
    const response = await app.request(
      `${ORIGIN}/api/reports/attendance${suffix}`,
      { method: "GET", headers: { Cookie: headers.Cookie ?? "" } },
      env,
    );
    return {
      status: response.status,
      body: (await response.json()) as AttendanceReportResponse | { message: string },
    };
  }

  beforeEach(async () => {
    vi.useFakeTimers();
    // Senin, 17 Agustus 2026 pukul 06:50 WIB (Asia/Jakarta = UTC+7)
    vi.setSystemTime(new Date("2026-08-16T23:50:00.000Z"));
    clearGoogleTokenCache();

    docs = new Map();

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

  it("mengizinkan kepala sekolah, TU, wali kelas, dan admin, serta menolak guru piket", async () => {
    seedMondayRecords();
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

    const allowed = [
      {
        uid: "staff-kepsek",
        name: "Kepala Sekolah Contoh",
        username: "kepsek.contoh",
        roles: ["headmaster"] as StaffRole[],
      },
      {
        uid: "staff-tu-siti",
        name: "Siti Rahmawati",
        username: "siti.tu",
        roles: ["tu"] as StaffRole[],
      },
      {
        uid: "staff-wali-hendro",
        name: "Hendro Wijaya, S.Pd.",
        username: "hendro.wali",
        roles: ["homeroom_teacher"] as StaffRole[],
      },
      {
        uid: "staff-admin-rina",
        name: "Rina Kusuma, S.Pd.",
        username: "rina.admin",
        roles: ["admin"] as StaffRole[],
      },
    ];

    for (const staff of allowed) {
      const headers = await makeStaffAuthHeaders(staff);
      const result = await getReport(headers, "dateKey=2026-08-17");
      expect(result.status).toBe(200);
    }

    const dutyHeaders = await makeStaffAuthHeaders({
      uid: "staff-duty-budi",
      name: "Budi Santoso, S.Pd.",
      username: "budi.piket",
      roles: ["duty_teacher"],
    });
    const denied = await getReport(dutyHeaders, "dateKey=2026-08-17");
    expect(denied.status).toBe(403);
    expect(denied.body).toEqual({
      message: "Anda tidak memiliki izin untuk membuka rekap kehadiran.",
    });
    expect(JSON.stringify(denied.body)).not.toMatch(/Firestore|Hono|R2/);
  });

  it("membatasi wali kelas pada kelasnya, termasuk penugasan lama berkunci 7a (D-24)", async () => {
    seedMondayRecords();
    seedAssignment({
      id: "asg-hendro-7a-lama",
      staffUid: "staff-wali-hendro",
      classId: "7a",
      className: "7A",
      academicYear: "2026/2027",
      startDate: "2026-07-15",
      endDate: null,
      active: true,
    });
    seedAssignment({
      id: "asg-wali-lama-7a",
      staffUid: "staff-wali-lama",
      classId: "7a",
      className: "7A",
      academicYear: "2026/2027",
      startDate: "2026-07-15",
      endDate: "2026-08-10",
      active: false,
    });

    const currentHeaders = await makeStaffAuthHeaders({
      uid: "staff-wali-hendro",
      name: "Hendro Wijaya, S.Pd.",
      username: "hendro.wali",
      roles: ["homeroom_teacher"],
    });
    const current = await getReport(currentHeaders, "dateKey=2026-08-17");
    expect(current.status).toBe(200);
    const currentBody = current.body as AttendanceReportResponse;
    expect(currentBody.visibleClasses).toEqual([{ classId: "2026-2027_7a", className: "7A" }]);
    expect(currentBody.rows.map((row) => row.classId)).toEqual(["2026-2027_7a"]);
    expect(currentBody.rows[0]).toMatchObject({
      className: "7A",
      present: 1,
      late: 1,
      recordedCount: 2,
    });

    const otherClass = await getReport(currentHeaders, "dateKey=2026-08-17&classId=2026-2027_8b");
    expect(otherClass.status).toBe(403);
    expect(otherClass.body).toEqual({
      message: "Anda tidak memiliki izin untuk membuka rekap kelas ini.",
    });

    const formerHeaders = await makeStaffAuthHeaders({
      uid: "staff-wali-lama",
      name: "Wali Lama Contoh",
      username: "wali.lama",
      roles: ["homeroom_teacher"],
    });
    const afterPeriod = await getReport(formerHeaders, "dateKey=2026-08-17");
    expect(afterPeriod.status).toBe(200);
    const afterBody = afterPeriod.body as AttendanceReportResponse;
    expect(afterBody.rows).toEqual([]);
    expect(afterBody.visibleClasses).toEqual([]);
    expect(afterBody.totals.recordedCount).toBe(0);

    const afterClassFilter = await getReport(
      formerHeaders,
      "dateKey=2026-08-17&classId=2026-2027_7a",
    );
    expect(afterClassFilter.status).toBe(403);
    expect(afterClassFilter.body).toEqual({
      message: "Anda tidak memiliki izin untuk membuka rekap kelas ini.",
    });

    const duringPeriod = await getReport(formerHeaders, "dateKey=2026-08-10");
    expect(duringPeriod.status).toBe(200);
    const duringBody = duringPeriod.body as AttendanceReportResponse;
    expect(duringBody.visibleClasses).toEqual([{ classId: "2026-2027_7a", className: "7A" }]);
    expect(duringBody.rows).toHaveLength(1);
    expect(duringBody.rows[0]).toMatchObject({
      dateKey: "2026-08-10",
      classId: "2026-2027_7a",
      className: "7A",
      unrecorded: 2,
      recordedCount: 0,
      absent: 0,
    });
  });

  it("menyelaraskan rekap dengan catatan Aisyah, Bima, dan Dimas serta memisahkan Hadir dan Terlambat", async () => {
    seedMondayRecords();
    const headers = await makeStaffAuthHeaders({
      uid: "staff-admin-rina",
      name: "Rina Kusuma, S.Pd.",
      username: "rina.admin",
      roles: ["admin"],
    });

    const result = await getReport(headers, "dateKey=2026-08-17");
    expect(result.status).toBe(200);
    const body = result.body as AttendanceReportResponse;
    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain("Aisyah");
    expect(serialized).not.toContain("Bima");
    expect(serialized).not.toContain("Citra");
    expect(serialized).not.toContain("Dimas");
    expect(serialized).not.toContain("0091234561");
    expect(serialized).not.toContain("0091234562");
    expect(serialized).not.toContain("0081234563");
    expect(serialized).not.toContain("0081234564");

    expect(body.fromDate).toBe("2026-08-17");
    expect(body.toDate).toBe("2026-08-17");
    expect(body.academicYear).toBe("2026/2027");
    expect(body.visibleClasses).toEqual([
      { classId: "2026-2027_7a", className: "7A" },
      { classId: "2026-2027_8b", className: "8B" },
    ]);

    const class7a = body.rows.find((row) => row.classId === "2026-2027_7a");
    const class8b = body.rows.find((row) => row.classId === "2026-2027_8b");
    expect(class7a).toMatchObject({
      dateKey: "2026-08-17",
      className: "7A",
      present: 1,
      late: 1,
      excused: 0,
      sick: 0,
      absent: 0,
      unrecorded: 0,
      recordedCount: 2,
      totalArrivals: 2,
    });
    expect(class8b).toMatchObject({
      dateKey: "2026-08-17",
      className: "8B",
      present: 0,
      late: 0,
      excused: 1,
      sick: 0,
      absent: 0,
      unrecorded: 0,
      recordedCount: 1,
      totalArrivals: 0,
    });
    expect(body.totals).toEqual({
      present: 1,
      late: 1,
      excused: 1,
      sick: 0,
      absent: 0,
      unrecorded: 0,
      recordedCount: 3,
      totalArrivals: 2,
    });
  });

  it("membedakan siswa belum tercatat dari Alfa dan tidak menghitung Citra yang nonaktif", async () => {
    const aisyah = makeEntry({
      studentId: "stu-aisyah",
      nisn: "0091234561",
      studentName: "Aisyah Putri Ramadhani",
      classId: "2026-2027_7a",
      className: "7A",
      status: "present",
    });
    const dimas = makeEntry({
      studentId: "stu-dimas",
      nisn: "0081234564",
      studentName: "Dimas Saputra",
      classId: "2026-2027_8b",
      className: "8B",
      status: "absent",
      arrivalTime: null,
      source: "correction",
      reason: "Tidak masuk tanpa keterangan.",
    });
    putDoc(
      "attendanceDays/2026-08-17/entries/stu-aisyah",
      aisyah as unknown as Record<string, unknown>,
    );
    putDoc(
      "attendanceDays/2026-08-17/entries/stu-dimas",
      dimas as unknown as Record<string, unknown>,
    );

    const headers = await makeStaffAuthHeaders({
      uid: "staff-tu-siti",
      name: "Siti Rahmawati",
      username: "siti.tu",
      roles: ["tu"],
    });
    const result = await getReport(headers, "dateKey=2026-08-17");
    expect(result.status).toBe(200);
    const body = result.body as AttendanceReportResponse;
    const class7a = body.rows.find((row) => row.classId === "2026-2027_7a");
    const class8b = body.rows.find((row) => row.classId === "2026-2027_8b");

    expect(class7a).toMatchObject({
      present: 1,
      late: 0,
      absent: 0,
      unrecorded: 1,
      recordedCount: 1,
      totalArrivals: 1,
    });
    expect(class8b).toMatchObject({
      present: 0,
      absent: 1,
      unrecorded: 0,
      recordedCount: 1,
    });
    expect(body.totals.unrecorded).toBe(1);
    expect(body.totals.absent).toBe(1);
  });

  it("memakai hari ini zona sekolah, filter kelas, dan rentang tanggal termasuk batas 31 hari", async () => {
    seedMondayRecords();
    const tuesdayDimas = makeEntry({
      studentId: "stu-dimas",
      nisn: "0081234564",
      studentName: "Dimas Saputra",
      classId: "2026-2027_8b",
      className: "8B",
      status: "sick",
      arrivalTime: null,
      source: "correction",
      reason: "Surat sakit dari klinik.",
      dateKey: "2026-08-18",
    });
    putDoc(
      "attendanceDays/2026-08-18/entries/stu-dimas",
      tuesdayDimas as unknown as Record<string, unknown>,
    );

    const headers = await makeStaffAuthHeaders({
      uid: "staff-kepsek",
      name: "Kepala Sekolah Contoh",
      username: "kepsek.contoh",
      roles: ["headmaster"],
    });

    const today = await getReport(headers);
    expect(today.status).toBe(200);
    const todayBody = today.body as AttendanceReportResponse;
    expect(todayBody.fromDate).toBe("2026-08-17");
    expect(todayBody.toDate).toBe("2026-08-17");
    expect(todayBody.rows).toHaveLength(2);

    const onlyFrom = await getReport(headers, "fromDate=2026-08-18");
    expect(onlyFrom.status).toBe(200);
    const onlyFromBody = onlyFrom.body as AttendanceReportResponse;
    expect(onlyFromBody.fromDate).toBe("2026-08-18");
    expect(onlyFromBody.toDate).toBe("2026-08-18");

    const filtered = await getReport(headers, "dateKey=2026-08-17&classId=2026-2027_7a");
    expect(filtered.status).toBe(200);
    const filteredBody = filtered.body as AttendanceReportResponse;
    expect(filteredBody.rows).toHaveLength(1);
    expect(filteredBody.rows[0]?.classId).toBe("2026-2027_7a");
    expect(filteredBody.filteredCount).toBe(1);
    expect(filteredBody.totals.recordedCount).toBe(2);

    const ranged = await getReport(headers, "fromDate=2026-08-16&toDate=2026-08-18");
    expect(ranged.status).toBe(200);
    const rangedBody = ranged.body as AttendanceReportResponse;
    expect(rangedBody.rows.map((row) => `${row.dateKey}:${row.className}`)).toEqual([
      "2026-08-18:7A",
      "2026-08-18:8B",
      "2026-08-17:7A",
      "2026-08-17:8B",
    ]);
    expect(rangedBody.rows.some((row) => row.dateKey === "2026-08-16")).toBe(false);

    const tooLong = await getReport(headers, "fromDate=2026-08-01&toDate=2026-09-01");
    expect(tooLong.status).toBe(400);
    expect((tooLong.body as { message: string }).message).toContain("31 hari");
  });

  it("menyertakan hari libur yang sudah punya catatan dan melewati hari libur tanpa catatan", async () => {
    const holiday: HolidayEntry = {
      date: "2026-08-17",
      name: "Hari Kemerdekaan",
      type: "holiday",
      updatedAt: "2026-08-01T00:00:00.000Z",
      updatedBy: "staff-admin-rina",
    };
    putDoc("schoolDays/2026-08-17", holiday as unknown as Record<string, unknown>);

    const headers = await makeStaffAuthHeaders({
      uid: "staff-admin-rina",
      name: "Rina Kusuma, S.Pd.",
      username: "rina.admin",
      roles: ["admin"],
    });

    const skipped = await getReport(headers, "dateKey=2026-08-17");
    expect(skipped.status).toBe(200);
    expect((skipped.body as AttendanceReportResponse).rows).toEqual([]);

    seedMondayRecords();
    const included = await getReport(headers, "dateKey=2026-08-17");
    expect(included.status).toBe(200);
    expect((included.body as AttendanceReportResponse).rows.length).toBeGreaterThan(0);
  });

  it("mengurutkan dan membagi halaman secara stabil, dengan total dari seluruh baris terfilter", async () => {
    seedMondayRecords();
    const tuesdayAisyah = makeEntry({
      studentId: "stu-aisyah",
      nisn: "0091234561",
      studentName: "Aisyah Putri Ramadhani",
      classId: "2026-2027_7a",
      className: "7A",
      status: "present",
      dateKey: "2026-08-18",
    });
    putDoc(
      "attendanceDays/2026-08-18/entries/stu-aisyah",
      tuesdayAisyah as unknown as Record<string, unknown>,
    );

    const headers = await makeStaffAuthHeaders({
      uid: "staff-admin-rina",
      name: "Rina Kusuma, S.Pd.",
      username: "rina.admin",
      roles: ["admin"],
    });

    const first = await getReport(headers, "fromDate=2026-08-17&toDate=2026-08-18&limit=2");
    expect(first.status).toBe(200);
    const firstBody = first.body as AttendanceReportResponse;
    expect(firstBody.filteredCount).toBe(4);
    expect(firstBody.rows).toHaveLength(2);
    expect(firstBody.rows.map((row) => `${row.dateKey}:${row.className}`)).toEqual([
      "2026-08-18:7A",
      "2026-08-18:8B",
    ]);
    expect(firstBody.nextCursor).toBeTruthy();
    expect(firstBody.totals.recordedCount).toBe(4);
    expect(firstBody.totals.unrecorded).toBe(2);

    const second = await getReport(
      headers,
      `fromDate=2026-08-17&toDate=2026-08-18&limit=2&cursor=${encodeURIComponent(firstBody.nextCursor ?? "")}`,
    );
    expect(second.status).toBe(200);
    const secondBody = second.body as AttendanceReportResponse;
    expect(secondBody.rows.map((row) => `${row.dateKey}:${row.className}`)).toEqual([
      "2026-08-17:7A",
      "2026-08-17:8B",
    ]);
    expect(secondBody.nextCursor).toBeNull();
    expect(secondBody.totals).toEqual(firstBody.totals);
    expect(secondBody.filteredCount).toBe(4);

    const invalidCursor = await getReport(headers, "dateKey=2026-08-17&cursor=bukan-cursor");
    expect(invalidCursor.status).toBe(400);
  });
});
