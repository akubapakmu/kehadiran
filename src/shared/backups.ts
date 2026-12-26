import { z } from "zod";

/**
 * ABS-14: cadangan berkala data sekolah ke R2 `backups/` (D-17, D-25).
 * Hanya admin. Worker yang menulis dan menyajikan berkas. UI tidak menyebut R2.
 */
export const BACKUP_TRIGGERS = ["manual", "scheduled"] as const;
export const BackupTriggerSchema = z.enum(BACKUP_TRIGGERS);
export type BackupTrigger = z.infer<typeof BackupTriggerSchema>;

export const BACKUP_TRIGGER_LABELS: Record<BackupTrigger, string> = {
  manual: "Dibuat admin",
  scheduled: "Cadangan harian",
};

/** Simpan cadangan selama 3 tahun (D-25). */
export const BACKUP_RETENTION_DAYS = 1095;

/** Cron UTC 15.00 = 22.00 Asia/Jakarta. */
export const BACKUP_CRON_UTC = "0 15 * * *";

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
    /^(harian-\d{4}-\d{2}-\d{2}|manual-\d{8}T\d{6}Z)$/,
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
  return `harian-${schoolDate}`;
}

export function manualBackupId(now: Date): string {
  const iso = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  return `manual-${iso}`;
}
