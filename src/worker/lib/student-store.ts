import { normalizeClassId } from "../../shared/domain.ts";
import {
  type ClassRecord,
  type ClassSummary,
  makeClassDocId,
  normalizeStudentName,
  type SortDirection,
  type StudentActiveFilter,
  type StudentListQuery,
  type StudentListResponse,
  type StudentRecord,
  type StudentSortField,
} from "../../shared/students.ts";
import { type FirestoreClient, FirestoreConflictError } from "./firestore.ts";
import { loadActiveHomeroomAssignments } from "./school-data.ts";
import { hydrateStudentRecord } from "./students.ts";

export const idCollator = new Intl.Collator("id", {
  numeric: true,
  sensitivity: "base",
});

export function formatValidationMessage(issues: ReadonlyArray<{ message?: string }>): string {
  return issues[0]?.message || "Data yang dikirim tidak valid.";
}

export function normalizeClassName(rawName: string): string {
  return rawName.trim().replace(/\s+/g, " ");
}

export function hydrateClassRecord(docId: string, raw: Partial<ClassRecord>): ClassRecord {
  const cleanName = normalizeClassName(String(raw.name ?? ""));
  return {
    id: raw.id ?? docId,
    name: cleanName,
    academicYear: String(raw.academicYear ?? ""),
    createdAt: String(raw.createdAt ?? ""),
    updatedAt: String(raw.updatedAt ?? ""),
  };
}

export function chunkArray<T>(items: readonly T[], chunkSize: number): T[][] {
  const safeSize = Math.max(1, chunkSize);
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += safeSize) {
    chunks.push(items.slice(index, index + safeSize));
  }
  return chunks;
}

export async function loadClassesForAcademicYear(
  firestore: FirestoreClient,
  academicYear: string,
): Promise<ClassRecord[]> {
  const rows = await firestore.runQuery<Partial<ClassRecord>>({
    from: [{ collectionId: "classes" }],
    where: {
      fieldFilter: {
        field: { fieldPath: "academicYear" },
        op: "EQUAL",
        value: { stringValue: academicYear },
      },
    },
  });

  return rows
    .map((row) => hydrateClassRecord(row.id, row.data))
    .sort((left, right) => {
      const cmp = idCollator.compare(left.name, right.name);
      return cmp !== 0 ? cmp : left.id.localeCompare(right.id);
    });
}

export async function loadStudentsForAcademicYear(
  firestore: FirestoreClient,
  academicYear: string,
): Promise<StudentRecord[]> {
  const rows = await firestore.runQuery<Partial<StudentRecord>>({
    from: [{ collectionId: "students" }],
    where: {
      fieldFilter: {
        field: { fieldPath: "academicYear" },
        op: "EQUAL",
        value: { stringValue: academicYear },
      },
    },
  });

  return rows.map((row) => hydrateStudentRecord(row.id, row.data));
}

export async function loadStudentsByClassId(
  firestore: FirestoreClient,
  classId: string,
): Promise<StudentRecord[]> {
  const rows = await firestore.runQuery<Partial<StudentRecord>>({
    from: [{ collectionId: "students" }],
    where: {
      fieldFilter: {
        field: { fieldPath: "classId" },
        op: "EQUAL",
        value: { stringValue: classId },
      },
    },
  });

  return rows.map((row) => hydrateStudentRecord(row.id, row.data));
}

export function buildClassSummaries(
  classes: readonly ClassRecord[],
  students: readonly StudentRecord[],
): ClassSummary[] {
  const countsByClassId = new Map<string, { total: number; active: number }>();
  for (const student of students) {
    const entry = countsByClassId.get(student.classId) ?? { total: 0, active: 0 };
    entry.total += 1;
    if (student.active) {
      entry.active += 1;
    }
    countsByClassId.set(student.classId, entry);
  }

  return [...classes]
    .map((cls) => {
      const counts = countsByClassId.get(cls.id) ?? { total: 0, active: 0 };
      return {
        ...cls,
        studentCount: counts.total,
        activeStudentCount: counts.active,
      };
    })
    .sort((left, right) => {
      const cmp = idCollator.compare(left.name, right.name);
      return cmp !== 0 ? cmp : left.id.localeCompare(right.id);
    });
}

