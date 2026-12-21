import { z } from "zod";
import { isValidIanaTimezone, StaffRoleSchema, type Weekday, WeekdaySchema } from "./domain.ts";

export const UsernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Username minimal 3 karakter.")
  .max(32, "Username maksimal 32 karakter.")
  .regex(
    /^[a-z0-9._-]+$/,
    "Username hanya boleh berisi huruf kecil, angka, titik, garis bawah, atau tanda hubung.",
  );

export const OptionalEmailSchema = z.union([
  z.literal(""),
  z.string().trim().toLowerCase().pipe(z.email("Format email Google tidak valid.")),
]);

export const TimeHHmmSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Gunakan format jam JJ:mm (contoh: 07:00).");

export const DateKeySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Gunakan format tanggal YYYY-MM-DD.")
  .refine((value) => {
    const [yearRaw, monthRaw, dayRaw] = value.split("-");
    const year = Number(yearRaw);
    const month = Number(monthRaw);
    const day = Number(dayRaw);
    const date = new Date(Date.UTC(year, month - 1, day));
    return (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    );
  }, "Tanggal kalender tidak valid.");

export const AcademicYearSchema = z
  .string()
  .trim()
  .regex(/^\d{4}\/\d{4}$/, "Gunakan format tahun ajaran YYYY/YYYY (contoh: 2026/2027).")
  .refine((value) => {
    const [startRaw, endRaw] = value.split("/");
    return Number(endRaw) === Number(startRaw) + 1;
  }, "Tahun akhir harus tepat 1 tahun setelah tahun awal.");

export const IanaTimezoneSchema = z
  .string()
  .trim()
  .min(1, "Zona waktu wajib diisi.")
  .refine((tz) => isValidIanaTimezone(tz), "Zona waktu IANA tidak valid.");

export const SchoolSettingsSchema = z.object({
  schoolName: z.string().trim().min(2, "Nama sekolah minimal 2 karakter.").max(120),
  timezone: IanaTimezoneSchema,
  lateThresholdTime: TimeHHmmSchema,
  effectiveDays: z.array(WeekdaySchema).min(1, "Pilih minimal satu hari efektif sekolah.").max(7),
  academicYear: AcademicYearSchema,
  logoLandscapeKey: z.string().nullable(),
  logoSquareKey: z.string().nullable(),
});
export type SchoolSettings = z.infer<typeof SchoolSettingsSchema>;

export const DEFAULT_SCHOOL_SETTINGS: SchoolSettings = {
  schoolName: "SMP Negeri 1 Dawe Kudus",
  timezone: "Asia/Jakarta",
  lateThresholdTime: "07:00",
  effectiveDays: ["mon", "tue", "wed", "thu", "fri", "sat"] satisfies Weekday[],
  academicYear: "2026/2027",
  logoLandscapeKey: null,
  logoSquareKey: null,
};

export const UpdateSchoolSettingsSchema = z.object({
  schoolName: z.string().trim().min(2, "Nama sekolah minimal 2 karakter.").max(120),
  timezone: IanaTimezoneSchema,
  lateThresholdTime: TimeHHmmSchema,
  effectiveDays: z.array(WeekdaySchema).min(1, "Pilih minimal satu hari efektif sekolah.").max(7),
  academicYear: AcademicYearSchema,
  logoLandscapeKey: z.string().nullable().optional(),
  logoSquareKey: z.string().nullable().optional(),
});
export type UpdateSchoolSettingsInput = z.infer<typeof UpdateSchoolSettingsSchema>;

export const HolidayEntrySchema = z.object({
  date: DateKeySchema,
  name: z.string().trim().min(2).max(120),
  type: z.literal("holiday"),
  updatedAt: z.string(),
  updatedBy: z.string(),
});
export type HolidayEntry = z.infer<typeof HolidayEntrySchema>;

export const UpsertHolidayInputSchema = z.object({
  date: DateKeySchema,
  name: z.string().trim().min(2, "Nama hari libur minimal 2 karakter.").max(120),
});
export type UpsertHolidayInput = z.infer<typeof UpsertHolidayInputSchema>;

