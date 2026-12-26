import type { AttendanceListQuery, AttendanceListResponse } from "@shared/attendance";
import { LIST_LIMIT_ALL } from "@shared/exports";
import { fetchAttendanceList } from "./api";

const EXPORT_PAGE_GUARD = 200;

/**
 * Mengambil seluruh baris absensi sesuai filter, memakai `limit=all`.
 * Jika respons masih berhalaman, sisa halaman ikut dikumpulkan.
 */
export async function fetchAttendanceListAll(
  query: Omit<AttendanceListQuery, "limit" | "cursor">,
): Promise<AttendanceListResponse> {
  const first = await fetchAttendanceList({
    ...query,
    limit: LIST_LIMIT_ALL,
  });

  if (!first.nextCursor) {
    return first;
  }

  const rows = [...first.rows];
  let cursor: string | null = first.nextCursor;

  for (let pageGuard = 0; pageGuard < EXPORT_PAGE_GUARD && cursor; pageGuard += 1) {
    const page = await fetchAttendanceList({
      ...query,
      limit: LIST_LIMIT_ALL,
      cursor,
    });
    rows.push(...page.rows);
    cursor = page.nextCursor;
  }

  if (cursor) {
    throw new Error(
      "Daftar absensi terlalu panjang untuk diunduh sekaligus. Persempit kelas atau status.",
    );
  }

  return {
    ...first,
    rows,
    nextCursor: null,
    filteredCount: Math.max(first.filteredCount, rows.length),
  };
}
