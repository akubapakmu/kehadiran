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
