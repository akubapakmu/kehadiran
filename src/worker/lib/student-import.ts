import { DateKeySchema } from "../../shared/schemas.ts";
import {
  ClassNameSchema,
  type ClassRecord,
  type ImportCommitConflict,
  type ImportCommitInput,
  type ImportCommitResult,
  type ImportFieldDiff,
  type ImportPreviewInput,
  type ImportPreviewResult,
  type ImportPreviewRow,
  makeClassDocId,
  type NormalizedImportStudent,
  normalizeStudentName,
  normalizeStudentNameLower,
  type RawStudentImportRow,
  type StudentGender,
  StudentNameSchema,
  type StudentNisnIndexDoc,
  type StudentRecord,
} from "../../shared/students.ts";
import { type FirestoreClient, FirestoreConflictError } from "./firestore.ts";
import { buildR2Key, getCacheControlForPrefix } from "./r2.ts";
import {
  chunkArray,
  idCollator,
  loadClassesForAcademicYear,
  normalizeClassName,
} from "./student-store.ts";
import { hydrateStudentRecord } from "./students.ts";

export interface StagedStudentImport {
  version: 1;
  importId: string;
  academicYear: string;
  fileName: string | null;
  createdAt: string;
  createdBy: string;
  committedAt: string | null;
  committedBy: string | null;
  preview: ImportPreviewResult;
}

function parseImportGender(rawGender: string): StudentGender | null {
  const cleaned = rawGender.trim().toLowerCase();
  if (cleaned === "l" || cleaned === "laki-laki" || cleaned === "laki - laki") {
    return "L";
  }
  if (cleaned === "p" || cleaned === "perempuan") {
    return "P";
  }
  return null;
}

function parseImportActiveStatus(rawStatus: string | undefined): boolean | null {
  const cleaned = (rawStatus ?? "").trim().toLowerCase();
  if (cleaned === "" || cleaned === "aktif") {
    return true;
  }
  if (cleaned === "nonaktif") {
    return false;
  }
  return null;
}

export function computeStudentImportDiffs(
  existing: StudentRecord,
  normalized: NormalizedImportStudent,
): ImportFieldDiff[] {
  const diffs: ImportFieldDiff[] = [];

  if ((existing.nis ?? null) !== (normalized.nis ?? null)) {
    diffs.push({
      field: "nis",
      label: "NIS",
      before: existing.nis ?? "-",
      after: normalized.nis ?? "-",
    });
  }

  if (existing.name !== normalized.name) {
    diffs.push({
      field: "name",
      label: "Nama Lengkap",
      before: existing.name,
      after: normalized.name,
    });
  }

  if (existing.classId !== normalized.classId || existing.className !== normalized.className) {
    diffs.push({
      field: "className",
      label: "Kelas",
      before: existing.className,
      after: normalized.className,
    });
  }

  if (existing.gender !== normalized.gender) {
    diffs.push({
      field: "gender",
      label: "Jenis Kelamin",
      before: existing.gender,
      after: normalized.gender,
    });
  }

  if ((existing.birthDate ?? null) !== (normalized.birthDate ?? null)) {
    diffs.push({
      field: "birthDate",
      label: "Tanggal Lahir",
      before: existing.birthDate ?? "-",
      after: normalized.birthDate ?? "-",
    });
  }

  if (existing.active !== normalized.active) {
    diffs.push({
      field: "active",
      label: "Status Aktif",
      before: existing.active ? "Aktif" : "Nonaktif",
      after: normalized.active ? "Aktif" : "Nonaktif",
    });
  }

  return diffs;
}

async function loadExistingStudentsByNisn(
  firestore: FirestoreClient,
): Promise<Map<string, StudentRecord>> {
  const [studentRows, nisnRows] = await Promise.all([
    firestore.runQuery<Partial<StudentRecord>>({ from: [{ collectionId: "students" }] }),
    firestore.runQuery<Partial<StudentNisnIndexDoc>>({
      from: [{ collectionId: "studentNisns" }],
    }),
  ]);

  const byId = new Map<string, StudentRecord>();
  const byNisn = new Map<string, StudentRecord>();

  for (const row of studentRows) {
    const hydrated = hydrateStudentRecord(row.id, row.data);
    byId.set(hydrated.id, hydrated);
    if (hydrated.nisn) {
      byNisn.set(hydrated.nisn, hydrated);
    }
  }

  for (const idx of nisnRows) {
    const nisn = idx.data.nisn ?? idx.id;
    const studentId = idx.data.studentId;
    if (nisn && studentId) {
      const target = byId.get(studentId);
      if (target) {
        byNisn.set(nisn, target);
      }
    }
  }

  return byNisn;
}

