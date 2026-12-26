import { z } from "zod";
import { NisnSchema, normalizeClassId } from "./domain.ts";
import { AcademicYearSchema, DateKeySchema } from "./schemas.ts";

export const STUDENT_GENDERS = ["L", "P"] as const;
export const StudentGenderSchema = z.enum(STUDENT_GENDERS);
export type StudentGender = z.infer<typeof StudentGenderSchema>;

export const STUDENT_GENDER_LABELS: Record<StudentGender, string> = {
  L: "Laki-laki",
  P: "Perempuan",
};

export function normalizeStudentName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

export function normalizeStudentNameLower(name: string): string {
  return normalizeStudentName(name).toLowerCase();
}

/**
 * D-33: ID dokumen kelas terikat tahun ajaran aktif: `{tahun-ajaran}_{kunci-kelas}`
 * Contoh: `makeClassDocId("2026/2027", "7A")` -> `"2026-2027_7a"`
 */
export function makeClassDocId(academicYear: string, className: string): string {
  const normalizedYear = academicYear.trim().replace(/\//g, "-");
  const classKey = normalizeClassId(className);
  if (!normalizedYear || !classKey) {
    throw new Error("Nama kelas atau tahun ajaran tidak valid untuk menyusun ID kelas.");
  }
  return `${normalizedYear}_${classKey}`;
}

export const ClassNameSchema = z
  .string()
  .trim()
  .min(1, "Nama kelas wajib diisi.")
  .max(40, "Nama kelas maksimal 40 karakter.")
  .refine(
    (value) => normalizeClassId(value).length > 0,
    "Nama kelas harus memuat minimal satu huruf atau angka.",
  );

export const ClassRecordSchema = z.object({
  id: z.string().min(1),
  name: ClassNameSchema,
  academicYear: AcademicYearSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ClassRecord = z.infer<typeof ClassRecordSchema>;

export const ClassSummarySchema = ClassRecordSchema.extend({
  studentCount: z.number().int().nonnegative(),
  activeStudentCount: z.number().int().nonnegative(),
});
export type ClassSummary = z.infer<typeof ClassSummarySchema>;

export const CreateClassInputSchema = z.object({
  name: ClassNameSchema,
});
export type CreateClassInput = z.infer<typeof CreateClassInputSchema>;

export const UpdateClassInputSchema = z.object({
  name: ClassNameSchema,
});
export type UpdateClassInput = z.infer<typeof UpdateClassInputSchema>;

export const StudentNameSchema = z
  .string()
  .trim()
  .min(2, "Nama lengkap siswa minimal 2 karakter.")
  .max(120, "Nama lengkap siswa maksimal 120 karakter.");

export const OptionalNisSchema = z.union([
  z.string().trim().max(32, "NIS lokal maksimal 32 karakter."),
  z.null(),
]);

export const OptionalBirthDateInputSchema = z.union([z.literal(""), DateKeySchema, z.null()]);

export const StudentRecordSchema = z.object({
  id: z.string().min(1),
  nisn: NisnSchema,
  nis: z.string().nullable(),
  name: z.string().min(1),
  nameLower: z.string().min(1),
  gender: StudentGenderSchema,
  birthDate: DateKeySchema.nullable(),
  classId: z.string().min(1),
  className: z.string().min(1),
  academicYear: AcademicYearSchema,
  active: z.boolean(),
  lastAttendanceDate: DateKeySchema.nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  createdBy: z.string(),
  updatedBy: z.string(),
});
export type StudentRecord = z.infer<typeof StudentRecordSchema>;

export const StudentNisnIndexDocSchema = z.object({
  nisn: NisnSchema,
  studentId: z.string().min(1),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type StudentNisnIndexDoc = z.infer<typeof StudentNisnIndexDocSchema>;

export const CreateStudentInputSchema = z.object({
  nisn: NisnSchema,
  nis: OptionalNisSchema.optional(),
  name: StudentNameSchema,
  gender: StudentGenderSchema,
  birthDate: OptionalBirthDateInputSchema.optional(),
  classId: z.string().trim().min(1, "Kelas wajib dipilih."),
  active: z.boolean(),
});
export type CreateStudentInput = z.infer<typeof CreateStudentInputSchema>;

export const UpdateStudentInputSchema = z.object({
  nisn: NisnSchema.optional(),
  nis: OptionalNisSchema.optional(),
  name: StudentNameSchema.optional(),
  gender: StudentGenderSchema.optional(),
  birthDate: OptionalBirthDateInputSchema.optional(),
  classId: z.string().trim().min(1, "Kelas wajib dipilih.").optional(),
  active: z.boolean().optional(),
});
export type UpdateStudentInput = z.infer<typeof UpdateStudentInputSchema>;

export const MoveStudentsInputSchema = z.object({
  studentIds: z
    .array(z.string().trim().min(1))
    .min(1, "Pilih minimal satu siswa untuk dipindahkan.")
    .max(500, "Maksimal 500 siswa dalam satu kali pemindahan kelas."),
  targetClassId: z.string().trim().min(1, "Kelas tujuan wajib dipilih."),
});
export type MoveStudentsInput = z.infer<typeof MoveStudentsInputSchema>;

export const STUDENT_ACTIVE_FILTERS = ["all", "active", "inactive"] as const;
export const StudentActiveFilterSchema = z.enum(STUDENT_ACTIVE_FILTERS);
export type StudentActiveFilter = z.infer<typeof StudentActiveFilterSchema>;

export const STUDENT_SORT_FIELDS = ["name", "nisn", "className"] as const;
export const StudentSortFieldSchema = z.enum(STUDENT_SORT_FIELDS);
export type StudentSortField = z.infer<typeof StudentSortFieldSchema>;

export const SORT_DIRECTIONS = ["asc", "desc"] as const;
export const SortDirectionSchema = z.enum(SORT_DIRECTIONS);
export type SortDirection = z.infer<typeof SortDirectionSchema>;

export const StudentListQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  classId: z.string().trim().max(120).optional(),
  active: StudentActiveFilterSchema.optional(),
  sort: StudentSortFieldSchema.optional(),
  dir: SortDirectionSchema.optional(),
  cursor: z.string().trim().max(512).optional(),
  limit: z
    .string()
    .trim()
    .regex(/^(all|\d+)$/, "Batas jumlah baris harus berupa angka bulat positif atau all.")
    .optional(),
});
export type StudentListQuery = z.infer<typeof StudentListQuerySchema>;

export const StudentListResponseSchema = z.object({
  students: z.array(StudentRecordSchema),
  nextCursor: z.string().nullable(),
  totalCount: z.number().int().nonnegative(),
  filteredCount: z.number().int().nonnegative(),
  academicYear: AcademicYearSchema,
});
export type StudentListResponse = z.infer<typeof StudentListResponseSchema>;

export const STUDENT_IMPORT_COLUMNS = [
  { key: "nisn", header: "NISN", required: true, textFormat: true },
  { key: "nis", header: "NIS", required: false, textFormat: true },
  { key: "name", header: "Nama Lengkap", required: true, textFormat: false },
  { key: "className", header: "Kelas", required: true, textFormat: false },
  { key: "gender", header: "Jenis Kelamin", required: true, textFormat: false },
  { key: "birthDate", header: "Tanggal Lahir", required: false, textFormat: false },
  { key: "status", header: "Status Aktif", required: false, textFormat: false },
] as const;

export type StudentImportColumnKey = (typeof STUDENT_IMPORT_COLUMNS)[number]["key"];

export const RawStudentImportRowSchema = z.object({
  rowNumber: z.number().int().min(1),
  nisn: z.string(),
  nis: z.string().optional(),
  name: z.string(),
  className: z.string(),
  gender: z.string(),
  birthDate: z.string().optional(),
  status: z.string().optional(),
});
export type RawStudentImportRow = z.infer<typeof RawStudentImportRowSchema>;

export const ImportPreviewInputSchema = z.object({
  fileName: z.string().trim().min(1).max(200).optional(),
  rows: z
    .array(RawStudentImportRowSchema)
    .min(1, "Berkas impor tidak memuat baris data siswa.")
    .max(5000, "Maksimal 5.000 baris siswa dalam satu kali impor."),
});
export type ImportPreviewInput = z.infer<typeof ImportPreviewInputSchema>;

export const NormalizedImportStudentSchema = z.object({
  nisn: NisnSchema,
  nis: z.string().nullable(),
  name: z.string(),
  className: z.string(),
  classId: z.string(),
  gender: StudentGenderSchema,
  birthDate: DateKeySchema.nullable(),
  active: z.boolean(),
});
export type NormalizedImportStudent = z.infer<typeof NormalizedImportStudentSchema>;

export const IMPORT_DIFF_FIELDS = [
  "nis",
  "name",
  "className",
  "gender",
  "birthDate",
  "active",
] as const;
export const ImportDiffFieldSchema = z.enum(IMPORT_DIFF_FIELDS);
export type ImportDiffField = z.infer<typeof ImportDiffFieldSchema>;

export const ImportFieldDiffSchema = z.object({
  field: ImportDiffFieldSchema,
  label: z.string(),
  before: z.string(),
  after: z.string(),
});
export type ImportFieldDiff = z.infer<typeof ImportFieldDiffSchema>;

export const IMPORT_ROW_STATUSES = ["new", "update", "unchanged", "error"] as const;
export const ImportRowStatusSchema = z.enum(IMPORT_ROW_STATUSES);
export type ImportRowStatus = z.infer<typeof ImportRowStatusSchema>;

export const ImportPreviewRowSchema = z.object({
  rowNumber: z.number().int().min(1),
  status: ImportRowStatusSchema,
  raw: RawStudentImportRowSchema,
  normalized: NormalizedImportStudentSchema.nullable(),
  existingStudentId: z.string().nullable(),
  diffs: z.array(ImportFieldDiffSchema),
  errors: z.array(z.string()),
});
export type ImportPreviewRow = z.infer<typeof ImportPreviewRowSchema>;

export const ImportPreviewSummarySchema = z.object({
  totalRows: z.number().int().nonnegative(),
  newCount: z.number().int().nonnegative(),
  updateCount: z.number().int().nonnegative(),
  unchangedCount: z.number().int().nonnegative(),
  errorCount: z.number().int().nonnegative(),
});
export type ImportPreviewSummary = z.infer<typeof ImportPreviewSummarySchema>;

export const ImportPreviewResultSchema = z.object({
  importId: z.string().min(1),
  academicYear: AcademicYearSchema,
  fileName: z.string().nullable(),
  createdAt: z.string(),
  summary: ImportPreviewSummarySchema,
  newClassNames: z.array(z.string()),
  rows: z.array(ImportPreviewRowSchema),
});
export type ImportPreviewResult = z.infer<typeof ImportPreviewResultSchema>;

export const ImportCommitInputSchema = z.object({
  updateNisns: z.array(NisnSchema),
});
export type ImportCommitInput = z.infer<typeof ImportCommitInputSchema>;

export const ImportCommitConflictSchema = z.object({
  rowNumber: z.number().int().min(1),
  nisn: z.string(),
  message: z.string(),
});
export type ImportCommitConflict = z.infer<typeof ImportCommitConflictSchema>;

export const ImportCommitResultSchema = z.object({
  importId: z.string().min(1),
  academicYear: AcademicYearSchema,
  committedAt: z.string(),
  createdCount: z.number().int().nonnegative(),
  updatedCount: z.number().int().nonnegative(),
  skippedUpdateCount: z.number().int().nonnegative(),
  unchangedCount: z.number().int().nonnegative(),
  errorCount: z.number().int().nonnegative(),
  createdClasses: z.array(z.string()),
  conflicts: z.array(ImportCommitConflictSchema),
});
export type ImportCommitResult = z.infer<typeof ImportCommitResultSchema>;
