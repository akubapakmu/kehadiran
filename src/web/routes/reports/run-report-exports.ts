import type { AttendanceReportQuery, AttendanceReportResponse } from "@shared/reports";
import type { MePayload } from "@/lib/auth";
import { slugifyExportPart } from "@/lib/export-download";
import { buildFlyerJpegBlob } from "@/lib/report-flyer";
import { buildRecapPdfBlob, loadLandscapeLogoDataUrl } from "@/lib/report-pdf";
import { buildRecapXlsxBlob } from "@/lib/report-xlsx";
import { completeStaffDownload } from "./complete-staff-download";
import { fetchAttendanceReportAll } from "./fetch-attendance-report";
import { formatGeneratedAtLabel, formatReportDate } from "./format";

export type ReportExportKind = "xlsx" | "pdf" | "flyer";

export interface ReportExportFilters {
  periodMode: "single" | "range";
  dateKey: string;
  fromDate: string;
  toDate: string;
  classId: string | null;
  classLabel: string;
  sort: AttendanceReportQuery["sort"];
  dir: AttendanceReportQuery["dir"];
}

function reportQueryFromFilters(
  filters: ReportExportFilters,
): Omit<AttendanceReportQuery, "limit" | "cursor"> {
  const query: Omit<AttendanceReportQuery, "limit" | "cursor"> = {
    sort: filters.sort,
    dir: filters.dir,
  };
  if (filters.periodMode === "single") {
    query.dateKey = filters.dateKey;
  } else {
    query.fromDate = filters.fromDate;
    query.toDate = filters.toDate;
  }
  if (filters.classId) {
    query.classId = filters.classId;
  }
  return query;
}

function periodSlug(report: AttendanceReportResponse): string {
  if (report.fromDate === report.toDate) {
    return report.fromDate;
  }
  return `${report.fromDate}-sampai-${report.toDate}`;
}

function classSlug(filters: ReportExportFilters): string {
  if (!filters.classId) {
    return "semua-kelas";
  }
  return slugifyExportPart(filters.classLabel) || slugifyExportPart(filters.classId);
}

function recapFilename(
  report: AttendanceReportResponse,
  filters: ReportExportFilters,
  extension: "xlsx" | "pdf",
): string {
  return `rekap-${periodSlug(report)}-${classSlug(filters)}.${extension}`;
}

function flyerFilename(dateKey: string, filters: ReportExportFilters): string {
  return `flyer-${dateKey}-${classSlug(filters)}.jpg`;
}

function flyerScopeLabel(filters: ReportExportFilters): string {
  if (!filters.classId) {
    return "Semua kelas";
  }
  return filters.classLabel.replace(/^Kelas\s+/u, "") || filters.classLabel;
}

async function loadReportForExport(
  filters: ReportExportFilters,
): Promise<AttendanceReportResponse> {
  return fetchAttendanceReportAll(reportQueryFromFilters(filters));
}

export async function downloadRecapXlsx(options: {
  session: MePayload;
  filters: ReportExportFilters;
}): Promise<void> {
  const report = await loadReportForExport(options.filters);
  const blob = await buildRecapXlsxBlob({
    schoolName: options.session.school.schoolName,
    academicYear: report.academicYear,
    fromDate: report.fromDate,
    toDate: report.toDate,
    classLabel: options.filters.classLabel,
    generatedAtLabel: formatGeneratedAtLabel(options.session.school.timezone),
    totals: report.totals,
    rows: report.rows,
  });
  const filename = recapFilename(report, options.filters, "xlsx");
  await completeStaffDownload({
    blob,
    filename,
    archive: {
      kind: "recap_xlsx",
      filename,
      fromDate: report.fromDate,
      toDate: report.toDate,
      ...(options.filters.classId ? { classId: options.filters.classId } : {}),
    },
    successMessage: "Excel rekap sudah diunduh.",
  });
}

export async function downloadRecapPdf(options: {
  session: MePayload;
  filters: ReportExportFilters;
}): Promise<void> {
  const [report, logoDataUrl] = await Promise.all([
    loadReportForExport(options.filters),
    loadLandscapeLogoDataUrl(options.session.school.logoLandscapeKey),
  ]);
  const blob = await buildRecapPdfBlob({
    schoolName: options.session.school.schoolName,
    academicYear: report.academicYear,
    fromDate: report.fromDate,
    toDate: report.toDate,
    classLabel: options.filters.classLabel,
    generatedAtLabel: formatGeneratedAtLabel(options.session.school.timezone),
    logoDataUrl,
    totals: report.totals,
    rows: report.rows,
  });
  const filename = recapFilename(report, options.filters, "pdf");
  await completeStaffDownload({
    blob,
    filename,
    archive: {
      kind: "recap_pdf",
      filename,
      fromDate: report.fromDate,
      toDate: report.toDate,
      ...(options.filters.classId ? { classId: options.filters.classId } : {}),
    },
    successMessage: "PDF rekap sudah diunduh.",
  });
}

export async function downloadFlyerJpg(options: {
  session: MePayload;
  filters: ReportExportFilters;
}): Promise<void> {
  if (options.filters.periodMode !== "single") {
    throw new Error("Flyer hanya bisa dibuat untuk satu tanggal.");
  }

  const [report, logoDataUrl] = await Promise.all([
    loadReportForExport(options.filters),
    loadLandscapeLogoDataUrl(options.session.school.logoLandscapeKey),
  ]);
  const blob = await buildFlyerJpegBlob({
    schoolName: options.session.school.schoolName,
    dateKey: report.fromDate,
    dateLabel: formatReportDate(report.fromDate),
    scopeLabel: flyerScopeLabel(options.filters),
    logoDataUrl,
    totals: report.totals,
    classRows: report.rows,
  });
  const filename = flyerFilename(report.fromDate, options.filters);
  await completeStaffDownload({
    blob,
    filename,
    archive: {
      kind: "flyer_jpg",
      filename,
      dateKey: report.fromDate,
      ...(options.filters.classId ? { classId: options.filters.classId } : {}),
    },
    successMessage: "Flyer JPG sudah diunduh.",
  });
}