export function buildImportPreviewRows(options: {
  rawRows: readonly RawStudentImportRow[];
  academicYear: string;
  existingClasses: readonly ClassRecord[];
  existingStudentsByNisn: ReadonlyMap<string, StudentRecord>;
}): {
  rows: ImportPreviewRow[];
  newClassNames: string[];
  summary: ImportPreviewResult["summary"];
} {
  const { rawRows, academicYear, existingClasses, existingStudentsByNisn } = options;

  const existingClassById = new Map<string, ClassRecord>();
  for (const cls of existingClasses) {
    existingClassById.set(cls.id, cls);
  }

  const canonicalNewClassNamesById = new Map<string, string>();
  const seenNisnsInFile = new Map<string, number>();

  let newCount = 0;
  let updateCount = 0;
  let unchangedCount = 0;
  let errorCount = 0;

  const previewRows: ImportPreviewRow[] = rawRows.map((raw) => {
    const errors: string[] = [];

    const cleanNisn = raw.nisn.trim();
    if (!cleanNisn) {
      errors.push("NISN wajib diisi (tepat 10 digit angka).");
    } else if (!/^\d{10}$/.test(cleanNisn)) {
      errors.push("NISN harus terdiri dari tepat 10 digit angka (pertahankan angka nol di depan).");
    } else {
      const previousRow = seenNisnsInFile.get(cleanNisn);
      if (previousRow !== undefined) {
        errors.push(
          `NISN ${cleanNisn} ganda di dalam berkas impor (sama dengan baris ${previousRow}).`,
        );
      } else {
        seenNisnsInFile.set(cleanNisn, raw.rowNumber);
      }
    }

    const rawNis = (raw.nis ?? "").trim();
    let normalizedNis: string | null = null;
    if (rawNis.length > 32) {
      errors.push("NIS lokal maksimal 32 karakter.");
    } else if (rawNis.length > 0) {
      normalizedNis = rawNis;
    }

    const cleanName = normalizeStudentName(raw.name ?? "");
    const parsedName = StudentNameSchema.safeParse(cleanName);
    if (!parsedName.success) {
      errors.push(parsedName.error.issues[0]?.message ?? "Nama lengkap siswa tidak valid.");
    }

    const cleanClassInput = normalizeClassName(raw.className ?? "");
    const parsedClass = ClassNameSchema.safeParse(cleanClassInput);
    let classId = "";
    let resolvedClassName = "";
    if (!parsedClass.success) {
      errors.push(parsedClass.error.issues[0]?.message ?? "Nama kelas tidak valid.");
    } else {
      classId = makeClassDocId(academicYear, parsedClass.data);
      const existingClass = existingClassById.get(classId);
      if (existingClass) {
        resolvedClassName = existingClass.name;
      } else {
        const seenClassName = canonicalNewClassNamesById.get(classId);
        if (seenClassName) {
          resolvedClassName = seenClassName;
        } else {
          resolvedClassName = parsedClass.data;
        }
      }
    }

    const parsedGender = parseImportGender(raw.gender ?? "");
    if (!parsedGender) {
      errors.push("Jenis kelamin harus diisi L atau P.");
    }

    const rawBirthDate = (raw.birthDate ?? "").trim();
    let normalizedBirthDate: string | null = null;
    if (rawBirthDate.length > 0) {
      const parsedBirth = DateKeySchema.safeParse(rawBirthDate);
      if (!parsedBirth.success) {
        errors.push("Tanggal lahir harus menggunakan format YYYY-MM-DD yang valid.");
      } else {
        normalizedBirthDate = parsedBirth.data;
      }
    }

    const parsedActive = parseImportActiveStatus(raw.status);
    if (parsedActive === null) {
      errors.push("Status aktif harus dikosongkan, Aktif, atau Nonaktif.");
    }

    if (
      errors.length > 0 ||
      !parsedName.success ||
      !parsedClass.success ||
      !parsedGender ||
      parsedActive === null
    ) {
      errorCount += 1;
      return {
        rowNumber: raw.rowNumber,
        status: "error",
        raw,
        normalized: null,
        existingStudentId: null,
        diffs: [],
        errors,
      };
    }

    if (!existingClassById.has(classId) && !canonicalNewClassNamesById.has(classId)) {
      canonicalNewClassNamesById.set(classId, resolvedClassName);
    }

    const normalized: NormalizedImportStudent = {
      nisn: cleanNisn,
      nis: normalizedNis,
      name: parsedName.data,
      className: resolvedClassName,
      classId,
      gender: parsedGender,
      birthDate: normalizedBirthDate,
      active: parsedActive,
    };

    const existing = existingStudentsByNisn.get(cleanNisn);
    if (!existing) {
      newCount += 1;
      return {
        rowNumber: raw.rowNumber,
        status: "new",
        raw,
        normalized,
        existingStudentId: null,
        diffs: [],
        errors: [],
      };
    }

    const diffs = computeStudentImportDiffs(existing, normalized);
    if (diffs.length === 0) {
      unchangedCount += 1;
      return {
        rowNumber: raw.rowNumber,
        status: "unchanged",
        raw,
        normalized,
        existingStudentId: existing.id,
        diffs: [],
        errors: [],
      };
    }

    updateCount += 1;
    return {
      rowNumber: raw.rowNumber,
      status: "update",
      raw,
      normalized,
      existingStudentId: existing.id,
      diffs,
      errors: [],
    };
  });

  const neededNewClasses = new Map<string, string>();
  for (const row of previewRows) {
    if ((row.status === "new" || row.status === "update") && row.normalized) {
      if (!existingClassById.has(row.normalized.classId)) {
        neededNewClasses.set(row.normalized.classId, row.normalized.className);
      }
    }
  }

  const newClassNames = Array.from(neededNewClasses.values()).sort((left, right) =>
    idCollator.compare(left, right),
  );

  return {
    rows: previewRows,
    newClassNames,
    summary: {
      totalRows: rawRows.length,
      newCount,
      updateCount,
      unchangedCount,
      errorCount,
    },
  };
}

