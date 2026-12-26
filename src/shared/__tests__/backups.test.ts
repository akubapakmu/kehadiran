import { describe, expect, it } from "vitest";
import {
  BACKUP_CRON_UTC,
  BACKUP_FILE_NAMES,
  BACKUP_RETENTION_DAYS,
  BackupIdSchema,
  BackupManifestSchema,
  manualBackupId,
  scheduledBackupId,
} from "../backups.ts";

describe("kontrak cadangan ABS-14", () => {
  it("memakai retensi 3 tahun dan cron 22.00 WIB", () => {
    expect(BACKUP_RETENTION_DAYS).toBe(1095);
    expect(BACKUP_CRON_UTC).toBe("0 15 * * *");
    expect(BACKUP_FILE_NAMES).toContain("snapshot.json");
    expect(BACKUP_FILE_NAMES).toContain("attendance.csv");
  });

  it("menyusun kode cadangan harian dan manual yang aman untuk path", () => {
    expect(scheduledBackupId("2026-12-26")).toBe("harian-2026-12-26");
    expect(BackupIdSchema.parse("harian-2026-12-26")).toBe("harian-2026-12-26");

    const manualId = manualBackupId(new Date("2026-12-26T15:04:05.000Z"));
    expect(manualId).toBe("manual-20261226T150405Z");
    expect(BackupIdSchema.parse(manualId)).toBe(manualId);
  });

  it("menolak kode cadangan yang tidak dikenali", () => {
    expect(BackupIdSchema.safeParse("../rahasia").success).toBe(false);
    expect(BackupIdSchema.safeParse("harian-26-12-2026").success).toBe(false);
  });

  it("menerima manifes cadangan fiktif", () => {
    const parsed = BackupManifestSchema.parse({
      id: "harian-2026-12-26",
      createdAt: "2026-12-26T15:00:00.000Z",
      schoolDate: "2026-12-26",
      trigger: "scheduled",
      actorUid: null,
      actorName: null,
      academicYear: "2026/2027",
      schoolName: "SMP Negeri 1 Dawe Kudus",
      counts: {
        staff: 2,
        students: 4,
        classes: 2,
        classAssignments: 1,
        holidays: 1,
        attendanceEntries: 3,
        attendanceChanges: 1,
      },
      files: [
        {
          name: "manifest.json",
          contentType: "application/json; charset=utf-8",
          bytes: 120,
        },
      ],
    });

    expect(parsed.counts.students).toBe(4);
    expect(parsed.actorName).toBeNull();
  });
});