export async function renameOrUpdateClass(options: {
  firestore: FirestoreClient;
  classId: string;
  nextRawName: string;
  actorUid: string;
}): Promise<{ status: "not_found" } | { status: "ok"; classSummary: ClassSummary }> {
  const { firestore, classId, actorUid } = options;
  const existingSnap = await firestore.getDocument<Partial<ClassRecord>>(`classes/${classId}`);
  if (!existingSnap.exists || !existingSnap.data) {
    return { status: "not_found" };
  }

  const existing = hydrateClassRecord(classId, existingSnap.data);
  const nextName = normalizeClassName(options.nextRawName);
  const nextId = makeClassDocId(existing.academicYear, nextName);
  const nowIso = new Date().toISOString();

  const [classStudents, activeAssignments] = await Promise.all([
    loadStudentsByClassId(firestore, classId),
    loadActiveHomeroomAssignments(firestore, existing.academicYear),
  ]);

  const oldClassKey = normalizeClassId(existing.name);
  const nextClassKey = normalizeClassId(nextName);
  const matchingAssignments = activeAssignments.filter(
    (item) =>
      item.classId === classId ||
      item.classId === oldClassKey ||
      normalizeClassId(item.className) === oldClassKey,
  );

  const studentCount = classStudents.length;
  const activeStudentCount = classStudents.filter((student) => student.active).length;

  if (nextId === classId) {
    let classMissing = false;
    await firestore.runTransaction(async (tx) => {
      const check = await tx.get<Partial<ClassRecord>>(`classes/${classId}`);
      if (!check.exists) {
        classMissing = true;
        return;
      }
      tx.update(`classes/${classId}`, {
        name: nextName,
        updatedAt: nowIso,
      });
    });

    if (classMissing) {
      return { status: "not_found" };
    }

    if (existing.name !== nextName) {
      for (const batch of chunkArray(classStudents, 80)) {
        await firestore.runTransaction(async (tx) => {
          for (const student of batch) {
            const snap = await tx.get(`students/${student.id}`);
            if (snap.exists) {
              tx.update(`students/${student.id}`, {
                className: nextName,
                updatedAt: nowIso,
                updatedBy: actorUid,
              });
            }
          }
        });
      }

      for (const batch of chunkArray(matchingAssignments, 80)) {
        await firestore.runTransaction(async (tx) => {
          for (const assignment of batch) {
            const snap = await tx.get(`classAssignments/${assignment.id}`);
            if (snap.exists) {
              tx.update(`classAssignments/${assignment.id}`, {
                className: nextName,
              });
            }
          }
        });
      }
    }

    return {
      status: "ok",
      classSummary: {
        ...existing,
        name: nextName,
        updatedAt: nowIso,
        studentCount,
        activeStudentCount,
      },
    };
  }

  const preTarget = await firestore.getDocument(`classes/${nextId}`);
  if (preTarget.exists) {
    throw new FirestoreConflictError(
      `Kelas "${nextName}" sudah terdaftar pada tahun ajaran ${existing.academicYear}.`,
    );
  }

  let sourceMissing = false;
  const nextClassDoc: ClassRecord = {
    id: nextId,
    name: nextName,
    academicYear: existing.academicYear,
    createdAt: existing.createdAt,
    updatedAt: nowIso,
  };

  await firestore.runTransaction(async (tx) => {
    const [sourceCheck, targetCheck] = await Promise.all([
      tx.get(`classes/${classId}`),
      tx.get(`classes/${nextId}`),
    ]);
    if (!sourceCheck.exists) {
      sourceMissing = true;
      return;
    }
    if (targetCheck.exists) {
      throw new FirestoreConflictError(
        `Kelas "${nextName}" sudah terdaftar pada tahun ajaran ${existing.academicYear}.`,
      );
    }
    tx.create(`classes/${nextId}`, nextClassDoc as unknown as Record<string, unknown>);
  });

  if (sourceMissing) {
    return { status: "not_found" };
  }

  for (const batch of chunkArray(classStudents, 80)) {
    await firestore.runTransaction(async (tx) => {
      for (const student of batch) {
        const snap = await tx.get(`students/${student.id}`);
        if (snap.exists) {
          tx.update(`students/${student.id}`, {
            classId: nextId,
            className: nextName,
            updatedAt: nowIso,
            updatedBy: actorUid,
          });
        }
      }
    });
  }

  for (const batch of chunkArray(matchingAssignments, 80)) {
    await firestore.runTransaction(async (tx) => {
      for (const assignment of batch) {
        const snap = await tx.get(`classAssignments/${assignment.id}`);
        if (snap.exists) {
          tx.update(`classAssignments/${assignment.id}`, {
            classId: assignment.classId === classId ? nextId : nextClassKey,
            className: nextName,
          });
        }
      }
    });
  }

  await firestore.deleteDocument(`classes/${classId}`);

  return {
    status: "ok",
    classSummary: {
      ...nextClassDoc,
      studentCount,
      activeStudentCount,
    },
  };
}

export interface StudentPageCursor {
  v: string;
  id: string;
}

