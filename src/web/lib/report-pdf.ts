import {
  ATTENDANCE_SOURCE_LABELS,
  ATTENDANCE_STATUS_LABELS,
  type AttendanceListRow,
} from "@shared/attendance";
import type { AttendanceReportRow, AttendanceReportTotals } from "@shared/reports";
import { type ClassSummary, STUDENT_GENDER_LABELS, type StudentRecord } from "@shared/students";
import { DEFAULT_LANDSCAPE_LOGO_SRC } from "@/lib/brand-assets";

const INDONESIAN_MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

const NAVY: [number, number, number] = [20, 73, 107];
const INK: [number, number, number] = [16, 36, 50];
const MUTED: [number, number, number] = [61, 85, 102];

type PdfDoc = InstanceType<typeof import("jspdf").jsPDF>;

function formatExportDate(dateKey: string): string {
  const parts = dateKey.split("-");
  const year = parts[0] ?? "";
  const monthIndex = Number(parts[1] ?? "0") - 1;
  const dayNumber = Number(parts[2] ?? "0");
  const monthName = INDONESIAN_MONTHS[monthIndex];
  if (!year || !monthName || !Number.isFinite(dayNumber) || dayNumber <= 0) {
    return dateKey;
  }
  return `${dayNumber} ${monthName} ${year}`;
}

function formatExportPeriod(fromDate: string, toDate: string): string {
  if (fromDate === toDate) {
    return formatExportDate(fromDate);
  }
  return `${formatExportDate(fromDate)} sampai ${formatExportDate(toDate)}`;
}

function formatExportTime(value: string | null | undefined): string {
  if (!value) {
    return "Tidak ada jam datang";
  }
  return value.replace(":", ".");
}

function schoolAssetUrl(key: string): string {
  const filename = key.startsWith("school-assets/") ? key.slice("school-assets/".length) : key;
  return `/api/assets/school/${encodeURIComponent(filename)}`;
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  const mime = blob.type?.startsWith("image/") ? blob.type : "image/png";
  return `data:${mime};base64,${btoa(binary)}`;
}

async function fetchLogoDataUrl(url: string): Promise<string> {
  const response = await fetch(url, { credentials: "include" });
  if (!response.ok) {
    throw new Error("Logo sekolah gagal dimuat.");
  }
  return blobToDataUrl(await response.blob());
}

/**
 * Memuat logo landscape sebagai data URL.
 * Jika kunci aset sekolah ada, pakai `/api/assets/school/:filename`.
 * Jika tidak, pakai `/brand/logo-prima-landscape.png`.
 */
export async function loadLandscapeLogoDataUrl(logoLandscapeKey: string | null): Promise<string> {
  const preferred = logoLandscapeKey
    ? schoolAssetUrl(logoLandscapeKey)
    : DEFAULT_LANDSCAPE_LOGO_SRC;
  try {
    return await fetchLogoDataUrl(preferred);
  } catch {
    if (preferred !== DEFAULT_LANDSCAPE_LOGO_SRC) {
      try {
        return await fetchLogoDataUrl(DEFAULT_LANDSCAPE_LOGO_SRC);
      } catch {
        throw new Error("Logo sekolah gagal dimuat. Muat ulang halaman, lalu coba lagi.");
      }
    }
    throw new Error("Logo sekolah gagal dimuat. Muat ulang halaman, lalu coba lagi.");
  }
}

async function loadPdfLibs() {
  const [{ jsPDF }, autoTableMod] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  return { jsPDF, autoTable: autoTableMod.autoTable };
}

function detectImageFormat(dataUrl: string): "PNG" | "JPEG" | "WEBP" {
  if (dataUrl.startsWith("data:image/jpeg") || dataUrl.startsWith("data:image/jpg")) {
    return "JPEG";
  }
  if (dataUrl.startsWith("data:image/webp")) {
    return "WEBP";
  }
  return "PNG";
}

