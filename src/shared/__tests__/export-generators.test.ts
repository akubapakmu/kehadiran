import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { AttendanceListRow } from "@shared/attendance";
import type { AttendanceReportRow, AttendanceReportTotals } from "@shared/reports";
import ExcelJS from "exceljs";
import { describe, expect, it, vi } from "vitest";
import { archiveExportFile } from "@/lib/export-archive";
import { slugifyExportPart } from "@/lib/export-download";
import { buildFlyerCopy } from "@/lib/report-flyer";
import {
  buildClassesPdfBlob,
  buildClassReportPdfBlob,
  buildRecapPdfBlob,
  buildStudentsPdfBlob,
} from "@/lib/report-pdf";
import { buildRecapXlsxBlob } from "@/lib/report-xlsx";

const TINY_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const TOTALS: AttendanceReportTotals = {
  present: 3,
  late: 1,
  excused: 1,
  sick: 0,
  absent: 1,
  unrecorded: 2,
  recordedCount: 6,
  totalArrivals: 4,
};

const RECAP_ROWS: AttendanceReportRow[] = [
  {
    dateKey: "2026-08-17",
    classId: "2026-2027_7a",
    className: "7A",
    present: 2,
    late: 1,
    excused: 0,
    sick: 0,
    absent: 1,
    unrecorded: 1,
    recordedCount: 4,
    totalArrivals: 3,
  },
  {
    dateKey: "2026-08-17",
    classId: "2026-2027_7b",
    className: "7B",
    present: 1,
    late: 0,
    excused: 1,
    sick: 0,
    absent: 0,
    unrecorded: 1,
    recordedCount: 2,
    totalArrivals: 1,
  },
];

function recordedRow(
  partial: Pick<AttendanceListRow, "id" | "nisn" | "studentName"> & {
    status: "present" | "late" | "excused" | "sick" | "absent";
    arrivalTime: string | null;
  },
): AttendanceListRow {
  return {
    kind: "recorded",
    id: partial.id,
    dateKey: "2026-08-17",
    studentId: partial.id,
    nisn: partial.nisn,
    studentName: partial.studentName,
    classId: "2026-2027_7a",
    className: "7A",
    academicYear: "2026/2027",
    status: partial.status,
    arrivalTime: partial.arrivalTime,
    lateThresholdTime: "07:00",
    source: "qr_scan",
    reason: null,
    recordedAt: "2026-08-17T00:10:00.000Z",
    recordedBy: "staff-1",
    recordedByName: "Petugas Contoh",
    updatedAt: "2026-08-17T00:10:00.000Z",
    updatedBy: "staff-1",
    canCorrect: false,
  };
}

