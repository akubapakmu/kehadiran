import { describe, expect, it } from "vitest";
import { resolveScanTone } from "../../web/lib/scan-sound.ts";
import {
  classifyCameraError,
  createNisnCooldownTracker,
  inspectCameraEnvironment,
  parseScannedQrPayload,
  SCAN_COOLDOWN_MS,
} from "../../web/lib/scanner.ts";
import { resolveSchoolClock } from "../../worker/lib/attendance-store.ts";
import {
  AttendanceCorrectionInputSchema,
  AttendanceCorrectionReasonSchema,
  AttendanceListQuerySchema,
  ManualAttendanceInputSchema,
  ManualAttendanceReasonSchema,
  ScanAttendanceInputSchema,
} from "../attendance.ts";
import { evaluateArrivalStatus, isEffectiveSchoolDay } from "../domain.ts";
import { assignmentCoversAttendanceDate, assignmentMatchesClass } from "../homeroom-scope.ts";
import { AttendanceReportQuerySchema } from "../reports.ts";

describe("Skema input kehadiran harian (D-06, D-12, D-35)", () => {
  it("menerima NISN 10 digit utuh termasuk nol di depan pada ScanAttendanceInputSchema", () => {
    expect(ScanAttendanceInputSchema.parse({ nisn: " 0091234561 " })).toEqual({
      nisn: "0091234561",
    });
    expect(ScanAttendanceInputSchema.safeParse({ nisn: "91234561" }).success).toBe(false);
    expect(ScanAttendanceInputSchema.safeParse({ nisn: "009123456A" }).success).toBe(false);
  });

  it("mewajibkan alasan manual 3-300 karakter setelah trim (D-35)", () => {
    expect(ManualAttendanceReasonSchema.safeParse("").success).toBe(false);
    expect(ManualAttendanceReasonSchema.safeParse("   ").success).toBe(false);
    expect(ManualAttendanceReasonSchema.safeParse("ab").success).toBe(false);
    expect(ManualAttendanceReasonSchema.safeParse("a".repeat(301)).success).toBe(false);

    const valid = ManualAttendanceInputSchema.parse({
      nisn: "0091234562",
      reason: "  Kartu QR tertinggal di rumah.  ",
    });
    expect(valid).toEqual({
      nisn: "0091234562",
      reason: "Kartu QR tertinggal di rumah.",
    });
  });
});

describe("Kontrak daftar, koreksi, dan rekap absensi (ABS-08)", () => {
  it("mewajibkan alasan koreksi 3-300 karakter setelah trim", () => {
    expect(AttendanceCorrectionReasonSchema.safeParse("").success).toBe(false);
    expect(AttendanceCorrectionReasonSchema.safeParse("ab").success).toBe(false);
    expect(AttendanceCorrectionReasonSchema.safeParse("a".repeat(301)).success).toBe(false);
    expect(
      AttendanceCorrectionInputSchema.parse({
        status: "excused",
        reason: "  Surat izin dari orang tua.  ",
      }),
    ).toEqual({
      status: "excused",
      reason: "Surat izin dari orang tua.",
    });
  });

  it("menerima filter daftar absensi dan rekap sesuai kontrak bersama", () => {
    expect(
      AttendanceListQuerySchema.parse({
        dateKey: "2026-08-17",
        classId: "2026-2027_7a",
        status: "unrecorded",
        sort: "studentName",
        dir: "asc",
        limit: "25",
      }),
    ).toMatchObject({
      dateKey: "2026-08-17",
      status: "unrecorded",
    });
    expect(
      AttendanceReportQuerySchema.parse({
        fromDate: "2026-08-17",
        toDate: "2026-08-18",
        classId: "2026-2027_7a",
        sort: "className",
      }),
    ).toMatchObject({
      fromDate: "2026-08-17",
      toDate: "2026-08-18",
    });
  });

  it("mencocokkan penugasan wali kelas lama yang memakai kunci kelas pendek (D-24)", () => {
    expect(
      assignmentMatchesClass(
        { classId: "7a", className: "7A", academicYear: "2026/2027" },
        "2026-2027_7a",
        "7A",
        "2026/2027",
      ),
    ).toBe(true);
    expect(
      assignmentCoversAttendanceDate(
        {
          id: "asg-1",
          staffUid: "staff-wali",
          classId: "7a",
          className: "7A",
          academicYear: "2026/2027",
          startDate: "2026-07-15",
          endDate: null,
          active: true,
        },
        "2026-08-17",
        "2026/2027",
      ),
    ).toBe(true);
    expect(
      assignmentCoversAttendanceDate(
        {
          id: "asg-old",
          staffUid: "staff-wali-lama",
          classId: "7a",
          className: "7A",
          academicYear: "2026/2027",
          startDate: "2026-07-15",
          endDate: "2026-08-10",
          active: false,
        },
        "2026-08-17",
        "2026/2027",
      ),
    ).toBe(false);
  });
});