function drawPdfHeader(
  pdf: PdfDoc,
  options: {
    logoDataUrl: string;
    schoolName: string;
    title: string;
    scope: string;
    generatedAtLabel: string;
  },
): number {
  const pageWidth = pdf.internal.pageSize.getWidth();
  let cursorY = 12;

  if (options.logoDataUrl) {
    try {
      const format = detectImageFormat(options.logoDataUrl);
      pdf.addImage(options.logoDataUrl, format, 14, cursorY, 52, 16);
      cursorY += 20;
    } catch {
      cursorY += 2;
    }
  }

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11);
  pdf.setTextColor(...INK);
  pdf.text(options.schoolName, 14, cursorY);
  cursorY += 6;

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(14);
  pdf.setTextColor(...NAVY);
  pdf.text(options.title, 14, cursorY);
  cursorY += 6;

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(...MUTED);
  const scopeLines = pdf.splitTextToSize(options.scope, pageWidth - 28) as string[];
  pdf.text(scopeLines, 14, cursorY);
  cursorY += scopeLines.length * 4.4;

  pdf.text(`Dibuat ${options.generatedAtLabel}`, 14, cursorY);
  cursorY += 6;
  return cursorY;
}

function addPageNumbers(pdf: PdfDoc): void {
  const pageCount = pdf.getNumberOfPages();
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  for (let page = 1; page <= pageCount; page += 1) {
    pdf.setPage(page);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(...MUTED);
    pdf.text(`Halaman ${page} dari ${pageCount}`, pageWidth - 14, pageHeight - 8, {
      align: "right",
    });
  }
}

function pdfBlob(pdf: PdfDoc): Blob {
  const blob = pdf.output("blob");
  if (blob.type === "application/pdf") {
    return blob;
  }
  return new Blob([blob], { type: "application/pdf" });
}

const TABLE_STYLES = {
  theme: "grid" as const,
  showHead: "everyPage" as const,
  styles: {
    font: "helvetica",
    fontSize: 8,
    cellPadding: 1.6,
    textColor: INK,
    lineColor: [197, 212, 222] as [number, number, number],
    lineWidth: 0.2,
  },
  headStyles: {
    fillColor: NAVY,
    textColor: [255, 255, 255] as [number, number, number],
    fontStyle: "bold" as const,
  },
  footStyles: {
    fillColor: [228, 237, 242] as [number, number, number],
    textColor: INK,
    fontStyle: "bold" as const,
  },
  alternateRowStyles: {
    fillColor: [238, 243, 246] as [number, number, number],
  },
};

export async function buildRecapPdfBlob(input: {
  schoolName: string;
  academicYear: string;
  fromDate: string;
  toDate: string;
  classLabel: string;
  generatedAtLabel: string;
  logoDataUrl: string;
  totals: AttendanceReportTotals;
  rows: AttendanceReportRow[];
}): Promise<Blob> {
  const { jsPDF, autoTable } = await loadPdfLibs();
  const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4", compress: true });
  const startY = drawPdfHeader(pdf, {
    logoDataUrl: input.logoDataUrl,
    schoolName: input.schoolName,
    title: "Rekap kehadiran",
    scope: `Tahun ajaran ${input.academicYear} · ${formatExportPeriod(input.fromDate, input.toDate)} · ${input.classLabel}`,
    generatedAtLabel: input.generatedAtLabel,
  });

  autoTable(pdf, {
    ...TABLE_STYLES,
    startY,
    margin: { top: 14, right: 14, bottom: 14, left: 14 },
    head: [
      [
        "Tanggal",
        "Kelas",
        "Hadir",
        "Terlambat",
        "Izin",
        "Sakit",
        "Alfa",
        "Belum ada catatan",
        "Total kedatangan",
      ],
    ],
    body: input.rows.map((row) => [
      formatExportDate(row.dateKey),
      row.className,
      String(row.present),
      String(row.late),
      String(row.excused),
      String(row.sick),
      String(row.absent),
      String(row.unrecorded),
      String(row.totalArrivals),
    ]),
    foot: [
      [
        "Jumlah",
        "",
        String(input.totals.present),
        String(input.totals.late),
        String(input.totals.excused),
        String(input.totals.sick),
        String(input.totals.absent),
        String(input.totals.unrecorded),
        String(input.totals.totalArrivals),
      ],
    ],
    showFoot: "lastPage",
  });

  addPageNumbers(pdf);
  return pdfBlob(pdf);
}

