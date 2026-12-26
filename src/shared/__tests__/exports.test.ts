import { describe, expect, it } from "vitest";
import { AttendanceListQuerySchema } from "../attendance.ts";
import {
  ArchiveExportQuerySchema,
  canExportFlyerAllClasses,
  canExportKind,
  EXPORT_KIND_ROLES,
} from "../exports.ts";
import { AttendanceReportQuerySchema } from "../reports.ts";
import { StudentListQuerySchema } from "../students.ts";

describe("Kontrak ekspor ABS-09", () => {
  it("menerima limit=all pada daftar absensi, rekap, dan siswa", () => {
    expect(AttendanceListQuerySchema.parse({ limit: "all" }).limit).toBe("all");
    expect(AttendanceReportQuerySchema.parse({ limit: "all" }).limit).toBe("all");
    expect(StudentListQuerySchema.parse({ limit: "all" }).limit).toBe("all");
    expect(AttendanceReportQuerySchema.parse({ limit: "25" }).limit).toBe("25");
  });

  it("menolak nama berkas arsip yang memuat jalur", () => {
    expect(
      ArchiveExportQuerySchema.safeParse({
        kind: "flyer_jpg",
        dateKey: "2026-08-17",
        filename: "../rahasia.jpg",
      }).success,
    ).toBe(false);
    expect(
      ArchiveExportQuerySchema.parse({
        kind: "recap_xlsx",
        fromDate: "2026-08-17",
        toDate: "2026-08-17",
        filename: "rekap-2026-08-17.xlsx",
      }).filename,
    ).toBe("rekap-2026-08-17.xlsx");
  });

  it("membatasi jenis ekspor sesuai peran D-11", () => {
    expect(canExportKind(["tu"], "students_pdf")).toBe(true);
    expect(canExportKind(["headmaster"], "students_pdf")).toBe(false);
    expect(canExportKind(["homeroom_teacher"], "recap_pdf")).toBe(true);
    expect(canExportKind(["duty_teacher"], "flyer_jpg")).toBe(false);
    expect(canExportFlyerAllClasses(["homeroom_teacher"])).toBe(false);
    expect(canExportFlyerAllClasses(["headmaster"])).toBe(true);
    expect(EXPORT_KIND_ROLES.classes_pdf).toEqual(["tu", "admin"]);
  });
});
