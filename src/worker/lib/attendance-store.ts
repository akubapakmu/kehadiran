import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import type {
  AttendanceClosedReasonType,
  AttendanceEntryRecord,
  AttendanceErrorResponse,
  AttendanceRecordResult,
  AttendanceTodayContext,
} from "../../shared/attendance.ts";
import {
  type AttendanceSource,
  type AttendanceStatus,
  evaluateArrivalStatus,
  isEffectiveSchoolDay,
  WEEKDAY_LABELS,
  type Weekday,
} from "../../shared/domain.ts";
import type { HolidayEntry, SchoolSettings, StaffProfile } from "../../shared/schemas.ts";
import { type FirestoreClient, FirestoreConflictError } from "./firestore.ts";
import { loadSchoolSettings } from "./school-data.ts";
import { findStudentByNisn } from "./students.ts";

const JS_DAY_TO_WEEKDAY: readonly Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MAX_ATTENDANCE_TX_ATTEMPTS = 4;
const RECENT_ENTRIES_LIMIT = 20;

export interface SchoolClockSnapshot {
  dateKey: string;
  timeHHmm: string;
  weekday: Weekday;
  nowIso: string;
}

export interface SchoolDayStatus {
  isSchoolDay: boolean;
  isHoliday: boolean;
  holidayName: string | null;
  closedReasonType: AttendanceClosedReasonType | null;
  closedReasonMessage: string | null;
}

export function resolveSchoolClock(now: Date, timeZone: string): SchoolClockSnapshot {
  const tzNow = new TZDate(now, timeZone);
  const weekday = JS_DAY_TO_WEEKDAY[tzNow.getDay()] ?? "mon";

  return {
    dateKey: format(tzNow, "yyyy-MM-dd"),
    timeHHmm: format(tzNow, "HH:mm"),
    weekday,
    nowIso: now.toISOString(),
  };
}

export async function resolveSchoolDayStatus(
  firestore: FirestoreClient,
  settings: SchoolSettings,
  clock: SchoolClockSnapshot,
): Promise<SchoolDayStatus> {
  const holidaySnap = await firestore.getDocument<Partial<HolidayEntry>>(
    `schoolDays/${clock.dateKey}`,
  );
  const isHoliday = Boolean(holidaySnap.exists && holidaySnap.data?.type === "holiday");
  const holidayName = isHoliday
    ? holidaySnap.data?.name && holidaySnap.data.name.trim().length > 0
      ? holidaySnap.data.name.trim()
      : "Hari libur sekolah"
    : null;

  const isSchoolDay = isEffectiveSchoolDay(clock.weekday, settings.effectiveDays, isHoliday);
  if (isSchoolDay) {
    return {
      isSchoolDay: true,
      isHoliday: false,
      holidayName: null,
      closedReasonType: null,
      closedReasonMessage: null,
    };
  }

  if (isHoliday) {
    return {
      isSchoolDay: false,
      isHoliday: true,
      holidayName,
      closedReasonType: "holiday",
      closedReasonMessage: `Pencatatan kehadiran ditutup karena hari ini terdaftar sebagai hari libur sekolah (${holidayName}).`,
    };
  }

  return {
    isSchoolDay: false,
    isHoliday: false,
    holidayName: null,
    closedReasonType: "non_effective_day",
    closedReasonMessage: `Pencatatan kehadiran ditutup karena hari ${WEEKDAY_LABELS[clock.weekday]} bukan hari efektif sekolah.`,
  };
}

function normalizeAttendanceStatus(raw: unknown): AttendanceStatus {
  if (
    raw === "present" ||
    raw === "late" ||
    raw === "excused" ||
    raw === "sick" ||
    raw === "absent"
  ) {
    return raw;
  }
  return "present";
}

function normalizeAttendanceSource(raw: unknown): AttendanceSource {
  if (raw === "qr_scan" || raw === "manual" || raw === "correction") {
    return raw;
  }
  return "qr_scan";
}

export function hydrateAttendanceEntry(
  docId: string,
  raw: Partial<AttendanceEntryRecord>,
): AttendanceEntryRecord {
  return {
    id: raw.id ?? docId,
    dateKey: String(raw.dateKey ?? ""),
    studentId: String(raw.studentId ?? docId),
    nisn: String(raw.nisn ?? ""),
    studentName: String(raw.studentName ?? ""),
    classId: String(raw.classId ?? ""),
    className: String(raw.className ?? ""),
    academicYear: String(raw.academicYear ?? ""),
    status: normalizeAttendanceStatus(raw.status),
    arrivalTime:
      raw.arrivalTime && String(raw.arrivalTime).trim().length > 0
        ? String(raw.arrivalTime).trim()
        : null,
    lateThresholdTime: String(raw.lateThresholdTime ?? "07:00"),
    source: normalizeAttendanceSource(raw.source),
    reason: raw.reason && String(raw.reason).trim().length > 0 ? String(raw.reason).trim() : null,
    recordedAt: String(raw.recordedAt ?? ""),
    recordedBy: String(raw.recordedBy ?? ""),
    recordedByName: String(raw.recordedByName ?? ""),
    updatedAt: String(raw.updatedAt ?? raw.recordedAt ?? ""),
    updatedBy: String(raw.updatedBy ?? raw.recordedBy ?? ""),
  };
}

