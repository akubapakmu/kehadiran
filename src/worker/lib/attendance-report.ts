import { TZDate } from "@date-fns/tz";
import type { AttendanceEntryRecord, AttendanceVisibleClass } from "../../shared/attendance.ts";
import type { StaffRole, Weekday } from "../../shared/domain.ts";
import {
  assignmentCoversAttendanceDate,
  assignmentMatchesClass,
} from "../../shared/homeroom-scope.ts";
import type {
  AttendanceReportQuery,
  AttendanceReportResponse,
  AttendanceReportRow,
  AttendanceReportSortField,
  AttendanceReportTotals,
} from "../../shared/reports.ts";
import { REPORT_MAX_RANGE_DAYS } from "../../shared/reports.ts";
import type { HomeroomAssignment, SchoolSettings, StaffProfile } from "../../shared/schemas.ts";
import type { ClassRecord, SortDirection } from "../../shared/students.ts";
import {
  hydrateAttendanceEntry,
  resolveSchoolClock,
  resolveSchoolDayStatus,
  type SchoolClockSnapshot,
} from "./attendance-store.ts";
import type { FirestoreClient } from "./firestore.ts";
import { loadSchoolSettings, loadStaffHomeroomAssignments } from "./school-data.ts";
import {
  idCollator,
  loadClassesForAcademicYear,
  loadStudentsForAcademicYear,
  resolvePagedListLimit,
} from "./student-store.ts";

const DEFAULT_REPORT_LIMIT = 25;
const MAX_REPORT_LIMIT = 200;
const JS_DAY_TO_WEEKDAY: readonly Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const SCHOOL_WIDE_REPORT_ROLES: readonly StaffRole[] = ["headmaster", "tu", "admin"];

export interface AttendanceReportCursor {
  v: string;
  dateKey: string;
  classId: string;
}

export type AttendanceReportBuildResult =
  | { ok: true; response: AttendanceReportResponse }
  | { ok: false; status: 400 | 403; message: string };

interface ClassBucket {
  dateKey: string;
  classId: string;
  className: string;
  present: number;
  late: number;
  excused: number;
  sick: number;
  absent: number;
  unrecorded: number;
  recordedCount: number;
}

function emptyTotals(): AttendanceReportTotals {
  return {
    present: 0,
    late: 0,
    excused: 0,
    sick: 0,
    absent: 0,
    unrecorded: 0,
    recordedCount: 0,
    totalArrivals: 0,
  };
}

function hasSchoolWideReportAccess(roles: readonly StaffRole[]): boolean {
  return roles.some((role) => SCHOOL_WIDE_REPORT_ROLES.includes(role));
}

function parseDateKeyParts(dateKey: string): { year: number; month: number; day: number } {
  const [yearRaw, monthRaw, dayRaw] = dateKey.split("-");
  return {
    year: Number(yearRaw),
    month: Number(monthRaw),
    day: Number(dayRaw),
  };
}

function addUtcDays(dateKey: string, days: number): string {
  const parts = parseDateKeyParts(dateKey);
  const next = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));
  return next.toISOString().slice(0, 10);
}

function inclusiveDayCount(fromDate: string, toDate: string): number {
  const from = parseDateKeyParts(fromDate);
  const to = parseDateKeyParts(toDate);
  const fromUtc = Date.UTC(from.year, from.month - 1, from.day);
  const toUtc = Date.UTC(to.year, to.month - 1, to.day);
  return Math.round((toUtc - fromUtc) / 86_400_000) + 1;
}

function listDateKeysInclusive(fromDate: string, toDate: string): string[] {
  const keys: string[] = [];
  let current = fromDate;
  while (current <= toDate) {
    keys.push(current);
    current = addUtcDays(current, 1);
  }
  return keys;
}

function clockForDateKey(dateKey: string, timeZone: string): SchoolClockSnapshot {
  const parts = parseDateKeyParts(dateKey);
  const noon = new TZDate(parts.year, parts.month - 1, parts.day, 12, 0, 0, timeZone);
  const weekday = JS_DAY_TO_WEEKDAY[noon.getDay()] ?? "mon";
  return {
    dateKey,
    timeHHmm: "12:00",
    weekday,
    nowIso: new Date(noon.getTime()).toISOString(),
  };
}

