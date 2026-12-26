import { z } from "zod";
import { DateKeySchema } from "./schemas.ts";

/**
 * ABS-09: jenis berkas ekspor. Pembuatan berkas terjadi di browser (D-18).
 * Worker hanya menyajikan data lengkap dan mengarsipkan hasil ke R2 `exports/`.
 */
export const EXPORT_KINDS = [
  "recap_xlsx",
  "recap_pdf",
  "class_report_pdf",
  "students_pdf",
  "classes_pdf",
  "flyer_jpg",
] as const;
export const ExportKindSchema = z.enum(EXPORT_KINDS);
export type ExportKind = z.infer<typeof ExportKindSchema>;

export const EXPORT_KIND_LABELS: Record<ExportKind, string> = {
  recap_xlsx: "Rekap Excel",
  recap_pdf: "Rekap PDF",
  class_report_pdf: "Laporan kelas PDF",
  students_pdf: "Daftar siswa PDF",
  classes_pdf: "Daftar kelas PDF",
  flyer_jpg: "Flyer JPG",
};

export const EXPORT_CONTENT_TYPES: Record<ExportKind, string> = {
  recap_xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  recap_pdf: "application/pdf",
  class_report_pdf: "application/pdf",
  students_pdf: "application/pdf",
  classes_pdf: "application/pdf",
  flyer_jpg: "image/jpeg",
};

export const EXPORT_FILE_EXTENSIONS: Record<ExportKind, string> = {
  recap_xlsx: "xlsx",
  recap_pdf: "pdf",
  class_report_pdf: "pdf",
  students_pdf: "pdf",
  classes_pdf: "pdf",
  flyer_jpg: "jpg",
};

/** Peran yang boleh mengunduh tiap jenis berkas. Cakupan kelas tetap dicek Worker. */
export const EXPORT_KIND_ROLES: Record<ExportKind, readonly string[]> = {
  recap_xlsx: ["headmaster", "tu", "homeroom_teacher", "admin"],
  recap_pdf: ["headmaster", "tu", "homeroom_teacher", "admin"],
  class_report_pdf: ["homeroom_teacher", "tu", "headmaster", "admin"],
  students_pdf: ["tu", "admin"],
  classes_pdf: ["tu", "admin"],
  flyer_jpg: ["headmaster", "tu", "homeroom_teacher", "admin"],
};

/** Flyer semua kelas hanya untuk TU, kepala sekolah, dan admin (D-10, D-11). */
export const FLYER_ALL_CLASSES_ROLES = ["headmaster", "tu", "admin"] as const;

export const EXPORT_MAX_BYTES = 8 * 1024 * 1024;

export const LIST_LIMIT_ALL = "all" as const;

export const ListLimitQuerySchema = z
  .string()
  .trim()
  .regex(/^(all|\d+)$/, "Batas jumlah baris harus berupa angka bulat positif atau all.")
  .optional();

export const ArchiveExportQuerySchema = z.object({
  kind: ExportKindSchema,
  dateKey: DateKeySchema.optional(),
  fromDate: DateKeySchema.optional(),
  toDate: DateKeySchema.optional(),
  classId: z.string().trim().max(120).optional(),
  filename: z
    .string()
    .trim()
    .min(1)
    .max(180)
    .regex(
      /^[a-zA-Z0-9._-]+$/,
      "Nama berkas arsip hanya boleh huruf, angka, titik, garis bawah, atau tanda hubung.",
    ),
});
export type ArchiveExportQuery = z.infer<typeof ArchiveExportQuerySchema>;

export const ArchiveExportResultSchema = z.object({
  key: z.string().min(1),
  kind: ExportKindSchema,
  filename: z.string().min(1),
  contentType: z.string().min(1),
  size: z.number().int().positive(),
  archivedAt: z.string().min(1),
});
export type ArchiveExportResult = z.infer<typeof ArchiveExportResultSchema>;

export function canExportKind(roles: readonly string[], kind: ExportKind): boolean {
  return roles.some((role) => EXPORT_KIND_ROLES[kind].includes(role));
}

export function canExportFlyerAllClasses(roles: readonly string[]): boolean {
  return roles.some((role) => (FLYER_ALL_CLASSES_ROLES as readonly string[]).includes(role));
}
