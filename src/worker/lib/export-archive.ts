import {
  type ArchiveExportQuery,
  type ArchiveExportResult,
  canExportFlyerAllClasses,
  canExportKind,
  EXPORT_CONTENT_TYPES,
  EXPORT_MAX_BYTES,
  type ExportKind,
} from "../../shared/exports.ts";
import { assignmentMatchesClass } from "../../shared/homeroom-scope.ts";
import type { HomeroomAssignment, StaffProfile } from "../../shared/schemas.ts";
import {
  canViewAttendanceClass,
  hasSchoolWideAttendanceList,
  resolveClassIdFilter,
} from "./attendance-access.ts";
import { resolveSchoolClock } from "./attendance-store.ts";
import type { FirestoreClient } from "./firestore.ts";
import { buildR2Key, getCacheControlForPrefix } from "./r2.ts";
import { loadSchoolSettings, loadStaffHomeroomAssignments } from "./school-data.ts";
import { loadClassesForAcademicYear } from "./student-store.ts";

const CLASS_SCOPED_EXPORT_KINDS: readonly ExportKind[] = [
  "recap_xlsx",
  "recap_pdf",
  "class_report_pdf",
  "flyer_jpg",
];

export type ExportArchiveFailure = {
  ok: false;
  status: 400 | 403 | 413 | 503;
  message: string;
};

export type ExportArchiveSuccess = {
  ok: true;
  result: ArchiveExportResult;
};

export type ExportArchiveOutcome = ExportArchiveSuccess | ExportArchiveFailure;

export function normalizeExportContentType(header: string | undefined): string {
  return (header ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
}

export function resolveExportDateFolder(
  query: Pick<ArchiveExportQuery, "dateKey" | "fromDate">,
  todayKey: string,
): string {
  return query.dateKey?.trim() || query.fromDate?.trim() || todayKey;
}

function homeroomOwnsReportClass(options: {
  assignments: readonly HomeroomAssignment[];
  classId: string;
  className: string;
  academicYear: string;
}): boolean {
  return options.assignments.some((assignment) =>
    assignmentMatchesClass(assignment, options.classId, options.className, options.academicYear),
  );
}

export async function assertExportArchiveAccess(options: {
  firestore: FirestoreClient;
  staff: StaffProfile;
  query: ArchiveExportQuery;
  now?: Date;
}): Promise<{ ok: true; dateFolder: string } | ExportArchiveFailure> {
  const { firestore, staff, query } = options;

  if (!canExportKind(staff.roles, query.kind)) {
    return {
      ok: false,
      status: 403,
      message: "Anda tidak memiliki izin untuk mengarsipkan berkas ini.",
    };
  }

  const classId = query.classId?.trim() ?? "";
  if (query.kind === "flyer_jpg" && !classId && !canExportFlyerAllClasses(staff.roles)) {
    return {
      ok: false,
      status: 403,
      message: "Anda tidak memiliki izin untuk mengarsipkan flyer semua kelas.",
    };
  }

  if (
    query.kind === "class_report_pdf" &&
    !classId &&
    !hasSchoolWideAttendanceList(staff) &&
    staff.roles.includes("homeroom_teacher")
  ) {
    const settings = await loadSchoolSettings(firestore);
    const assignments = await loadStaffHomeroomAssignments(
      firestore,
      settings.academicYear,
      staff.uid,
    );
    if (assignments.length === 0) {
      return {
        ok: false,
        status: 403,
        message: "Anda tidak memiliki izin untuk mengarsipkan laporan kelas ini.",
      };
    }
  }

  const settings = await loadSchoolSettings(firestore);
  const todayClock = resolveSchoolClock(options.now ?? new Date(), settings.timezone);
  const dateFolder = resolveExportDateFolder(query, todayClock.dateKey);
  const visibilityDate = query.dateKey?.trim() || query.fromDate?.trim() || todayClock.dateKey;

  if (
    classId &&
    CLASS_SCOPED_EXPORT_KINDS.includes(query.kind) &&
    !hasSchoolWideAttendanceList(staff)
  ) {
    if (!staff.roles.includes("homeroom_teacher")) {
      return {
        ok: false,
        status: 403,
        message: "Anda tidak memiliki izin untuk mengarsipkan berkas kelas ini.",
      };
    }

    const [classes, assignments] = await Promise.all([
      loadClassesForAcademicYear(firestore, settings.academicYear),
      loadStaffHomeroomAssignments(firestore, settings.academicYear, staff.uid),
    ]);
    const resolvedClassId = resolveClassIdFilter(classId, classes, settings.academicYear);
    const matchedClass = classes.find((cls) => cls.id === resolvedClassId);
    const className = matchedClass?.name ?? classId;

    const allowed =
      query.kind === "flyer_jpg"
        ? canViewAttendanceClass({
            staff,
            assignments,
            classId: resolvedClassId,
            className,
            academicYear: settings.academicYear,
            dateKey: visibilityDate,
          })
        : homeroomOwnsReportClass({
            assignments,
            classId: resolvedClassId,
            className,
            academicYear: settings.academicYear,
          });

    if (!allowed) {
      return {
        ok: false,
        status: 403,
        message: "Anda tidak memiliki izin untuk mengarsipkan berkas kelas ini.",
      };
    }
  }

  return { ok: true, dateFolder };
}

export async function archiveExportFile(options: {
  storage: R2Bucket | undefined;
  query: ArchiveExportQuery;
  contentTypeHeader: string | undefined;
  body: ArrayBuffer;
  dateFolder: string;
  now?: Date;
}): Promise<ExportArchiveOutcome> {
  const expectedType = EXPORT_CONTENT_TYPES[options.query.kind];
  const contentType = normalizeExportContentType(options.contentTypeHeader);
  if (contentType !== expectedType) {
    return {
      ok: false,
      status: 400,
      message: "Jenis berkas tidak sesuai dengan jenis ekspor yang dipilih.",
    };
  }

  if (options.body.byteLength === 0) {
    return {
      ok: false,
      status: 400,
      message: "Berkas ekspor tidak boleh kosong.",
    };
  }

  if (options.body.byteLength > EXPORT_MAX_BYTES) {
    return {
      ok: false,
      status: 413,
      message: "Ukuran berkas ekspor maksimal 8 MB. Perkecil berkas, lalu coba lagi.",
    };
  }

  if (!options.storage) {
    return {
      ok: false,
      status: 503,
      message: "Penyimpanan berkas sekolah belum siap. Hubungi admin sekolah, lalu coba lagi.",
    };
  }

  let key: string;
  try {
    key = buildR2Key("exports", options.dateFolder, options.query.filename);
  } catch {
    return {
      ok: false,
      status: 400,
      message: "Nama berkas arsip tidak valid.",
    };
  }

  await options.storage.put(key, options.body, {
    httpMetadata: {
      contentType: expectedType,
      cacheControl: getCacheControlForPrefix("exports"),
    },
  });

  return {
    ok: true,
    result: {
      key,
      kind: options.query.kind,
      filename: options.query.filename,
      contentType: expectedType,
      size: options.body.byteLength,
      archivedAt: (options.now ?? new Date()).toISOString(),
    },
  };
}