export async function getTodayAttendanceContext(
  firestore: FirestoreClient,
  now: Date = new Date(),
): Promise<AttendanceTodayContext> {
  const settings = await loadSchoolSettings(firestore);
  const clock = resolveSchoolClock(now, settings.timezone);
  const dayStatus = await resolveSchoolDayStatus(firestore, settings, clock);

  const entryRows = await firestore.runQuery<Partial<AttendanceEntryRecord>>(
    { from: [{ collectionId: "entries" }] },
    `attendanceDays/${clock.dateKey}`,
  );

  let present = 0;
  let late = 0;
  const entries: AttendanceEntryRecord[] = [];

  for (const row of entryRows) {
    const entry = hydrateAttendanceEntry(row.id, row.data);
    entries.push(entry);
    if (entry.status === "present") {
      present += 1;
    } else if (entry.status === "late") {
      late += 1;
    }
  }

  entries.sort((a, b) => {
    const byRecordedAt = b.recordedAt.localeCompare(a.recordedAt);
    if (byRecordedAt !== 0) {
      return byRecordedAt;
    }
    return a.studentName.localeCompare(b.studentName, "id");
  });

  return {
    dateKey: clock.dateKey,
    weekday: clock.weekday,
    serverTimeHHmm: clock.timeHHmm,
    timezone: settings.timezone,
    academicYear: settings.academicYear,
    schoolName: settings.schoolName,
    lateThresholdTime: settings.lateThresholdTime,
    isSchoolDay: dayStatus.isSchoolDay,
    closedReasonType: dayStatus.closedReasonType,
    closedReasonMessage: dayStatus.closedReasonMessage,
    holidayName: dayStatus.holidayName,
    counts: {
      present,
      late,
      totalArrivals: present + late,
    },
    recentEntries: entries.slice(0, RECENT_ENTRIES_LIMIT),
  };
}

export interface RecordDailyArrivalParams {
  firestore: FirestoreClient;
  actor: Pick<StaffProfile, "uid" | "name">;
  nisn: string;
  source: "qr_scan" | "manual";
  reason: string | null;
  now?: Date;
}

export type RecordDailyArrivalOutcome =
  | {
      kind: "recorded";
      httpStatus: 201;
      payload: AttendanceRecordResult;
    }
  | {
      kind: "already_recorded";
      httpStatus: 200;
      payload: AttendanceRecordResult;
    }
  | {
      kind: "rejected";
      httpStatus: 404 | 422;
      error: AttendanceErrorResponse;
    };

export async function recordDailyArrival(
  params: RecordDailyArrivalParams,
): Promise<RecordDailyArrivalOutcome> {
  const { firestore, actor, nisn, source } = params;
  const trimmedReason = source === "manual" && params.reason !== null ? params.reason.trim() : null;

  const settings = await loadSchoolSettings(firestore);
  const clock = resolveSchoolClock(params.now ?? new Date(), settings.timezone);
  const dayStatus = await resolveSchoolDayStatus(firestore, settings, clock);

  if (!dayStatus.isSchoolDay) {
    return {
      kind: "rejected",
      httpStatus: 422,
      error: {
        code: "NOT_SCHOOL_DAY",
        message:
          dayStatus.closedReasonMessage ??
          "Pencatatan kehadiran ditolak karena hari ini bukan hari sekolah aktif.",
      },
    };
  }

  for (let attempt = 1; attempt <= MAX_ATTENDANCE_TX_ATTEMPTS; attempt += 1) {
    try {
      return await firestore.runTransaction<RecordDailyArrivalOutcome>(async (tx) => {
        const student = await findStudentByNisn(tx, nisn);
        if (!student) {
          return {
            kind: "rejected",
            httpStatus: 404,
            error: {
              code: "STUDENT_NOT_FOUND",
              message: "NISN siswa tidak terdaftar.",
            },
          };
        }

        if (!student.active) {
          return {
            kind: "rejected",
            httpStatus: 422,
            error: {
              code: "STUDENT_INACTIVE",
              message: "Siswa berstatus nonaktif dan tidak dapat dicatat kehadirannya.",
            },
          };
        }

        const entryPath = `attendanceDays/${clock.dateKey}/entries/${student.id}`;
        const existingSnap = await tx.get<Partial<AttendanceEntryRecord>>(entryPath);
        if (existingSnap.exists && existingSnap.data) {
          return {
            kind: "already_recorded",
            httpStatus: 200,
            payload: {
              outcome: "already_recorded",
              entry: hydrateAttendanceEntry(student.id, existingSnap.data),
            },
          };
        }

        const status = evaluateArrivalStatus(clock.timeHHmm, settings.lateThresholdTime);
        const entry: AttendanceEntryRecord = {
          id: student.id,
          dateKey: clock.dateKey,
          studentId: student.id,
          nisn: student.nisn,
          studentName: student.name,
          classId: student.classId,
          className: student.className,
          academicYear: student.academicYear || settings.academicYear,
          status,
          arrivalTime: clock.timeHHmm,
          lateThresholdTime: settings.lateThresholdTime,
          source,
          reason: trimmedReason,
          recordedAt: clock.nowIso,
          recordedBy: actor.uid,
          recordedByName: actor.name,
          updatedAt: clock.nowIso,
          updatedBy: actor.uid,
        };

        tx.create(entryPath, entry);
        tx.update(`students/${student.id}`, {
          lastAttendanceDate: clock.dateKey,
          updatedAt: clock.nowIso,
        });

        return {
          kind: "recorded",
          httpStatus: 201,
          payload: {
            outcome: "recorded",
            entry,
          },
        };
      });
    } catch (error) {
      if (error instanceof FirestoreConflictError && attempt < MAX_ATTENDANCE_TX_ATTEMPTS) {
        continue;
      }
      throw error;
    }
  }

  throw new FirestoreConflictError(
    "Gagal menyelesaikan transaksi pencatatan kehadiran setelah beberapa percobaan.",
  );
}
