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