describe("Generator ekspor ABS-09", () => {
  it("membuat slug nama berkas yang aman", () => {
    expect(slugifyExportPart("Kelas 7A")).toBe("kelas-7a");
    expect(slugifyExportPart("  SMP 1 Dawe  ")).toBe("smp-1-dawe");
    expect(slugifyExportPart("***")).toBe("ekspor");
    expect(slugifyExportPart("Rekap 17 Agustus 2026")).toBe("rekap-17-agustus-2026");
  });

  it("membuat XLSX rekap yang memuat kolom Hadir dan Terlambat tanpa NISN", async () => {
    const blob = await buildRecapXlsxBlob({
      schoolName: "SMP Negeri 1 Dawe",
      academicYear: "2026/2027",
      fromDate: "2026-08-17",
      toDate: "2026-08-17",
      classLabel: "Semua kelas",
      generatedAtLabel: "17 Agustus 2026, 10.00",
      totals: TOTALS,
      rows: RECAP_ROWS,
    });

    expect(blob.size).toBeGreaterThan(0);
    expect(blob.type).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await blob.arrayBuffer());
    const sheet = workbook.getWorksheet("Rekap kehadiran");
    expect(sheet).toBeDefined();

    const headerValues = (sheet?.getRow(6).values as Array<string | undefined>) ?? [];
    expect(headerValues).toContain("Hadir");
    expect(headerValues).toContain("Terlambat");
    expect(headerValues).toContain("Belum ada catatan");
    expect(headerValues).toContain("Total kedatangan");
    expect(headerValues.join(" ")).not.toMatch(/NISN/i);

    const allText: string[] = [];
    sheet?.eachRow((row) => {
      row.eachCell((cell) => {
        allText.push(String(cell.value ?? ""));
      });
    });
    const joined = allText.join(" | ");
    expect(joined).toContain("17 Agustus 2026");
    expect(joined).toContain("Jumlah");
    expect(joined).not.toMatch(/NISN/i);
    expect(joined).not.toContain("Aisyah Putri Ramadhani");
    expect(joined.toLowerCase()).not.toContain("firestore");
    expect(joined.toLowerCase()).not.toContain("r2");
    expect(joined.toLowerCase()).not.toContain("hono");
  });

  it("menyusun teks flyer tanpa nama dan nomor induk siswa", () => {
    const copy = buildFlyerCopy({
      schoolName: "SMP Negeri 1 Dawe",
      dateKey: "2026-08-17",
      dateLabel: "17 Agustus 2026",
      scopeLabel: "Semua kelas",
      logoDataUrl: TINY_PNG,
      totals: TOTALS,
      classRows: RECAP_ROWS,
    });

    const joined = copy.allText.join("\n");
    expect(joined).toContain("17 Agustus 2026");
    expect(joined).toContain("Hadir 3");
    expect(joined).toContain("Terlambat 1");
    expect(joined).toContain("Total kedatangan 4");
    expect(joined).toContain("Belum ada catatan 2");
    expect(joined).toContain("Alfa 1");
    expect(joined).toContain("7A:");
    expect(joined).toContain("7B:");
    expect(joined).not.toContain("Aisyah Putri Ramadhani");
    expect(joined).not.toContain("Bima Prasetyo");
    expect(joined).not.toContain("Citra Lestari");
    expect(joined).not.toContain("Dimas Saputra");
    expect(joined).not.toMatch(/NISN/i);
    expect(joined).not.toMatch(/\b009123456/);

    const flyerSource = readFileSync(
      fileURLToPath(new URL("../../web/lib/report-flyer.ts", import.meta.url)),
      "utf8",
    );
    expect(flyerSource).not.toMatch(/\bnisn\b/i);
    expect(flyerSource).not.toMatch(/studentName/);
  });

  it("menyembunyikan ringkasan per kelas pada flyer satu kelas", () => {
    const copy = buildFlyerCopy({
      schoolName: "SMP Negeri 1 Dawe",
      dateKey: "2026-08-17",
      dateLabel: "17 Agustus 2026",
      scopeLabel: "Kelas 7A",
      logoDataUrl: TINY_PNG,
      totals: TOTALS,
      classRows: RECAP_ROWS.slice(0, 1),
    });
    expect(copy.classSummaryTitle).toBeNull();
    expect(copy.classSummaryLines).toEqual([]);
  });

  it("membuat PDF rekap, laporan kelas, daftar siswa, dan daftar kelas", async () => {
    const recap = await buildRecapPdfBlob({
      schoolName: "SMP Negeri 1 Dawe",
      academicYear: "2026/2027",
      fromDate: "2026-08-17",
      toDate: "2026-08-17",
      classLabel: "Semua kelas",
      generatedAtLabel: "17 Agustus 2026, 10.00",
      logoDataUrl: TINY_PNG,
      totals: TOTALS,
      rows: RECAP_ROWS,
    });
    expect(recap.size).toBeGreaterThan(0);
    expect(recap.type).toBe("application/pdf");

    const classReport = await buildClassReportPdfBlob({
      schoolName: "SMP Negeri 1 Dawe",
      academicYear: "2026/2027",
      dateKey: "2026-08-17",
      classLabel: "Kelas 7A",
      generatedAtLabel: "17 Agustus 2026, 10.00",
      logoDataUrl: TINY_PNG,
      rows: [
        recordedRow({
          id: "stu-1",
          nisn: "0091234561",
          studentName: "Aisyah Putri Ramadhani",
          status: "present",
          arrivalTime: "06:50",
        }),
        recordedRow({
          id: "stu-2",
          nisn: "0091234562",
          studentName: "Bima Prasetyo",
          status: "late",
          arrivalTime: "07:10",
        }),
        {
          kind: "unrecorded",
          id: "stu-3",
          dateKey: "2026-08-17",
          studentId: "stu-3",
          nisn: "0091234563",
          studentName: "Citra Lestari",
          classId: "2026-2027_7a",
          className: "7A",
          academicYear: "2026/2027",
          status: null,
          arrivalTime: null,
          canCorrect: false,
        },
        recordedRow({
          id: "stu-4",
          nisn: "0091234564",
          studentName: "Dimas Saputra",
          status: "excused",
          arrivalTime: null,
        }),
      ],
    });
    expect(classReport.size).toBeGreaterThan(0);
    expect(classReport.type).toBe("application/pdf");

    const students = await buildStudentsPdfBlob({
      schoolName: "SMP Negeri 1 Dawe",
      academicYear: "2026/2027",
      generatedAtLabel: "17 Agustus 2026, 10.00",
      logoDataUrl: TINY_PNG,
      rows: [
        {
          nisn: "0091234561",
          nis: "2607001",
          name: "Aisyah Putri Ramadhani",
          className: "7A",
          gender: "P",
          birthDate: "2013-05-14",
          active: true,
        },
        {
          nisn: "0091234562",
          nis: "2607002",
          name: "Bima Prasetyo",
          className: "7A",
          gender: "L",
          birthDate: "2013-08-21",
          active: true,
        },
      ],
    });
    expect(students.size).toBeGreaterThan(0);
    expect(students.type).toBe("application/pdf");

    const classes = await buildClassesPdfBlob({
      schoolName: "SMP Negeri 1 Dawe",
      academicYear: "2026/2027",
      generatedAtLabel: "17 Agustus 2026, 10.00",
      logoDataUrl: TINY_PNG,
      rows: [
        { name: "7A", studentCount: 32, activeStudentCount: 31 },
        { name: "7B", studentCount: 30, activeStudentCount: 30 },
      ],
    });
    expect(classes.size).toBeGreaterThan(0);
    expect(classes.type).toBe("application/pdf");
  });

  it("mengarsipkan berkas lewat POST dan melempar pesan aman jika gagal", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => {
      return new Response(
        JSON.stringify({
          key: "exports/2026-08-17/rekap-2026-08-17.xlsx",
          kind: "recap_xlsx",
          filename: "rekap-2026-08-17.xlsx",
          contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          size: 12,
          archivedAt: "2026-08-17T03:00:00.000Z",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const blob = new Blob(["contoh-xlsx"], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const result = await archiveExportFile({
      kind: "recap_xlsx",
      blob,
      filename: "rekap-2026-08-17.xlsx",
      fromDate: "2026-08-17",
      toDate: "2026-08-17",
    });
    expect(result.filename).toBe("rekap-2026-08-17.xlsx");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const firstCall = fetchMock.mock.calls[0];
    expect(firstCall).toBeDefined();
    const calledUrl = String(firstCall?.[0] ?? "");
    expect(calledUrl).toContain("/api/exports?");
    expect(calledUrl).toContain("kind=recap_xlsx");
    const init = firstCall?.[1];
    expect(init?.method).toBe("POST");
    expect(init?.credentials).toBe("include");

    fetchMock.mockImplementationOnce(async () => {
      return new Response(JSON.stringify({ message: "Gagal menulis ke R2 bucket." }), {
        status: 502,
        headers: { "Content-Type": "application/json" },
      });
    });
    await expect(
      archiveExportFile({
        kind: "flyer_jpg",
        blob: new Blob(["jpg"], { type: "image/jpeg" }),
        filename: "flyer-2026-08-17.jpg",
        dateKey: "2026-08-17",
      }),
    ).rejects.toThrow(/Layanan sekolah sedang tidak bisa dihubungi|Arsip laporan gagal disimpan/);

    vi.unstubAllGlobals();
  });
});