export function encodeStudentCursor(cursor: StudentPageCursor): string {
  const bytes = new TextEncoder().encode(JSON.stringify(cursor));
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function decodeStudentCursor(raw: string): StudentPageCursor | null {
  try {
    const normalized = raw.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Partial<StudentPageCursor>;
    if (typeof parsed.v !== "string" || typeof parsed.id !== "string" || !parsed.id) {
      return null;
    }
    return { v: parsed.v, id: parsed.id };
  } catch {
    return null;
  }
}

/**
 * `limit=all` mengembalikan seluruh baris terfilter. Angka tetap dibatasi untuk halaman tabel.
 */
export function resolvePagedListLimit(
  rawLimit: string | undefined,
  defaultLimit: number,
  maxLimit: number,
): { mode: "all" } | { mode: "page"; limit: number } {
  if (rawLimit === "all") {
    return { mode: "all" };
  }

  const parsed = rawLimit ? Number(rawLimit) : defaultLimit;
  const limit = Number.isFinite(parsed)
    ? Math.min(maxLimit, Math.max(1, Math.trunc(parsed)))
    : defaultLimit;
  return { mode: "page", limit };
}

export function getStudentSortValue(student: StudentRecord, sortField: StudentSortField): string {
  if (sortField === "nisn") {
    return student.nisn;
  }
  if (sortField === "className") {
    return student.className;
  }
  return normalizeStudentName(student.name);
}

export function compareStudents(
  left: StudentRecord,
  right: StudentRecord,
  sortField: StudentSortField,
  direction: SortDirection,
): number {
  const factor = direction === "asc" ? 1 : -1;
  const cmp = idCollator.compare(
    getStudentSortValue(left, sortField),
    getStudentSortValue(right, sortField),
  );
  if (cmp !== 0) {
    return factor * cmp;
  }
  return left.id.localeCompare(right.id);
}

export function filterSortAndPaginateStudents(options: {
  allStudents: readonly StudentRecord[];
  academicYear: string;
  query: StudentListQuery;
}): { ok: true; response: StudentListResponse } | { ok: false; message: string } {
  const { allStudents, academicYear, query } = options;
  const totalCount = allStudents.length;

  const searchNeedle = (query.q ?? "").trim().toLowerCase();
  const classIdFilter = (query.classId ?? "").trim();
  const activeFilter: StudentActiveFilter = query.active ?? "all";
  const sortField: StudentSortField = query.sort ?? "name";
  const direction: SortDirection = query.dir ?? "asc";
  const resolvedLimit = resolvePagedListLimit(query.limit, 25, 200);
  const listAll = resolvedLimit.mode === "all";
  const limit = listAll ? 0 : resolvedLimit.limit;

  let decodedCursor: StudentPageCursor | null = null;
  if (!listAll && query.cursor && query.cursor.trim().length > 0) {
    decodedCursor = decodeStudentCursor(query.cursor.trim());
    if (!decodedCursor) {
      return { ok: false, message: "Parameter cursor paginasi tidak valid." };
    }
  }

  const filtered = allStudents.filter((student) => {
    if (classIdFilter && student.classId !== classIdFilter) {
      return false;
    }
    if (activeFilter === "active" && !student.active) {
      return false;
    }
    if (activeFilter === "inactive" && student.active) {
      return false;
    }
    if (searchNeedle) {
      const nameMatch = student.nameLower.includes(searchNeedle);
      const nisnMatch = student.nisn.toLowerCase().includes(searchNeedle);
      const nisMatch = student.nis ? student.nis.toLowerCase().includes(searchNeedle) : false;
      if (!nameMatch && !nisnMatch && !nisMatch) {
        return false;
      }
    }
    return true;
  });

  const sorted = [...filtered].sort((left, right) =>
    compareStudents(left, right, sortField, direction),
  );

  if (listAll) {
    return {
      ok: true,
      response: {
        students: sorted,
        nextCursor: null,
        totalCount,
        filteredCount: sorted.length,
        academicYear,
      },
    };
  }

  let startIndex = 0;
  if (decodedCursor) {
    const exactIndex = sorted.findIndex((item) => item.id === decodedCursor.id);
    if (exactIndex >= 0) {
      startIndex = exactIndex + 1;
    } else {
      const factor = direction === "asc" ? 1 : -1;
      const fallbackIndex = sorted.findIndex((item) => {
        const cmp = idCollator.compare(getStudentSortValue(item, sortField), decodedCursor.v);
        if (cmp !== 0) {
          return factor * cmp > 0;
        }
        return item.id.localeCompare(decodedCursor.id) > 0;
      });
      startIndex = fallbackIndex >= 0 ? fallbackIndex : sorted.length;
    }
  }

  const page = sorted.slice(startIndex, startIndex + limit);
  const hasMore = startIndex + limit < sorted.length;
  const lastItem = page[page.length - 1];
  const nextCursor =
    hasMore && lastItem
      ? encodeStudentCursor({
          v: getStudentSortValue(lastItem, sortField),
          id: lastItem.id,
        })
      : null;

  return {
    ok: true,
    response: {
      students: page,
      nextCursor,
      totalCount,
      filteredCount: sorted.length,
      academicYear,
    },
  };
}
