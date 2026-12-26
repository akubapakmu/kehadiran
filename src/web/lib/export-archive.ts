import {
  ArchiveExportQuerySchema,
  type ArchiveExportResult,
  ArchiveExportResultSchema,
  EXPORT_CONTENT_TYPES,
  EXPORT_MAX_BYTES,
  type ExportKind,
} from "@shared/exports";
import { readApiErrorMessage, readCsrfToken } from "@/lib/api";

const ARCHIVE_FAILED_MESSAGE =
  "Arsip laporan gagal disimpan. Unduhan Anda tetap bisa dipakai. Coba arsip lagi nanti.";

function sanitizeArchiveMessage(message: string): string {
  const lowered = message.toLowerCase();
  if (
    lowered.includes("firestore") ||
    lowered.includes("r2") ||
    lowered.includes("cloudflare") ||
    lowered.includes("worker") ||
    lowered.includes("service account") ||
    lowered.includes("hono")
  ) {
    return ARCHIVE_FAILED_MESSAGE;
  }
  return message;
}

/**
 * Mengirim berkas ekspor ke arsip sekolah.
 * Jika arsip gagal, fungsi ini melempar galat. Pemanggil yang memutuskan
 * apakah unduhan sudah terjadi.
 */
export async function archiveExportFile(input: {
  kind: ExportKind;
  blob: Blob;
  filename: string;
  dateKey?: string;
  fromDate?: string;
  toDate?: string;
  classId?: string;
}): Promise<ArchiveExportResult> {
  if (input.blob.size <= 0) {
    throw new Error("Berkas laporan kosong. Buat ulang laporan, lalu coba lagi.");
  }
  if (input.blob.size > EXPORT_MAX_BYTES) {
    throw new Error(
      "Berkas laporan terlalu besar untuk diarsipkan. Persempit cakupan, lalu coba lagi.",
    );
  }

  const parsedQuery = ArchiveExportQuerySchema.safeParse({
    kind: input.kind,
    filename: input.filename,
    ...(input.dateKey ? { dateKey: input.dateKey } : {}),
    ...(input.fromDate ? { fromDate: input.fromDate } : {}),
    ...(input.toDate ? { toDate: input.toDate } : {}),
    ...(input.classId ? { classId: input.classId } : {}),
  });
  if (!parsedQuery.success) {
    throw new Error("Nama berkas arsip tidak valid. Buat ulang laporan, lalu coba lagi.");
  }

  const params = new URLSearchParams();
  params.set("kind", parsedQuery.data.kind);
  params.set("filename", parsedQuery.data.filename);
  if (parsedQuery.data.dateKey) {
    params.set("dateKey", parsedQuery.data.dateKey);
  }
  if (parsedQuery.data.fromDate) {
    params.set("fromDate", parsedQuery.data.fromDate);
  }
  if (parsedQuery.data.toDate) {
    params.set("toDate", parsedQuery.data.toDate);
  }
  if (parsedQuery.data.classId) {
    params.set("classId", parsedQuery.data.classId);
  }

  const csrf = readCsrfToken();
  let response: Response;
  try {
    response = await fetch(`/api/exports?${params.toString()}`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": input.blob.type || EXPORT_CONTENT_TYPES[input.kind],
        ...(csrf ? { "x-csrf-token": csrf } : {}),
      },
      body: input.blob,
    });
  } catch {
    throw new Error(ARCHIVE_FAILED_MESSAGE);
  }

  if (!response.ok) {
    const message = await readApiErrorMessage(response, ARCHIVE_FAILED_MESSAGE);
    throw new Error(sanitizeArchiveMessage(message));
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error(ARCHIVE_FAILED_MESSAGE);
  }

  const parsedResult = ArchiveExportResultSchema.safeParse(payload);
  if (!parsedResult.success) {
    throw new Error(ARCHIVE_FAILED_MESSAGE);
  }
  return parsedResult.data;
}
