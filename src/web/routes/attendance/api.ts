import {
  type AttendanceCorrectionInput,
  AttendanceCorrectionResultSchema,
  type AttendanceListQuery,
  type AttendanceListResponse,
  AttendanceListResponseSchema,
} from "@shared/attendance";
import { readApiErrorMessage, readCsrfToken } from "@/lib/api";

function buildAttendanceListSearch(query: AttendanceListQuery): string {
  const params = new URLSearchParams();
  if (query.dateKey) {
    params.set("dateKey", query.dateKey);
  }
  if (query.classId) {
    params.set("classId", query.classId);
  }
  if (query.status) {
    params.set("status", query.status);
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
  const encoded = params.toString();
  return encoded.length > 0 ? `?${encoded}` : "";
}

/**
 * GET daftar absensi memakai fetch bertipe. Klien RPC `apiClient.api.attendance`
 * saat ini menunjuk ke rute pindai (`/today`, `/scans`, `/manual`), sehingga
 * `$get` pada akar `/api/attendance` belum bisa dipanggil dengan aman.
 */
export async function fetchAttendanceList(
  query: AttendanceListQuery,
): Promise<AttendanceListResponse> {
  const response = await fetch(`/api/attendance${buildAttendanceListSearch(query)}`, {
    method: "GET",
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error(
      await readApiErrorMessage(
        response,
        "Daftar absensi gagal dimuat. Periksa koneksi, lalu coba lagi.",
      ),
    );
  }

  const parsed = AttendanceListResponseSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new Error("Daftar absensi tidak bisa dibaca. Muat ulang halaman, lalu coba lagi.");
  }
  return parsed.data;
}

export async function patchAttendanceCorrection(input: {
  dateKey: string;
  studentId: string;
  body: AttendanceCorrectionInput;
}): Promise<void> {
  const csrf = readCsrfToken();
  const response = await fetch(
    `/api/attendance/${encodeURIComponent(input.dateKey)}/${encodeURIComponent(input.studentId)}`,
    {
      method: "PATCH",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(csrf ? { "x-csrf-token": csrf } : {}),
      },
      body: JSON.stringify(input.body),
    },
  );

  if (!response.ok) {
    throw new Error(
      await readApiErrorMessage(response, "Koreksi gagal disimpan. Periksa isian, lalu coba lagi."),
    );
  }

  const parsed = AttendanceCorrectionResultSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new Error(
      "Hasil koreksi tidak bisa dibaca. Muat ulang daftar, lalu periksa status siswa.",
    );
  }
}
