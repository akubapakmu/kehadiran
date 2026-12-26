import { z } from "zod";
import {
  type AttendanceSource,
  AttendanceSourceSchema,
  type AttendanceStatus,
  AttendanceStatusSchema,
  NisnSchema,
  WeekdaySchema,
} from "./domain.ts";
import { AcademicYearSchema, DateKeySchema, TimeHHmmSchema } from "./schemas.ts";
import { SortDirectionSchema } from "./students.ts";

export const ATTENDANCE_STATUS_LABELS: Record<AttendanceStatus, string> = {
  present: "Hadir",
  late: "Terlambat",
  excused: "Izin",
  sick: "Sakit",
  absent: "Alfa",
};

export const ATTENDANCE_SOURCE_LABELS: Record<AttendanceSource, string> = {
  qr_scan: "Pindai QR",
  manual: "Manual NISN",
  correction: "Koreksi wali kelas",
};

export const AttendanceEntryRecordSchema = z.object({
  id: z.string().min(1),
  dateKey: DateKeySchema,
  studentId: z.string().min(1),
  nisn: NisnSchema,
  studentName: z.string().min(1),
  classId: z.string().min(1),
  className: z.string().min(1),
  academicYear: AcademicYearSchema,
  status: AttendanceStatusSchema,
  arrivalTime: TimeHHmmSchema.nullable(),
  lateThresholdTime: TimeHHmmSchema,
  source: AttendanceSourceSchema,
  reason: z.string().nullable(),
  recordedAt: z.string(),
  recordedBy: z.string().min(1),
  recordedByName: z.string().min(1),
  updatedAt: z.string(),
  updatedBy: z.string().min(1),
});
export type AttendanceEntryRecord = z.infer<typeof AttendanceEntryRecordSchema>;

export const ScanAttendanceInputSchema = z.object({
  nisn: NisnSchema,
});
export type ScanAttendanceInput = z.infer<typeof ScanAttendanceInputSchema>;

/**
 * D-35: Pencatatan manual oleh guru piket mewajibkan alasan teks bebas 3-300 karakter.
 */
export const ManualAttendanceReasonSchema = z
  .string()
  .trim()
  .min(3, "Alasan pencatatan manual minimal 3 karakter.")
  .max(300, "Alasan pencatatan manual maksimal 300 karakter.");

export const ManualAttendanceInputSchema = z.object({
  nisn: NisnSchema,
  reason: ManualAttendanceReasonSchema,
});
export type ManualAttendanceInput = z.infer<typeof ManualAttendanceInputSchema>;

export const ATTENDANCE_RECORD_OUTCOMES = ["recorded", "already_recorded"] as const;
export const AttendanceRecordOutcomeSchema = z.enum(ATTENDANCE_RECORD_OUTCOMES);
export type AttendanceRecordOutcome = z.infer<typeof AttendanceRecordOutcomeSchema>;

export const AttendanceRecordResultSchema = z.object({
  outcome: AttendanceRecordOutcomeSchema,
  entry: AttendanceEntryRecordSchema,
});
export type AttendanceRecordResult = z.infer<typeof AttendanceRecordResultSchema>;

export const ATTENDANCE_REJECTION_CODES = [
  "INVALID_NISN",
  "STUDENT_NOT_FOUND",
  "STUDENT_INACTIVE",
  "NOT_SCHOOL_DAY",
  "FORBIDDEN",
] as const;
export const AttendanceRejectionCodeSchema = z.enum(ATTENDANCE_REJECTION_CODES);
export type AttendanceRejectionCode = z.infer<typeof AttendanceRejectionCodeSchema>;

export const AttendanceErrorResponseSchema = z.object({
  code: AttendanceRejectionCodeSchema,
  message: z.string(),
});
export type AttendanceErrorResponse = z.infer<typeof AttendanceErrorResponseSchema>;

export const AttendanceTodayCountsSchema = z.object({
  present: z.number().int().nonnegative(),
  late: z.number().int().nonnegative(),
  totalArrivals: z.number().int().nonnegative(),
});
export type AttendanceTodayCounts = z.infer<typeof AttendanceTodayCountsSchema>;

export const AttendanceClosedReasonTypeSchema = z.enum(["holiday", "non_effective_day"]);
export type AttendanceClosedReasonType = z.infer<typeof AttendanceClosedReasonTypeSchema>;

export const AttendanceTodayContextSchema = z.object({
  dateKey: DateKeySchema,
  weekday: WeekdaySchema,
  serverTimeHHmm: TimeHHmmSchema,
  timezone: z.string().min(1),
  academicYear: AcademicYearSchema,
  schoolName: z.string().min(1),
  lateThresholdTime: TimeHHmmSchema,
  isSchoolDay: z.boolean(),
  closedReasonType: AttendanceClosedReasonTypeSchema.nullable(),
  closedReasonMessage: z.string().nullable(),
  holidayName: z.string().nullable(),
  counts: AttendanceTodayCountsSchema,
  recentEntries: z.array(AttendanceEntryRecordSchema),
});
export type AttendanceTodayContext = z.infer<typeof AttendanceTodayContextSchema>;

export const ATTENDANCE_LIST_ROLES = ["homeroom_teacher", "tu", "headmaster", "admin"] as const;
export const ATTENDANCE_CORRECTION_ROLES = ["homeroom_teacher", "admin"] as const;
export const ATTENDANCE_SCAN_ROLES = ["duty_teacher", "admin"] as const;