export async function createStudentImportPreview(options: {
  firestore: FirestoreClient;
  storage: R2Bucket;
  academicYear: string;
  actorUid: string;
  input: ImportPreviewInput;
}): Promise<ImportPreviewResult> {
  const { firestore, storage, academicYear, actorUid, input } = options;

  const [existingClasses, existingStudentsByNisn] = await Promise.all([
    loadClassesForAcademicYear(firestore, academicYear),
    loadExistingStudentsByNisn(firestore),
  ]);

  const { rows, newClassNames, summary } = buildImportPreviewRows({
    rawRows: input.rows,
    academicYear,
    existingClasses,
    existingStudentsByNisn,
  });

  const importId = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const preview: ImportPreviewResult = {
    importId,
    academicYear,
    fileName: input.fileName?.trim() || null,
    createdAt,
    summary,
    newClassNames,
    rows,
  };

  const staged: StagedStudentImport = {
    version: 1,
    importId,
    academicYear,
    fileName: preview.fileName,
    createdAt,
    createdBy: actorUid,
    committedAt: null,
    committedBy: null,
    preview,
  };

  const r2Key = buildR2Key("imports", `${importId}.json`);
  await storage.put(r2Key, JSON.stringify(staged), {
    httpMetadata: {
      contentType: "application/json",
      cacheControl: getCacheControlForPrefix("imports"),
    },
  });

  return preview;
}

export async function commitStudentImport(options: {
  firestore: FirestoreClient;
  storage: R2Bucket;
  importId: string;
  actorUid: string;
  input: ImportCommitInput;
}): Promise<
  | { status: "invalid_id" }
  | { status: "not_found" }
  | { status: "already_committed" }
  | { status: "ok"; result: ImportCommitResult }
