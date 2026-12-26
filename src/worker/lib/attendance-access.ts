import {
  ATTENDANCE_CORRECTION_ROLES,
  ATTENDANCE_LIST_ROLES,
  ATTENDANCE_SCAN_ROLES,
} from "../../shared/attendance.ts";
import type { StaffRole } from "../../shared/domain.ts";
import {
  assignmentCoversAttendanceDate,
  assignmentMatchesClass,
} from "../../shared/homeroom-scope.ts";
import type { HomeroomAssignment, StaffProfile } from "../../shared/schemas.ts";
import type { ClassRecord } from "../../shared/students.ts";

const SCHOOL_WIDE_LIST_ROLES: readonly StaffRole[] = ["admin", "tu", "headmaster"];

export function staffHasAnyRole(
  staff: Pick<StaffProfile, "roles">,
  allowed: readonly StaffRole[],
): boolean {
  return staff.roles.some((role) => allowed.includes(role));
}

export function canScanAttendance(staff: Pick<StaffProfile, "roles">): boolean {
  return staffHasAnyRole(staff, ATTENDANCE_SCAN_ROLES);
}

export function canListAttendance(staff: Pick<StaffProfile, "roles">): boolean {
  return staffHasAnyRole(staff, ATTENDANCE_LIST_ROLES);
}

export function canCorrectAttendanceRole(staff: Pick<StaffProfile, "roles">): boolean {
  return staffHasAnyRole(staff, ATTENDANCE_CORRECTION_ROLES);
}

export function hasSchoolWideAttendanceList(staff: Pick<StaffProfile, "roles">): boolean {
  return staffHasAnyRole(staff, SCHOOL_WIDE_LIST_ROLES);
}

export function classMatchesAssignment(
  assignment: HomeroomAssignment,
  classId: string,
  className: string,
  academicYear: string,
): boolean {
  return assignmentMatchesClass(assignment, classId, className, academicYear);
}

export function homeroomCanViewClassOnDate(options: {
  assignments: readonly HomeroomAssignment[];
  classId: string;
  className: string;
  academicYear: string;
  dateKey: string;
}): boolean {
  return options.assignments.some(
    (assignment) =>
      assignmentCoversAttendanceDate(assignment, options.dateKey, options.academicYear) &&
      classMatchesAssignment(assignment, options.classId, options.className, options.academicYear),
  );
}

export function homeroomCanCorrectClass(options: {
  assignments: readonly HomeroomAssignment[];
  classId: string;
  className: string;
  academicYear: string;
}): boolean {
  return options.assignments.some(
    (assignment) =>
      assignment.active &&
      assignment.academicYear === options.academicYear &&
      classMatchesAssignment(assignment, options.classId, options.className, options.academicYear),
  );
}

export function canViewAttendanceClass(options: {
  staff: Pick<StaffProfile, "roles">;
  assignments: readonly HomeroomAssignment[];
  classId: string;
  className: string;
  academicYear: string;
  dateKey: string;
}): boolean {
  if (hasSchoolWideAttendanceList(options.staff)) {
    return true;
  }
  if (!options.staff.roles.includes("homeroom_teacher")) {
    return false;
  }
  return homeroomCanViewClassOnDate(options);
}

export function canCorrectAttendanceClass(options: {
  staff: Pick<StaffProfile, "roles">;
  assignments: readonly HomeroomAssignment[];
  classId: string;
  className: string;
  academicYear: string;
}): boolean {
  if (options.staff.roles.includes("admin")) {
    return true;
  }
  if (!options.staff.roles.includes("homeroom_teacher")) {
    return false;
  }
  return homeroomCanCorrectClass(options);
}

export function resolveVisibleClasses(options: {
  staff: Pick<StaffProfile, "roles">;
  assignments: readonly HomeroomAssignment[];
  classes: readonly ClassRecord[];
  academicYear: string;
  dateKey: string;
}): Array<{ classId: string; className: string }> {
  const visible = options.classes.filter((cls) =>
    canViewAttendanceClass({
      staff: options.staff,
      assignments: options.assignments,
      classId: cls.id,
      className: cls.name,
      academicYear: options.academicYear,
      dateKey: options.dateKey,
    }),
  );

  return visible.map((cls) => ({ classId: cls.id, className: cls.name }));
}

export function resolveClassIdFilter(
  classIdFilter: string,
  classes: readonly ClassRecord[],
  academicYear: string,
): string {
  const trimmed = classIdFilter.trim();
  if (!trimmed) {
    return "";
  }

  const exact = classes.find((cls) => cls.id === trimmed);
  if (exact) {
    return exact.id;
  }

  const matched = classes.find((cls) =>
    assignmentMatchesClass(
      { classId: trimmed, className: trimmed, academicYear },
      cls.id,
      cls.name,
      academicYear,
    ),
  );
  return matched?.id ?? trimmed;
}
