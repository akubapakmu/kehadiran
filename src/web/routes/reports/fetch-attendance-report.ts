import {
  type AttendanceReportQuery,
  type AttendanceReportResponse,
  AttendanceReportResponseSchema,
} from "@shared/reports";
import { readApiErrorMessage } from "@/lib/api";

export async function fetchAttendanceReport(
  query: AttendanceReportQuery,
): Promise<AttendanceReportResponse> {
  const params = new URLSearchParams();
  if (query.dateKey) {
    params.set("dateKey", query.dateKey);
  }
  if (query.fromDate) {
    params.set("fromDate", query.fromDate);
  }
  if (query.toDate) {
    params.set("toDate", query.toDate);
  }
  if (query.classId) {
    params.set("classId", query.classId);
  }
  if (query.sort) {
    params.set("sort", query.sort);
  }
  if (query.dir) {
    params.set("dir", query.dir);
  }
  if (query.cursor) {
    params.set("cursor", query.cursor);
  }
  if (query.limit) {
    params.set("limit", query.limit);
  }

  const search = params.toString();
  const response = await fetch(`/api/reports/attendance${search ? `?${search}` : ""}`, {
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error(
      await readApiErrorMessage(response, "Rekap kehadiran gagal dimuat. Coba lagi."),
    );
  }

  const payload: unknown = await response.json();
  const parsed = AttendanceReportResponseSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error("Rekap kehadiran tidak bisa dibaca. Muat ulang halaman ini, lalu coba lagi.");
  }
  return parsed.data;
}
