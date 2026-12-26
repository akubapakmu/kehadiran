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

/**
 * ABS-14: cadangan berkala data sekolah ke R2 `backups/` (D-17, D-25).
 * Hanya admin. Worker yang menulis dan menyajikan berkas. UI tidak menyebut R2.
 */
export const BACKUP_TRIGGERS = ["manual", "scheduled"] as const;
export const BackupTriggerSchema = z.enum(BACKUP_TRIGGERS);
export type BackupTrigger = z.infer<typeof BackupTriggerSchema>;

export const BACKUP_TRIGGER_LABELS: Record<BackupTrigger, string> = {
  manual: "Dibuat admin",
  scheduled: "Cadangan bulanan",
};

/** Simpan cadangan selama 3 tahun (D-25). */
export const BACKUP_RETENTION_DAYS = 1095;

/**
 * Cron UTC 15.00 pada tanggal 28-31. Handler hanya menulis cadangan
 * pada hari terakhir bulan menurut zona waktu sekolah (22.00 Asia/Jakarta).
 */
export const BACKUP_CRON_UTC = "0 15 28-31 * *";

export const BACKUP_FILE_NAMES = [
  "manifest.json",
  "snapshot.json",
  "students.csv",
  "staff.csv",
  "attendance.csv",
] as const;
export const BackupFileNameSchema = z.enum(BACKUP_FILE_NAMES);
export type BackupFileName = z.infer<typeof BackupFileNameSchema>;

export const BACKUP_FILE_LABELS: Record<BackupFileName, string> = {
  "manifest.json": "Ringkasan cadangan",
  "snapshot.json": "Salinan lengkap JSON",
  "students.csv": "Daftar siswa CSV",
  "staff.csv": "Daftar staf CSV",
  "attendance.csv": "Catatan kehadiran CSV",
};

export const BACKUP_FILE_CONTENT_TYPES: Record<BackupFileName, string> = {
  "manifest.json": "application/json; charset=utf-8",
  "snapshot.json": "application/json; charset=utf-8",
  "students.csv": "text/csv; charset=utf-8",
  "staff.csv": "text/csv; charset=utf-8",
  "attendance.csv": "text/csv; charset=utf-8",
};

export const BackupIdSchema = z
  .string()
  .trim()
  .regex(
    /^(bulanan-\d{4}-\d{2}|harian-\d{4}-\d{2}-\d{2}|manual-\d{8}T\d{6}Z)$/,
    "Kode cadangan tidak dikenali.",
  );

export const BackupCountsSchema = z.object({
  staff: z.number().int().nonnegative(),
  students: z.number().int().nonnegative(),
  classes: z.number().int().nonnegative(),
  classAssignments: z.number().int().nonnegative(),
  holidays: z.number().int().nonnegative(),
  attendanceEntries: z.number().int().nonnegative(),
  attendanceChanges: z.number().int().nonnegative(),
});
export type BackupCounts = z.infer<typeof BackupCountsSchema>;

export const BackupFileInfoSchema = z.object({
  name: BackupFileNameSchema,
  contentType: z.string().min(1),
  bytes: z.number().int().nonnegative(),
});
export type BackupFileInfo = z.infer<typeof BackupFileInfoSchema>;

export const BackupManifestSchema = z.object({
  id: BackupIdSchema,
  createdAt: z.string().min(1),
  schoolDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  trigger: BackupTriggerSchema,
  actorUid: z.string().nullable(),
  actorName: z.string().nullable(),
  academicYear: z.string().min(1),
  schoolName: z.string().min(1),
  counts: BackupCountsSchema,
  files: z.array(BackupFileInfoSchema),
});
export type BackupManifest = z.infer<typeof BackupManifestSchema>;

export const BackupSummarySchema = BackupManifestSchema;
export type BackupSummary = z.infer<typeof BackupSummarySchema>;

export const BackupListResponseSchema = z.object({
  backups: z.array(BackupSummarySchema),
  latest: BackupSummarySchema.nullable(),
  retentionDays: z.literal(BACKUP_RETENTION_DAYS),
});
export type BackupListResponse = z.infer<typeof BackupListResponseSchema>;

export const BackupCreateResponseSchema = z.object({
  backup: BackupSummarySchema,
  reusedExisting: z.boolean(),
});
export type BackupCreateResponse = z.infer<typeof BackupCreateResponseSchema>;

export function scheduledBackupId(schoolDate: string): string {
  return `bulanan-${schoolDate.slice(0, 7)}`;
}

/** `schoolDate` memakai format `YYYY-MM-DD` di zona waktu sekolah. */
export function isLastSchoolDayOfMonth(schoolDate: string): boolean {
  const year = Number(schoolDate.slice(0, 4));
  const month = Number(schoolDate.slice(5, 7));
  const day = Number(schoolDate.slice(8, 10));
  if (!year || !month || !day) {
    return false;
  }
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day === lastDay;
}

export function manualBackupId(now: Date): string {
  const iso = now
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
  return `manual-${iso}`;
}
