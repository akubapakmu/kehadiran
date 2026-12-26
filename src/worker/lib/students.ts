import { NisnSchema } from "../../shared/domain.ts";
import {
  normalizeStudentName,
  normalizeStudentNameLower,
  type StudentGender,
  type StudentNisnIndexDoc,
  type StudentRecord,
} from "../../shared/students.ts";
import type {
  FirestoreClient,
  FirestoreDocumentResult,
  FirestoreTransactionContext,
} from "./firestore.ts";

export type StudentReadSource =
  Pick<FirestoreClient, "getDocument"> | Pick<FirestoreTransactionContext, "get">;

function readDocumentFromSource<T>(
  source: StudentReadSource,
  path: string,
): Promise<FirestoreDocumentResult<T>> {
  if ("get" in source) {
    return source.get<T>(path);
  }
  return source.getDocument<T>(path);
}

export function hydrateStudentRecord(docId: string, raw: Partial<StudentRecord>): StudentRecord {
  const cleanName = normalizeStudentName(raw.name ?? "");
  const gender: StudentGender = raw.gender === "P" ? "P" : "L";

  return {
    id: raw.id ?? docId,
    nisn: String(raw.nisn ?? ""),
    nis: raw.nis && String(raw.nis).trim().length > 0 ? String(raw.nis).trim() : null,
    name: cleanName,
    nameLower:
      raw.nameLower && raw.nameLower.trim().length > 0
        ? raw.nameLower
        : normalizeStudentNameLower(cleanName),
    gender,
    birthDate:
      raw.birthDate && String(raw.birthDate).trim().length > 0
        ? String(raw.birthDate).trim()
        : null,
    classId: String(raw.classId ?? ""),
    className: String(raw.className ?? ""),
    academicYear: String(raw.academicYear ?? ""),
    active: Boolean(raw.active),
    lastAttendanceDate:
      raw.lastAttendanceDate && String(raw.lastAttendanceDate).trim().length > 0
        ? String(raw.lastAttendanceDate).trim()
        : null,
    createdAt: String(raw.createdAt ?? ""),
    updatedAt: String(raw.updatedAt ?? ""),
    createdBy: String(raw.createdBy ?? ""),
    updatedBy: String(raw.updatedBy ?? ""),
  };
}

/**
 * D-34: Membaca indeks `studentNisns/{nisn}` lalu dokumen `students/{studentId}`,
 * baik menggunakan `FirestoreClient` biasa maupun `FirestoreTransactionContext` di dalam transaksi.
 */
export async function findStudentByNisn(
  source: StudentReadSource,
  rawNisn: string,
): Promise<StudentRecord | null> {
  const parsedNisn = NisnSchema.safeParse(rawNisn);
  if (!parsedNisn.success) {
    return null;
  }

  const indexSnap = await readDocumentFromSource<Partial<StudentNisnIndexDoc>>(
    source,
    `studentNisns/${parsedNisn.data}`,
  );
  if (!indexSnap.exists || !indexSnap.data?.studentId) {
    return null;
  }

  const studentId = indexSnap.data.studentId;
  const studentSnap = await readDocumentFromSource<Partial<StudentRecord>>(
    source,
    `students/${studentId}`,
  );
  if (!studentSnap.exists || !studentSnap.data) {
    return null;
  }

  return hydrateStudentRecord(studentId, studentSnap.data);
}
