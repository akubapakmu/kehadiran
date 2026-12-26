import type { AttendanceListQuery, AttendanceListStatusFilter } from "@shared/attendance";
import type { SortDirection } from "@shared/students";
import type { MePayload } from "@/lib/auth";
import { slugifyExportPart } from "@/lib/export-download";
import { buildClassReportPdfBlob, loadLandscapeLogoDataUrl } from "@/lib/report-pdf";
import { completeStaffDownload } from "../reports/complete-staff-download";
import { formatGeneratedAtLabel } from "../reports/format";
import { fetchAttendanceListAll } from "./fetch-attendance-list-all";

export async function downloadClassReportPdf(options: {
  session: MePayload;
  dateKey: string;
  classId: string | null;
  classLabel: string;
  status: AttendanceListStatusFilter;
  sort: AttendanceListQuery["sort"];
  dir: SortDirection;
}): Promise<void> {
  const query: Omit<AttendanceListQuery, "limit" | "cursor"> = {
    dateKey: options.dateKey,
    status: options.status,
    sort: options.sort,
    dir: options.dir,
  };
  if (options.classId) {
    query.classId = options.classId;
  }

  const [list, logoDataUrl] = await Promise.all([
    fetchAttendanceListAll(query),
    loadLandscapeLogoDataUrl(options.session.school.logoLandscapeKey),
  ]);

  const blob = await buildClassReportPdfBlob({
    schoolName: options.session.school.schoolName,
    academicYear: list.academicYear,
    dateKey: list.dateKey,
    classLabel: options.classLabel,
    generatedAtLabel: formatGeneratedAtLabel(options.session.school.timezone),
    logoDataUrl,
    rows: list.rows,
  });

  const classSlug = options.classId
    ? slugifyExportPart(options.classLabel) || slugifyExportPart(options.classId)
    : "semua-kelas";
  const filename = `laporan-kelas-${list.dateKey}-${classSlug}.pdf`;

  await completeStaffDownload({
    blob,
    filename,
    archive: {
      kind: "class_report_pdf",
      filename,
      dateKey: list.dateKey,
      ...(options.classId ? { classId: options.classId } : {}),
    },
    successMessage: "PDF laporan kelas sudah diunduh.",
  });
}