function classReportStatusLabel(row: AttendanceListRow): string {
  if (row.kind === "unrecorded" || row.status === null) {
    return "Belum ada catatan";
  }
  return ATTENDANCE_STATUS_LABELS[row.status];
}

function classReportSourceLabel(row: AttendanceListRow): string {
  if (row.kind === "unrecorded") {
    return "Belum ada catatan";
  }
  return ATTENDANCE_SOURCE_LABELS[row.source];
}

export async function buildClassReportPdfBlob(input: {
  schoolName: string;
  academicYear: string;
  dateKey: string;
  classLabel: string;
  generatedAtLabel: string;
  logoDataUrl: string;
  rows: AttendanceListRow[];
}): Promise<Blob> {
  const { jsPDF, autoTable } = await loadPdfLibs();
  const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4", compress: true });
  const startY = drawPdfHeader(pdf, {
    logoDataUrl: input.logoDataUrl,
    schoolName: input.schoolName,
    title: "Laporan kehadiran kelas",
    scope: `Tahun ajaran ${input.academicYear} · ${formatExportDate(input.dateKey)} · ${input.classLabel}`,
    generatedAtLabel: input.generatedAtLabel,
  });

  autoTable(pdf, {
    ...TABLE_STYLES,
    startY,
    margin: { top: 14, right: 14, bottom: 14, left: 14 },
    head: [["Nama", "NISN", "Status", "Jam datang", "Sumber"]],
    body: input.rows.map((row) => [
      row.studentName,
      row.nisn,
      classReportStatusLabel(row),
      formatExportTime(row.arrivalTime),
      classReportSourceLabel(row),
    ]),
  });

  addPageNumbers(pdf);
  return pdfBlob(pdf);
}

export async function buildStudentsPdfBlob(input: {
  schoolName: string;
  academicYear: string;
  generatedAtLabel: string;
  logoDataUrl: string;
  scopeLabel?: string;
  rows: Array<
    Pick<StudentRecord, "nisn" | "nis" | "name" | "className" | "gender" | "birthDate" | "active">
  >;
}): Promise<Blob> {
  const { jsPDF, autoTable } = await loadPdfLibs();
  const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4", compress: true });
  const startY = drawPdfHeader(pdf, {
    logoDataUrl: input.logoDataUrl,
    schoolName: input.schoolName,
    title: "Daftar siswa",
    scope: `Tahun ajaran ${input.academicYear} · ${input.scopeLabel ?? "Semua kelas"}`,
    generatedAtLabel: input.generatedAtLabel,
  });

  autoTable(pdf, {
    ...TABLE_STYLES,
    startY,
    margin: { top: 14, right: 14, bottom: 14, left: 14 },
    head: [["NISN", "NIS", "Nama lengkap", "Kelas", "Jenis kelamin", "Tanggal lahir", "Status"]],
    body: input.rows.map((row) => [
      row.nisn,
      row.nis ?? "",
      row.name,
      row.className,
      STUDENT_GENDER_LABELS[row.gender],
      row.birthDate ? formatExportDate(row.birthDate) : "",
      row.active ? "Aktif" : "Nonaktif",
    ]),
  });

  addPageNumbers(pdf);
  return pdfBlob(pdf);
}

export async function buildClassesPdfBlob(input: {
  schoolName: string;
  academicYear: string;
  generatedAtLabel: string;
  logoDataUrl: string;
  rows: Array<Pick<ClassSummary, "name" | "studentCount" | "activeStudentCount">>;
}): Promise<Blob> {
  const { jsPDF, autoTable } = await loadPdfLibs();
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  const startY = drawPdfHeader(pdf, {
    logoDataUrl: input.logoDataUrl,
    schoolName: input.schoolName,
    title: "Daftar kelas",
    scope: `Tahun ajaran ${input.academicYear} · Semua kelas`,
    generatedAtLabel: input.generatedAtLabel,
  });

  autoTable(pdf, {
    ...TABLE_STYLES,
    startY,
    margin: { top: 14, right: 14, bottom: 14, left: 14 },
    head: [["Kelas", "Jumlah siswa", "Siswa aktif"]],
    body: input.rows.map((row) => [
      row.name,
      String(row.studentCount),
      String(row.activeStudentCount),
    ]),
  });

  addPageNumbers(pdf);
  return pdfBlob(pdf);
}
