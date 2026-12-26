import { z } from "zod";
import { AttendanceVisibleClassSchema } from "./attendance.ts";
import { AcademicYearSchema, DateKeySchema } from "./schemas.ts";
import { SortDirectionSchema } from "./students.ts";

export const REPORTS_ACCESS_ROLES = ["headmaster", "tu", "homeroom_teacher", "admin"] as const;

export const REPORT_MAX_RANGE_DAYS = 31;

export const ATTENDANCE_REPORT_SORT_FIELDS = [
  "dateKey",
  "className",
  "present",
  "late",
  "excused",
  "sick",
  "absent",
  "unrecorded",
] as const;
export const AttendanceReportSortFieldSchema = z.enum(ATTENDANCE_REPORT_SORT_FIELDS);
export type AttendanceReportSortField = z.infer<typeof AttendanceReportSortFieldSchema>;

export const AttendanceReportQuerySchema = z.object({
  dateKey: DateKeySchema.optional(),
  fromDate: DateKeySchema.optional(),
  toDate: DateKeySchema.optional(),
  classId: z.string().trim().max(120).optional(),
  sort: AttendanceReportSortFieldSchema.optional(),
  dir: SortDirectionSchema.optional(),
  cursor: z.string().trim().max(512).optional(),
  limit: z
    .string()
    .trim()
    .regex(/^\d+$/, "Batas jumlah baris harus berupa angka bulat positif.")
    .optional(),
});
export type AttendanceReportQuery = z.infer<typeof AttendanceReportQuerySchema>;

export const AttendanceReportRowSchema = z.object({
  dateKey: DateKeySchema,
  classId: z.string().min(1),
  className: z.string().min(1),
  present: z.number().int().nonnegative(),
  late: z.number().int().nonnegative(),
  excused: z.number().int().nonnegative(),
  sick: z.number().int().nonnegative(),
  absent: z.number().int().nonnegative(),
  unrecorded: z.number().int().nonnegative(),
  recordedCount: z.number().int().nonnegative(),
  totalArrivals: z.number().int().nonnegative(),
});
export type AttendanceReportRow = z.infer<typeof AttendanceReportRowSchema>;

export const AttendanceReportTotalsSchema = z.object({
  present: z.number().int().nonnegative(),
  late: z.number().int().nonnegative(),
  excused: z.number().int().nonnegative(),
  sick: z.number().int().nonnegative(),
  absent: z.number().int().nonnegative(),
  unrecorded: z.number().int().nonnegative(),
  recordedCount: z.number().int().nonnegative(),
  totalArrivals: z.number().int().nonnegative(),
});
export type AttendanceReportTotals = z.infer<typeof AttendanceReportTotalsSchema>;

export const AttendanceReportResponseSchema = z.object({
  fromDate: DateKeySchema,
  toDate: DateKeySchema,
  academicYear: AcademicYearSchema,
  rows: z.array(AttendanceReportRowSchema),
  nextCursor: z.string().nullable(),
  filteredCount: z.number().int().nonnegative(),
  totals: AttendanceReportTotalsSchema,
  visibleClasses: z.array(AttendanceVisibleClassSchema),
});
export type AttendanceReportResponse = z.infer<typeof AttendanceReportResponseSchema>;