function encodeReportCursor(cursor: AttendanceReportCursor): string {
  const bytes = new TextEncoder().encode(JSON.stringify(cursor));
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decodeReportCursor(raw: string): AttendanceReportCursor | null {
  try {
    const normalized = raw.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Partial<AttendanceReportCursor>;
    if (
      typeof parsed.v !== "string" ||
      typeof parsed.dateKey !== "string" ||
      typeof parsed.classId !== "string" ||
      !parsed.dateKey ||
      !parsed.classId
    ) {
      return null;
    }
    return { v: parsed.v, dateKey: parsed.dateKey, classId: parsed.classId };
  } catch {
    return null;
  }
}

function resolveDateRange(
  query: AttendanceReportQuery,
  todayKey: string,
): { ok: true; fromDate: string; toDate: string } | { ok: false; message: string } {
  const dateKey = query.dateKey?.trim() ?? "";
  const fromRaw = query.fromDate?.trim() ?? "";
  const toRaw = query.toDate?.trim() ?? "";

  let fromDate = todayKey;
  let toDate = todayKey;

  if (dateKey) {
    fromDate = dateKey;
    toDate = dateKey;
  } else if (fromRaw || toRaw) {
    fromDate = fromRaw || toRaw;
    toDate = toRaw || fromRaw;
  }

  if (fromDate > toDate) {
    return {
      ok: false,
      message:
        "Tanggal akhir tidak boleh lebih awal dari tanggal awal. Periksa rentang, lalu coba lagi.",
    };
  }

  const dayCount = inclusiveDayCount(fromDate, toDate);
  if (dayCount > REPORT_MAX_RANGE_DAYS) {
    return {
      ok: false,
      message: `Rentang tanggal rekap maksimal ${REPORT_MAX_RANGE_DAYS} hari. Persempit tanggal awal dan akhir, lalu coba lagi.`,
    };
  }

  return { ok: true, fromDate, toDate };
}

function classFilterMatches(
  filter: string,
  classId: string,
  className: string,
  academicYear: string,
): boolean {
  if (!filter) {
    return true;
  }
  if (classId === filter) {
    return true;
  }
  return assignmentMatchesClass(
    { classId: filter, className: filter, academicYear },
    classId,
    className,
    academicYear,
  );
}

function assignmentCoversClassOnDate(
  assignments: readonly HomeroomAssignment[],
  classId: string,
  className: string,
  dateKey: string,
  academicYear: string,
): boolean {
  return assignments.some(
    (assignment) =>
      assignmentMatchesClass(assignment, classId, className, academicYear) &&
      assignmentCoversAttendanceDate(assignment, dateKey, academicYear),
  );
}

function assignmentCoversClassInRange(
  assignment: HomeroomAssignment,
  dateKeys: readonly string[],
  academicYear: string,
): boolean {
  return dateKeys.some((dateKey) =>
    assignmentCoversAttendanceDate(assignment, dateKey, academicYear),
  );
}

function resolveVisibleClasses(options: {
  schoolWide: boolean;
  classes: readonly ClassRecord[];
  assignments: readonly HomeroomAssignment[];
  academicYear: string;
  dateKeys: readonly string[];
}): AttendanceVisibleClass[] {
  const { schoolWide, classes, assignments, academicYear, dateKeys } = options;
  const visible = new Map<string, AttendanceVisibleClass>();

  if (schoolWide) {
    for (const cls of classes) {
      visible.set(cls.id, { classId: cls.id, className: cls.name });
    }
  } else {
    for (const assignment of assignments) {
      if (!assignmentCoversClassInRange(assignment, dateKeys, academicYear)) {
        continue;
      }
      const matched = classes.find((cls) =>
        assignmentMatchesClass(assignment, cls.id, cls.name, academicYear),
      );
      if (matched) {
        visible.set(matched.id, { classId: matched.id, className: matched.name });
      } else {
        visible.set(assignment.classId, {
          classId: assignment.classId,
          className: assignment.className,
        });
      }
    }
  }

  return [...visible.values()].sort((left, right) => {
    const cmp = idCollator.compare(left.className, right.className);
    return cmp !== 0 ? cmp : left.classId.localeCompare(right.classId);
  });
}

function bucketKey(dateKey: string, classId: string): string {
  return `${dateKey}::${classId}`;
}

function ensureBucket(
  buckets: Map<string, ClassBucket>,
  dateKey: string,
  classId: string,
  className: string,
): ClassBucket {
  const key = bucketKey(dateKey, classId);
  const existing = buckets.get(key);
  if (existing) {
    return existing;
  }
  const created: ClassBucket = {
    dateKey,
    classId,
    className,
    present: 0,
    late: 0,
    excused: 0,
    sick: 0,
    absent: 0,
    unrecorded: 0,
    recordedCount: 0,
  };
  buckets.set(key, created);
  return created;
}

function toReportRow(bucket: ClassBucket): AttendanceReportRow {
  return {
    dateKey: bucket.dateKey,
    classId: bucket.classId,
    className: bucket.className,
    present: bucket.present,
    late: bucket.late,
    excused: bucket.excused,
    sick: bucket.sick,
    absent: bucket.absent,
    unrecorded: bucket.unrecorded,
    recordedCount: bucket.recordedCount,
    totalArrivals: bucket.present + bucket.late,
  };
}

function addRowToTotals(totals: AttendanceReportTotals, row: AttendanceReportRow): void {
  totals.present += row.present;
  totals.late += row.late;
  totals.excused += row.excused;
  totals.sick += row.sick;
  totals.absent += row.absent;
  totals.unrecorded += row.unrecorded;
  totals.recordedCount += row.recordedCount;
  totals.totalArrivals += row.totalArrivals;
}

function getReportSortValue(
  row: AttendanceReportRow,
  sortField: AttendanceReportSortField,
): string {
  if (sortField === "dateKey") {
    return row.dateKey;
  }
  if (sortField === "className") {
    return row.className;
  }
  return String(row[sortField]);
}

function compareReportRows(
  left: AttendanceReportRow,
  right: AttendanceReportRow,
  sortField: AttendanceReportSortField,
  direction: SortDirection,
): number {
  const factor = direction === "asc" ? 1 : -1;

  if (sortField === "dateKey" || sortField === "className") {
    const primary =
      sortField === "dateKey"
        ? left.dateKey.localeCompare(right.dateKey)
        : idCollator.compare(left.className, right.className);
    if (primary !== 0) {
      return factor * primary;
    }
  } else {
    const primary = left[sortField] - right[sortField];
    if (primary !== 0) {
      return factor * primary;
    }
  }

  if (sortField !== "dateKey") {
    const byDate = right.dateKey.localeCompare(left.dateKey);
    if (byDate !== 0) {
      return byDate;
    }
  }

  if (sortField !== "className") {
    const byClassName = idCollator.compare(left.className, right.className);
    if (byClassName !== 0) {
      return byClassName;
    }
  }

  const byDateKey = left.dateKey.localeCompare(right.dateKey);
  if (byDateKey !== 0) {
    return byDateKey;
  }
  return left.classId.localeCompare(right.classId);
}

function paginateReportRows(options: {
  rows: readonly AttendanceReportRow[];
  sortField: AttendanceReportSortField;
  direction: SortDirection;
  limit: number;
  cursor: AttendanceReportCursor | null;
}): { page: AttendanceReportRow[]; nextCursor: string | null } {
  const { rows, sortField, direction, limit, cursor } = options;
  let startIndex = 0;

  if (cursor) {
    const exactIndex = rows.findIndex(
      (row) => row.dateKey === cursor.dateKey && row.classId === cursor.classId,
    );
    if (exactIndex >= 0) {
      startIndex = exactIndex + 1;
    } else {
      const fallbackIndex = rows.findIndex((row) => {
        const compared = compareReportRows(
          row,
          {
            dateKey: cursor.dateKey,
            classId: cursor.classId,
            className: sortField === "className" ? cursor.v : row.className,
            present: sortField === "present" ? Number(cursor.v) : row.present,
            late: sortField === "late" ? Number(cursor.v) : row.late,
            excused: sortField === "excused" ? Number(cursor.v) : row.excused,
            sick: sortField === "sick" ? Number(cursor.v) : row.sick,
            absent: sortField === "absent" ? Number(cursor.v) : row.absent,
            unrecorded: sortField === "unrecorded" ? Number(cursor.v) : row.unrecorded,
            recordedCount: row.recordedCount,
            totalArrivals: row.totalArrivals,
          },
          sortField,
          direction,
        );
        return compared > 0;
      });
      startIndex = fallbackIndex >= 0 ? fallbackIndex : rows.length;
    }
  }

  const page = rows.slice(startIndex, startIndex + limit);
  const hasMore = startIndex + limit < rows.length;
  const lastItem = page[page.length - 1];
  const nextCursor =
    hasMore && lastItem
      ? encodeReportCursor({
          v: getReportSortValue(lastItem, sortField),
          dateKey: lastItem.dateKey,
          classId: lastItem.classId,
        })
      : null;

  return { page: [...page], nextCursor };
}

async function loadDayEntries(
  firestore: FirestoreClient,
  dateKey: string,
): Promise<AttendanceEntryRecord[]> {
  const rows = await firestore.runQuery<Partial<AttendanceEntryRecord>>(
    { from: [{ collectionId: "entries" }] },
    `attendanceDays/${dateKey}`,
  );
  return rows.map((row) => hydrateAttendanceEntry(row.id, row.data));
}

export async function buildAttendanceReport(options: {
  firestore: FirestoreClient;
  staff: StaffProfile;
  query: AttendanceReportQuery;
  now?: Date;
}): Promise<AttendanceReportBuildResult> {
  const { firestore, staff, query } = options;
  const settings: SchoolSettings = await loadSchoolSettings(firestore);
  const todayClock = resolveSchoolClock(options.now ?? new Date(), settings.timezone);
  const range = resolveDateRange(query, todayClock.dateKey);
  if (!range.ok) {
    return { ok: false, status: 400, message: range.message };
  }

  const schoolWide = hasSchoolWideReportAccess(staff.roles);
  const assignments = schoolWide
    ? []
    : await loadStaffHomeroomAssignments(firestore, settings.academicYear, staff.uid);

  const [classes, students] = await Promise.all([
    loadClassesForAcademicYear(firestore, settings.academicYear),
    loadStudentsForAcademicYear(firestore, settings.academicYear),
  ]);

  const dateKeys = listDateKeysInclusive(range.fromDate, range.toDate);
  const visibleClasses = resolveVisibleClasses({
    schoolWide,
    classes,
    assignments,
    academicYear: settings.academicYear,
    dateKeys,
  });

  const classIdFilter = (query.classId ?? "").trim();
  if (classIdFilter && !schoolWide) {
    const allowed = visibleClasses.some((item) =>
      classFilterMatches(classIdFilter, item.classId, item.className, settings.academicYear),
    );
    if (!allowed) {
      return {
        ok: false,
        status: 403,
        message: "Anda tidak memiliki izin untuk membuka rekap kelas ini.",
      };
    }
  }

  const sortField: AttendanceReportSortField = query.sort ?? "dateKey";
  const direction: SortDirection = query.dir ?? (sortField === "dateKey" ? "desc" : "asc");
  const resolvedLimit = resolvePagedListLimit(query.limit, DEFAULT_REPORT_LIMIT, MAX_REPORT_LIMIT);
  const listAll = resolvedLimit.mode === "all";
  const limit = listAll ? 0 : resolvedLimit.limit;

  let decodedCursor: AttendanceReportCursor | null = null;
  if (!listAll && query.cursor && query.cursor.trim().length > 0) {
    decodedCursor = decodeReportCursor(query.cursor.trim());
    if (!decodedCursor) {
      return {
        ok: false,
        status: 400,
        message: "Penanda halaman rekap tidak valid. Muat ulang rekap dari awal.",
      };
    }
  }

  const buckets = new Map<string, ClassBucket>();
  for (const dateKey of dateKeys) {
    const entries = await loadDayEntries(firestore, dateKey);
    const clock = clockForDateKey(dateKey, settings.timezone);
    const dayStatus = await resolveSchoolDayStatus(firestore, settings, clock);
    if (!dayStatus.isSchoolDay && entries.length === 0) {
      continue;
    }

    const recordedStudentIds = new Set(entries.map((entry) => entry.studentId));

    for (const entry of entries) {
      if (
        !schoolWide &&
        !assignmentCoversClassOnDate(
          assignments,
          entry.classId,
          entry.className,
          dateKey,
          settings.academicYear,
        )
      ) {
        continue;
      }

      const bucket = ensureBucket(buckets, dateKey, entry.classId, entry.className);
      bucket.recordedCount += 1;
      if (entry.status === "present") {
        bucket.present += 1;
      } else if (entry.status === "late") {
        bucket.late += 1;
      } else if (entry.status === "excused") {
        bucket.excused += 1;
      } else if (entry.status === "sick") {
        bucket.sick += 1;
      } else if (entry.status === "absent") {
        bucket.absent += 1;
      }
    }

    for (const student of students) {
      if (!student.active) {
        continue;
      }
      if (recordedStudentIds.has(student.id)) {
        continue;
      }
      if (
        !schoolWide &&
        !assignmentCoversClassOnDate(
          assignments,
          student.classId,
          student.className,
          dateKey,
          settings.academicYear,
        )
      ) {
        continue;
      }

      const existing = buckets.get(bucketKey(dateKey, student.classId));
      const bucket = existing ?? ensureBucket(buckets, dateKey, student.classId, student.className);
      bucket.unrecorded += 1;
    }
  }

  const filtered = [...buckets.values()]
    .map(toReportRow)
    .filter((row) =>
      classFilterMatches(classIdFilter, row.classId, row.className, settings.academicYear),
    )
    .sort((left, right) => compareReportRows(left, right, sortField, direction));

  const totals = emptyTotals();
  for (const row of filtered) {
    addRowToTotals(totals, row);
  }

  const paged = listAll
    ? { page: filtered, nextCursor: null }
    : paginateReportRows({
        rows: filtered,
        sortField,
        direction,
        limit,
        cursor: decodedCursor,
      });

  return {
    ok: true,
    response: {
      fromDate: range.fromDate,
      toDate: range.toDate,
      academicYear: settings.academicYear,
      rows: paged.page,
      nextCursor: paged.nextCursor,
      filteredCount: filtered.length,
      totals,
      visibleClasses,
    },
  };
}
