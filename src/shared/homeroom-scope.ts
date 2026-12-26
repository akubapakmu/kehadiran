import { normalizeClassId } from "./domain.ts";
import type { HomeroomAssignment } from "./schemas.ts";
import { makeClassDocId } from "./students.ts";

function classKeysEqual(left: string, right: string): boolean {
  const leftKey = normalizeClassId(left);
  const rightKey = normalizeClassId(right);
  return leftKey.length > 0 && leftKey === rightKey;
}

export function assignmentMatchesClass(
  assignment: Pick<HomeroomAssignment, "classId" | "className" | "academicYear">,
  classId: string,
  className: string,
  academicYear: string,
): boolean {
  if (assignment.classId === classId) {
    return true;
  }

  try {
    const assignmentDocId = makeClassDocId(academicYear, assignment.className);
    if (assignmentDocId === classId) {
      return true;
    }
  } catch {
    // Nama kelas pada penugasan lama bisa kosong atau tidak valid.
  }

  return (
    classKeysEqual(assignment.className, className) ||
    classKeysEqual(assignment.classId, className) ||
    classKeysEqual(assignment.className, classId)
  );
}

export function isDateWithinAssignment(
  dateKey: string,
  assignment: Pick<HomeroomAssignment, "startDate" | "endDate">,
): boolean {
  if (dateKey < assignment.startDate) {
    return false;
  }
  if (assignment.endDate && dateKey > assignment.endDate) {
    return false;
  }
  return true;
}

/**
 * D-24: wali kelas aktif melihat riwayat penuh kelasnya pada tahun ajaran aktif.
 * Wali kelas lama hanya melihat tanggal selama periode penugasannya.
 */
export function assignmentCoversAttendanceDate(
  assignment: HomeroomAssignment,
  dateKey: string,
  academicYear: string,
): boolean {
  if (assignment.academicYear !== academicYear) {
    return false;
  }
  if (assignment.active && assignment.endDate === null) {
    return true;
  }
  return isDateWithinAssignment(dateKey, assignment);
}
