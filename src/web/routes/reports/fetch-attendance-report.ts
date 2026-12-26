import { LIST_LIMIT_ALL } from "@shared/exports";
import {
  type AttendanceReportQuery,
  type AttendanceReportResponse,
  AttendanceReportResponseSchema,
} from "@shared/reports";
import { readApiErrorMessage } from "@/lib/api";

const EXPORT_PAGE_GUARD = 200;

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

/**
 * Mengambil seluruh baris rekap sesuai filter, memakai `limit=all`.
 * Jika respons masih berhalaman, sisa halaman ikut dikumpulkan.
 */
export async function fetchAttendanceReportAll(
  query: Omit<AttendanceReportQuery, "limit" | "cursor">,
): Promise<AttendanceReportResponse> {
  const first = await fetchAttendanceReport({
    ...query,
    limit: LIST_LIMIT_ALL,
  });

  if (!first.nextCursor) {
    return first;
  }

  const rows = [...first.rows];
  let cursor: string | null = first.nextCursor;

  for (let pageGuard = 0; pageGuard < EXPORT_PAGE_GUARD && cursor; pageGuard += 1) {
    const page = await fetchAttendanceReport({
      ...query,
      limit: LIST_LIMIT_ALL,
      cursor,
    });
    rows.push(...page.rows);
    cursor = page.nextCursor;
  }

  if (cursor) {
    throw new Error("Rekap terlalu panjang untuk diunduh sekaligus. Persempit tanggal atau kelas.");
  }

  return {
    ...first,
    rows,
    nextCursor: null,
    filteredCount: Math.max(first.filteredCount, rows.length),
  };
}