export const ATTENDANCE_LIST_STATUS_FILTERS = [
  "all",
  "present",
  "late",
  "excused",
  "sick",
  "absent",
  "unrecorded",
] as const;
export const AttendanceListStatusFilterSchema = z.enum(ATTENDANCE_LIST_STATUS_FILTERS);
export type AttendanceListStatusFilter = z.infer<typeof AttendanceListStatusFilterSchema>;

export const ATTENDANCE_LIST_SORT_FIELDS = ["arrivalTime", "studentName"] as const;
export const AttendanceListSortFieldSchema = z.enum(ATTENDANCE_LIST_SORT_FIELDS);
export type AttendanceListSortField = z.infer<typeof AttendanceListSortFieldSchema>;

export const AttendanceListQuerySchema = z.object({
  dateKey: DateKeySchema.optional(),
  classId: z.string().trim().max(120).optional(),
  status: AttendanceListStatusFilterSchema.optional(),
  sort: AttendanceListSortFieldSchema.optional(),
  dir: SortDirectionSchema.optional(),
  cursor: z.string().trim().max(512).optional(),
  limit: z
    .string()
    .trim()
    .regex(/^\d+$/, "Batas jumlah baris harus berupa angka bulat positif.")
    .optional(),
});
export type AttendanceListQuery = z.infer<typeof AttendanceListQuerySchema>;

export const AttendanceVisibleClassSchema = z.object({
  classId: z.string().min(1),
  className: z.string().min(1),
});
export type AttendanceVisibleClass = z.infer<typeof AttendanceVisibleClassSchema>;

export const AttendanceListRecordedRowSchema = AttendanceEntryRecordSchema.extend({
  kind: z.literal("recorded"),
  canCorrect: z.boolean(),
});
export type AttendanceListRecordedRow = z.infer<typeof AttendanceListRecordedRowSchema>;

export const AttendanceListUnrecordedRowSchema = z.object({
  kind: z.literal("unrecorded"),
  id: z.string().min(1),
  dateKey: DateKeySchema,
  studentId: z.string().min(1),
  nisn: NisnSchema,
  studentName: z.string().min(1),
  classId: z.string().min(1),
  className: z.string().min(1),
  academicYear: AcademicYearSchema,
  status: z.null(),
  arrivalTime: z.null(),
  canCorrect: z.literal(false),
});
export type AttendanceListUnrecordedRow = z.infer<typeof AttendanceListUnrecordedRowSchema>;

export const AttendanceListRowSchema = z.discriminatedUnion("kind", [
  AttendanceListRecordedRowSchema,
  AttendanceListUnrecordedRowSchema,
]);
export type AttendanceListRow = z.infer<typeof AttendanceListRowSchema>;

export const AttendanceListResponseSchema = z.object({
  dateKey: DateKeySchema,
  academicYear: AcademicYearSchema,
  rows: z.array(AttendanceListRowSchema),
  nextCursor: z.string().nullable(),
  filteredCount: z.number().int().nonnegative(),
  recordedCount: z.number().int().nonnegative(),
  unrecordedCount: z.number().int().nonnegative(),
  visibleClasses: z.array(AttendanceVisibleClassSchema),
  canCorrectAny: z.boolean(),
});
export type AttendanceListResponse = z.infer<typeof AttendanceListResponseSchema>;

/**
 * Alasan koreksi wali kelas: teks bebas 3-300 karakter, selaras D-35, tanpa chip pilihan cepat.
 */
export const AttendanceCorrectionReasonSchema = z
  .string()
  .trim()
  .min(3, "Alasan koreksi minimal 3 karakter.")
  .max(300, "Alasan koreksi maksimal 300 karakter.");

export const AttendanceCorrectionInputSchema = z.object({
  status: AttendanceStatusSchema,
  reason: AttendanceCorrectionReasonSchema,
});
export type AttendanceCorrectionInput = z.infer<typeof AttendanceCorrectionInputSchema>;

export const AttendanceChangeSnapshotSchema = z.object({
  status: AttendanceStatusSchema,
  arrivalTime: TimeHHmmSchema.nullable(),
  source: AttendanceSourceSchema,
  reason: z.string().nullable(),
});
export type AttendanceChangeSnapshot = z.infer<typeof AttendanceChangeSnapshotSchema>;

export const AttendanceChangeRecordSchema = z.object({
  id: z.string().min(1),
  dateKey: DateKeySchema,
  studentId: z.string().min(1),
  actorUid: z.string().min(1),
  actorName: z.string().min(1),
  changedAt: z.string().min(1),
  reason: AttendanceCorrectionReasonSchema,
  before: AttendanceChangeSnapshotSchema,
  after: AttendanceChangeSnapshotSchema,
});
export type AttendanceChangeRecord = z.infer<typeof AttendanceChangeRecordSchema>;

export const AttendanceCorrectionResultSchema = z.object({
  entry: AttendanceEntryRecordSchema,
  change: AttendanceChangeRecordSchema,
});
export type AttendanceCorrectionResult = z.infer<typeof AttendanceCorrectionResultSchema>;

export const ATTENDANCE_CORRECTION_ERROR_CODES = [
  "FORBIDDEN",
  "NOT_FOUND",
  "UNCHANGED",
  "INVALID_DATE",
] as const;
export const AttendanceCorrectionErrorCodeSchema = z.enum(ATTENDANCE_CORRECTION_ERROR_CODES);
export type AttendanceCorrectionErrorCode = z.infer<typeof AttendanceCorrectionErrorCodeSchema>;
