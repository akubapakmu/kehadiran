import type { AttendanceEntryRecord, AttendanceRejectionCode } from "@shared/attendance";
import { WEEKDAY_LABELS, type Weekday } from "@shared/domain";

export type PendingAttendanceSubmission =
  | {
      source: "qr_scan";
      nisn: string;
    }
  | {
      source: "manual";
      nisn: string;
      reason: string;
    };

export type ScanFeedbackState =
  | {
      kind: "idle";
    }
  | {
      kind: "submitting";
      submission: PendingAttendanceSubmission;
    }
  | {
      kind: "recorded";
      entry: AttendanceEntryRecord;
    }
  | {
      kind: "already_recorded";
      entry: AttendanceEntryRecord;
    }
  | {
      kind: "rejected";
      code: AttendanceRejectionCode | "INVALID_QR_PAYLOAD";
      rawValue: string;
      message: string;
      source: "qr_scan" | "manual";
    }
  | {
      kind: "unconfirmed_network";
      submission: PendingAttendanceSubmission;
      detail: string;
    };

const INDONESIAN_MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

/**
 * Menyusun label tanggal Bahasa Indonesia langsung dari `dateKey` (`YYYY-MM-DD`) dan
 * `weekday` yang dihitung Worker dalam zona waktu sekolah, sehingga tampilan tidak
 * bergeser meski jam/zona waktu perangkat klien berbeda.
 */
export function formatSchoolDateLong(dateKey: string, weekday: Weekday): string {
  const parts = dateKey.split("-");
  const year = parts[0] ?? "";
  const monthIndex = Number(parts[1] ?? "0") - 1;
  const dayNumber = Number(parts[2] ?? "0");
  const monthName = INDONESIAN_MONTHS[monthIndex];

  if (!year || !monthName || !Number.isFinite(dayNumber) || dayNumber <= 0) {
    return `${WEEKDAY_LABELS[weekday]}, ${dateKey}`;
  }

  return `${WEEKDAY_LABELS[weekday]}, ${dayNumber} ${monthName} ${year}`;
}

export function formatSchoolTime(value: string | null | undefined): string {
  if (!value) {
    return "--.--";
  }
  return value.replace(":", ".");
}
