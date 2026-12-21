import { z } from "zod";

export const STAFF_ROLES = [
  "admin",
  "headmaster",
  "tu",
  "duty_teacher",
  "homeroom_teacher",
] as const;

export const StaffRoleSchema = z.enum(STAFF_ROLES);
export type StaffRole = z.infer<typeof StaffRoleSchema>;

export const STAFF_ROLE_LABELS: Record<StaffRole, string> = {
  admin: "Admin",
  headmaster: "Kepala Sekolah",
  tu: "Tata Usaha (TU)",
  duty_teacher: "Guru Piket",
  homeroom_teacher: "Wali Kelas",
};

export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export const WeekdaySchema = z.enum(WEEKDAYS);
export type Weekday = z.infer<typeof WeekdaySchema>;

export const WEEKDAY_LABELS: Record<Weekday, string> = {
  mon: "Senin",
  tue: "Selasa",
  wed: "Rabu",
  thu: "Kamis",
  fri: "Jumat",
  sat: "Sabtu",
  sun: "Minggu",
};

export const ATTENDANCE_STATUSES = ["present", "late", "excused", "sick", "absent"] as const;

export const AttendanceStatusSchema = z.enum(ATTENDANCE_STATUSES);
export type AttendanceStatus = z.infer<typeof AttendanceStatusSchema>;

export const ATTENDANCE_SOURCES = ["qr_scan", "manual", "correction"] as const;
export const AttendanceSourceSchema = z.enum(ATTENDANCE_SOURCES);
export type AttendanceSource = z.infer<typeof AttendanceSourceSchema>;

/**
 * NISN disimpan sebagai string tepat 10 digit agar angka nol di depan tetap utuh.
 */
export const NisnSchema = z
  .string()
  .trim()
  .regex(/^\d{10}$/, "NISN harus terdiri dari tepat 10 digit angka.");

export const R2_PREFIXES = {
  schoolAssets: "school-assets",
  exports: "exports",
  imports: "imports",
  students: "students",
  backups: "backups",
} as const;

export type R2PrefixKey = keyof typeof R2_PREFIXES;
export type R2PrefixValue = (typeof R2_PREFIXES)[R2PrefixKey];

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidIanaTimezone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat(undefined, { timeZone });
    return true;
  } catch {
    return false;
  }
}

/**
 * D-23: Datang tepat pada jam batas tetap berstatus Hadir;
 * status Terlambat berlaku setelah melewati jam batas.
 */
export function evaluateArrivalStatus(
  arrivalHHmm: string,
  thresholdHHmm: string,
): "present" | "late" {
  return arrivalHHmm <= thresholdHHmm ? "present" : "late";
}

/**
 * D-23: Pemindaian ditolak pada hari libur atau di luar hari efektif sekolah.
 */
export function isEffectiveSchoolDay(
  weekday: Weekday,
  effectiveDays: readonly Weekday[],
  isHoliday: boolean,
): boolean {
  return !isHoliday && effectiveDays.includes(weekday);
}

export function normalizeClassId(className: string): string {
  return className
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