describe("Evaluasi jam batas & pergantian hari zona waktu sekolah (D-23)", () => {
  it("menetapkan kedatangan tepat 07:00 sebagai Hadir dan 07:01 sebagai Terlambat", () => {
    expect(evaluateArrivalStatus("06:59", "07:00")).toBe("present");
    expect(evaluateArrivalStatus("07:00", "07:00")).toBe("present");
    expect(evaluateArrivalStatus("07:01", "07:00")).toBe("late");
  });

  it("menggeser dateKey tepat saat tengah malam pada zona waktu sekolah Asia/Jakarta", () => {
    const beforeMidnightWib = resolveSchoolClock(
      new Date("2026-08-17T16:59:00.000Z"),
      "Asia/Jakarta",
    );
    expect(beforeMidnightWib.dateKey).toBe("2026-08-17");
    expect(beforeMidnightWib.timeHHmm).toBe("23:59");
    expect(beforeMidnightWib.weekday).toBe("mon");

    const afterMidnightWib = resolveSchoolClock(
      new Date("2026-08-17T17:01:00.000Z"),
      "Asia/Jakarta",
    );
    expect(afterMidnightWib.dateKey).toBe("2026-08-18");
    expect(afterMidnightWib.timeHHmm).toBe("00:01");
    expect(afterMidnightWib.weekday).toBe("tue");
  });

  it("menghormati hari efektif sekolah dan pengecualian libur", () => {
    const effectiveDays = ["mon", "tue", "wed", "thu", "fri", "sat"] as const;
    expect(isEffectiveSchoolDay("tue", effectiveDays, false)).toBe(true);
    expect(isEffectiveSchoolDay("tue", effectiveDays, true)).toBe(false);
    expect(isEffectiveSchoolDay("sun", effectiveDays, false)).toBe(false);
  });
});

describe("Helper pemindai QR klien, cooldown 3 detik, dan nada status (D-06, D-36)", () => {
  it("memvalidasi payload QR harus tepat 10 digit angka NISN", () => {
    expect(parseScannedQrPayload("0091234561")).toEqual({
      valid: true,
      nisn: "0091234561",
    });
    expect(parseScannedQrPayload("  0081234564\n")).toEqual({
      valid: true,
      nisn: "0081234564",
    });

    const emptyQr = parseScannedQrPayload("   ");
    expect(emptyQr.valid).toBe(false);

    const urlQr = parseScannedQrPayload("https://contoh.sch.id/siswa/0091234561");
    expect(urlQr.valid).toBe(false);

    const shortQr = parseScannedQrPayload("009123456");
    expect(shortQr.valid).toBe(false);

    const longQr = parseScannedQrPayload("00912345619");
    expect(longQr.valid).toBe(false);

    const alphaQr = parseScannedQrPayload("009123456X");
    expect(alphaQr.valid).toBe(false);
  });

  it("menerapkan cooldown 3 detik per NISN dan mengizinkan release saat jaringan gagal", () => {
    expect(SCAN_COOLDOWN_MS).toBe(3_000);
    const tracker = createNisnCooldownTracker();

    // T=1000ms: Aisyah (0091234561) diterima
    expect(tracker.tryAcquire("0091234561", 1_000)).toBe(true);
    expect(tracker.isCoolingDown("0091234561", 1_500)).toBe(true);

    // T=1500ms & T=3999ms (< 3000ms): NISN yang sama diabaikan
    expect(tracker.tryAcquire("0091234561", 1_500)).toBe(false);
    expect(tracker.tryAcquire("0091234561", 3_999)).toBe(false);

    // T=1500ms: Siswa berbeda Bima (0091234562) tetap langsung diproses
    expect(tracker.tryAcquire("0091234562", 1_500)).toBe(true);

    // T=4000ms (>= 3000ms sejak 1000ms): Aisyah dapat dipindai kembali
    expect(tracker.isCoolingDown("0091234561", 4_000)).toBe(false);
    expect(tracker.tryAcquire("0091234561", 4_000)).toBe(true);

    // Bila jaringan putus pada T=4200ms, release membuka kunci sebelum 3 detik berakhir
    tracker.release("0091234561");
    expect(tracker.isCoolingDown("0091234561", 4_250)).toBe(false);
    expect(tracker.tryAcquire("0091234561", 4_250)).toBe(true);
  });

  it("memetakan nada Web Audio berbeda untuk Hadir, Terlambat, dan Ditolak/Sudah tercatat", () => {
    expect(resolveScanTone({ outcome: "recorded", status: "present" })).toBe("present");
    expect(resolveScanTone({ outcome: "recorded", status: "late" })).toBe("late");
    expect(resolveScanTone({ outcome: "already_recorded", status: "present" })).toBe("rejected");
    expect(resolveScanTone({ outcome: "already_recorded", status: "late" })).toBe("rejected");
    expect(resolveScanTone({})).toBe("rejected");
  });

  it("mengklasifikasikan galat izin, perangkat kamera, dan konteks tidak aman secara terpisah", () => {
    expect(inspectCameraEnvironment({ isSecureContext: false, hasGetUserMedia: true })?.code).toBe(
      "INSECURE_CONTEXT",
    );
    expect(inspectCameraEnvironment({ isSecureContext: true, hasGetUserMedia: false })?.code).toBe(
      "UNSUPPORTED_MEDIA",
    );
    expect(inspectCameraEnvironment({ isSecureContext: true, hasGetUserMedia: true })).toBeNull();

    expect(classifyCameraError({ name: "NotAllowedError" }).code).toBe("PERMISSION_DENIED");
    expect(classifyCameraError({ name: "NotFoundError" }).code).toBe("DEVICE_NOT_FOUND");
    expect(classifyCameraError({ name: "NotReadableError" }).code).toBe("DEVICE_IN_USE");
  });
});