> {
  const { firestore, storage, importId, actorUid, input } = options;

  let r2Key: string;
  try {
    r2Key = buildR2Key("imports", `${importId}.json`);
  } catch {
    return { status: "invalid_id" };
  }

  const storedObject = await storage.get(r2Key);
  if (!storedObject) {
    return { status: "not_found" };
  }

  const rawJson = new TextDecoder().decode(await storedObject.arrayBuffer());
  const staged = JSON.parse(rawJson) as StagedStudentImport;
  if (staged.committedAt !== null) {
    return { status: "already_committed" };
  }

  const updateNisnSet = new Set(input.updateNisns);
  const committedAt = new Date().toISOString();

  let errorCount = 0;
  let unchangedCount = 0;
  let skippedUpdateCount = 0;
  const rowsToWrite: ImportPreviewRow[] = [];

  for (const row of staged.preview.rows) {
    if (row.status === "error" || !row.normalized) {
      errorCount += 1;
      continue;
    }
    if (row.status === "unchanged") {
      unchangedCount += 1;
      continue;
    }
    if (row.status === "update") {
      if (!updateNisnSet.has(row.normalized.nisn)) {
        skippedUpdateCount += 1;
        continue;
      }
      rowsToWrite.push(row);
      continue;
    }
    if (row.status === "new") {
      rowsToWrite.push(row);
    }
  }

  const existingClasses = await loadClassesForAcademicYear(firestore, staged.academicYear);
  const classMap = new Map<string, ClassRecord>();
  for (const cls of existingClasses) {
    classMap.set(cls.id, cls);
  }

  const classesToEnsure = new Map<string, string>();
  for (const row of rowsToWrite) {
    if (row.normalized && !classMap.has(row.normalized.classId)) {
      classesToEnsure.set(row.normalized.classId, row.normalized.className);
    }
  }

  const createdClasses: string[] = [];
  for (const [classId, className] of classesToEnsure.entries()) {
    try {
      let createdNow = false;
      await firestore.runTransaction(async (tx) => {
        const snap = await tx.get<Partial<ClassRecord>>(`classes/${classId}`);
        if (snap.exists && snap.data) {
          classMap.set(classId, hydrateClassFromSnap(classId, snap.data));
          return;
        }
        const classDoc: ClassRecord = {
          id: classId,
          name: className,
          academicYear: staged.academicYear,
          createdAt: committedAt,
          updatedAt: committedAt,
        };
        tx.create(`classes/${classId}`, classDoc as unknown as Record<string, unknown>);
        classMap.set(classId, classDoc);
        createdNow = true;
      });
      if (createdNow) {
        createdClasses.push(className);
      }
    } catch (error) {
      if (error instanceof FirestoreConflictError) {
        const snap = await firestore.getDocument<Partial<ClassRecord>>(`classes/${classId}`);
        if (snap.exists && snap.data) {
          classMap.set(classId, hydrateClassFromSnap(classId, snap.data));
        }
      } else {
        throw error;
      }
    }
  }
  createdClasses.sort((left, right) => idCollator.compare(left, right));

  let createdCount = 0;
  let updatedCount = 0;
  const conflicts: ImportCommitConflict[] = [];

  const applyChunk = async (batch: readonly ImportPreviewRow[]) => {
    let batchCreated = 0;
    let batchUpdated = 0;
    const batchConflicts: ImportCommitConflict[] = [];

    await firestore.runTransaction(async (tx) => {
      batchCreated = 0;
      batchUpdated = 0;
      batchConflicts.length = 0;

      for (const row of batch) {
        const norm = row.normalized;
        if (!norm) {
          continue;
        }
        const resolvedClassName = classMap.get(norm.classId)?.name ?? norm.className;

        if (row.status === "new") {
          const nisnSnap = await tx.get<Partial<StudentNisnIndexDoc>>(`studentNisns/${norm.nisn}`);
          if (nisnSnap.exists) {
            batchConflicts.push({
              rowNumber: row.rowNumber,
              nisn: norm.nisn,
              message: `NISN ${norm.nisn} sudah terdaftar pada database sebelum impor disimpan.`,
            });
            continue;
          }

          const studentId = crypto.randomUUID();
          const studentDoc: StudentRecord = {
            id: studentId,
            nisn: norm.nisn,
            nis: norm.nis,
            name: norm.name,
            nameLower: normalizeStudentNameLower(norm.name),
            gender: norm.gender,
            birthDate: norm.birthDate,
            classId: norm.classId,
            className: resolvedClassName,
            academicYear: staged.academicYear,
            active: norm.active,
            lastAttendanceDate: null,
            createdAt: committedAt,
            updatedAt: committedAt,
            createdBy: actorUid,
            updatedBy: actorUid,
          };

          tx.create(`studentNisns/${norm.nisn}`, {
            nisn: norm.nisn,
            studentId,
            createdAt: committedAt,
            updatedAt: committedAt,
          });
          tx.create(`students/${studentId}`, studentDoc as unknown as Record<string, unknown>);
          batchCreated += 1;
          continue;
        }

        if (row.status === "update") {
          const nisnSnap = await tx.get<Partial<StudentNisnIndexDoc>>(`studentNisns/${norm.nisn}`);
          const targetId = nisnSnap.data?.studentId ?? row.existingStudentId;
          if (!nisnSnap.exists || !targetId) {
            batchConflicts.push({
              rowNumber: row.rowNumber,
              nisn: norm.nisn,
              message: `Indeks NISN ${norm.nisn} berubah atau telah dihapus sebelum impor disimpan.`,
            });
            continue;
          }

          const studentSnap = await tx.get<Partial<StudentRecord>>(`students/${targetId}`);
          if (!studentSnap.exists) {
            batchConflicts.push({
              rowNumber: row.rowNumber,
              nisn: norm.nisn,
              message: `Dokumen siswa untuk NISN ${norm.nisn} tidak lagi ditemukan.`,
            });
            continue;
          }

          tx.update(`students/${targetId}`, {
            nis: norm.nis,
            name: norm.name,
            nameLower: normalizeStudentNameLower(norm.name),
            gender: norm.gender,
            birthDate: norm.birthDate,
            classId: norm.classId,
            className: resolvedClassName,
            academicYear: staged.academicYear,
            active: norm.active,
            updatedAt: committedAt,
            updatedBy: actorUid,
          });
          batchUpdated += 1;
        }
      }
    });

    createdCount += batchCreated;
    updatedCount += batchUpdated;
    conflicts.push(...batchConflicts);
  };

  // Maksimal 40 siswa per transaksi (~80 operasi tulis, jauh di bawah batas 500 operasi Firestore)
  for (const batch of chunkArray(rowsToWrite, 40)) {
    try {
      await applyChunk(batch);
    } catch (error) {
      if (error instanceof FirestoreConflictError && batch.length > 1) {
        for (const singleRow of batch) {
          try {
            await applyChunk([singleRow]);
          } catch (singleError) {
            if (singleError instanceof FirestoreConflictError && singleRow.normalized) {
              conflicts.push({
                rowNumber: singleRow.rowNumber,
                nisn: singleRow.normalized.nisn,
                message: singleError.message,
              });
            } else {
              throw singleError;
            }
          }
        }
      } else if (error instanceof FirestoreConflictError && batch[0]?.normalized) {
        conflicts.push({
          rowNumber: batch[0].rowNumber,
          nisn: batch[0].normalized.nisn,
          message: error.message,
        });
      } else {
        throw error;
      }
    }
  }

  const committedStaging: StagedStudentImport = {
    ...staged,
    committedAt,
    committedBy: actorUid,
  };

  await storage.put(r2Key, JSON.stringify(committedStaging), {
    httpMetadata: {
      contentType: "application/json",
      cacheControl: getCacheControlForPrefix("imports"),
    },
  });

  return {
    status: "ok",
    result: {
      importId: staged.importId,
      academicYear: staged.academicYear,
      committedAt,
      createdCount,
      updatedCount,
      skippedUpdateCount,
      unchangedCount,
      errorCount,
      createdClasses,
      conflicts,
    },
  };
}

function hydrateClassFromSnap(docId: string, raw: Partial<ClassRecord>): ClassRecord {
  return {
    id: raw.id ?? docId,
    name: normalizeClassName(String(raw.name ?? "")),
    academicYear: String(raw.academicYear ?? ""),
    createdAt: String(raw.createdAt ?? ""),
    updatedAt: String(raw.updatedAt ?? ""),
  };
}
