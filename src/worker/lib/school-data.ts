import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import {
  DEFAULT_SCHOOL_SETTINGS,
  type HomeroomAssignment,
  type SchoolSettings,
  SchoolSettingsSchema,
} from "../../shared/schemas.ts";
import type { StoredClassAssignmentDoc } from "./auth.ts";
import type { FirestoreClient } from "./firestore.ts";

export function formatSchoolDateKey(date: Date, timeZone: string): string {
  const tzDate = new TZDate(date, timeZone);
  return format(tzDate, "yyyy-MM-dd");
}

export async function loadSchoolSettings(firestore: FirestoreClient): Promise<SchoolSettings> {
  const snap = await firestore.getDocument<Partial<SchoolSettings>>("settings/school");
  if (!snap.exists || !snap.data) {
    return { ...DEFAULT_SCHOOL_SETTINGS };
  }

  const merged: SchoolSettings = {
    schoolName: snap.data.schoolName ?? DEFAULT_SCHOOL_SETTINGS.schoolName,
    timezone: snap.data.timezone ?? DEFAULT_SCHOOL_SETTINGS.timezone,
    lateThresholdTime: snap.data.lateThresholdTime ?? DEFAULT_SCHOOL_SETTINGS.lateThresholdTime,
    effectiveDays:
      Array.isArray(snap.data.effectiveDays) && snap.data.effectiveDays.length > 0
        ? snap.data.effectiveDays
        : [...DEFAULT_SCHOOL_SETTINGS.effectiveDays],
    academicYear: snap.data.academicYear ?? DEFAULT_SCHOOL_SETTINGS.academicYear,
    logoLandscapeKey: snap.data.logoLandscapeKey ?? null,
    logoSquareKey: snap.data.logoSquareKey ?? null,
  };

  const parsed = SchoolSettingsSchema.safeParse(merged);
  return parsed.success ? parsed.data : { ...DEFAULT_SCHOOL_SETTINGS };
}

export async function loadActiveHomeroomAssignments(
  firestore: FirestoreClient,
  academicYear: string,
  staffUid?: string,
): Promise<HomeroomAssignment[]> {
  const filters: Array<{
    fieldFilter: {
      field: { fieldPath: string };
      op: "EQUAL";
      value: { stringValue: string } | { booleanValue: boolean };
    };
  }> = [
    {
      fieldFilter: {
        field: { fieldPath: "academicYear" },
        op: "EQUAL",
        value: { stringValue: academicYear },
      },
    },
    {
      fieldFilter: {
        field: { fieldPath: "active" },
        op: "EQUAL",
        value: { booleanValue: true },
      },
    },
  ];

  if (staffUid) {
    filters.push({
      fieldFilter: {
        field: { fieldPath: "staffUid" },
        op: "EQUAL",
        value: { stringValue: staffUid },
      },
    });
  }

  const rows = await firestore.runQuery<StoredClassAssignmentDoc>({
    from: [{ collectionId: "classAssignments" }],
    where: {
      compositeFilter: {
        op: "AND",
        filters,
      },
    },
  });

  const collator = new Intl.Collator("id", { numeric: true, sensitivity: "base" });
  return rows
    .map((row) => ({
      id: row.data.id ?? row.id,
      staffUid: row.data.staffUid,
      classId: row.data.classId,
      className: row.data.className,
      academicYear: row.data.academicYear,
      startDate: row.data.startDate,
      endDate: row.data.endDate ?? null,
      active: Boolean(row.data.active),
    }))
    .sort((a, b) => collator.compare(a.className, b.className));
}

/**
 * Memuat seluruh penugasan wali kelas pada tahun ajaran, termasuk yang sudah berakhir.
 * Dipakai untuk cakupan riwayat D-24.
 */
export async function loadStaffHomeroomAssignments(
  firestore: FirestoreClient,
  academicYear: string,
  staffUid: string,
): Promise<HomeroomAssignment[]> {
  const rows = await firestore.runQuery<StoredClassAssignmentDoc>({
    from: [{ collectionId: "classAssignments" }],
    where: {
      compositeFilter: {
        op: "AND",
        filters: [
          {
            fieldFilter: {
              field: { fieldPath: "academicYear" },
              op: "EQUAL",
              value: { stringValue: academicYear },
            },
          },
          {
            fieldFilter: {
              field: { fieldPath: "staffUid" },
              op: "EQUAL",
              value: { stringValue: staffUid },
            },
          },
        ],
      },
    },
  });

  const collator = new Intl.Collator("id", { numeric: true, sensitivity: "base" });
  return rows
    .map((row) => ({
      id: row.data.id ?? row.id,
      staffUid: row.data.staffUid,
      classId: row.data.classId,
      className: row.data.className,
      academicYear: row.data.academicYear,
      startDate: row.data.startDate,
      endDate: row.data.endDate ?? null,
      active: Boolean(row.data.active),
    }))
    .sort((a, b) => collator.compare(a.className, b.className));
}