export const HomeroomAssignmentSchema = z.object({
  id: z.string().min(1),
  staffUid: z.string().min(1),
  classId: z.string().min(1),
  className: z.string().min(1),
  academicYear: AcademicYearSchema,
  startDate: DateKeySchema,
  endDate: DateKeySchema.nullable(),
  active: z.boolean(),
});
export type HomeroomAssignment = z.infer<typeof HomeroomAssignmentSchema>;

export const StaffProfileSchema = z.object({
  uid: z.string().min(1),
  name: z.string().min(1),
  username: z.string().min(1),
  allowedGoogleEmail: z.string().nullable(),
  hasPassword: z.boolean(),
  roles: z.array(StaffRoleSchema).min(1),
  active: z.boolean(),
  homeroomClassName: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type StaffProfile = z.infer<typeof StaffProfileSchema>;

export const UsernameLoginInputSchema = z.object({
  username: z.string().trim().min(1, "Username wajib diisi.").max(64),
  password: z.string().min(1, "Kata sandi wajib diisi.").max(128),
});
export type UsernameLoginInput = z.infer<typeof UsernameLoginInputSchema>;

export const GoogleLoginInputSchema = z.object({
  idToken: z.string().trim().min(1, "Token autentikasi Google tidak ditemukan."),
});
export type GoogleLoginInput = z.infer<typeof GoogleLoginInputSchema>;

export const BootstrapAdminInputSchema = z.object({
  schoolName: z.string().trim().min(2, "Nama sekolah minimal 2 karakter.").max(120),
  adminName: z.string().trim().min(2, "Nama lengkap Admin minimal 2 karakter.").max(120),
  username: UsernameSchema,
  password: z.string().min(8, "Kata sandi minimal 8 karakter.").max(128),
  allowedGoogleEmail: OptionalEmailSchema,
  googleIdToken: z.string().trim().optional(),
});
export type BootstrapAdminInput = z.infer<typeof BootstrapAdminInputSchema>;

export const CreateStaffInputSchema = z
  .object({
    name: z.string().trim().min(2, "Nama staf minimal 2 karakter.").max(120),
    username: UsernameSchema,
    password: z.string().max(128),
    allowedGoogleEmail: OptionalEmailSchema,
    roles: z.array(StaffRoleSchema).min(1, "Pilih minimal satu peran."),
    active: z.boolean(),
    homeroomClassName: z.string().trim().max(40),
  })
  .superRefine((data, ctx) => {
    const hasPassword = data.password.length > 0;
    const hasGoogle = data.allowedGoogleEmail.trim().length > 0;

    if (hasPassword && data.password.length < 8) {
      ctx.addIssue({
        code: "custom",
        path: ["password"],
        message: "Kata sandi minimal 8 karakter.",
      });
    }

    if (!hasPassword && !hasGoogle) {
      ctx.addIssue({
        code: "custom",
        path: ["password"],
        message: "Isi kata sandi minimal 8 karakter atau email Google yang diizinkan.",
      });
    }
  });
export type CreateStaffInput = z.infer<typeof CreateStaffInputSchema>;

export const UpdateStaffInputSchema = z
  .object({
    name: z.string().trim().min(2, "Nama staf minimal 2 karakter.").max(120).optional(),
    username: UsernameSchema.optional(),
    password: z.string().max(128).optional(),
    allowedGoogleEmail: OptionalEmailSchema.optional(),
    roles: z.array(StaffRoleSchema).min(1, "Pilih minimal satu peran.").optional(),
    active: z.boolean().optional(),
    homeroomClassName: z.string().trim().max(40).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.password !== undefined && data.password.length > 0 && data.password.length < 8) {
      ctx.addIssue({
        code: "custom",
        path: ["password"],
        message: "Kata sandi baru minimal 8 karakter.",
      });
    }
  });
export type UpdateStaffInput = z.infer<typeof UpdateStaffInputSchema>;
