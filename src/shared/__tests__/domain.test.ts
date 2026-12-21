import { describe, expect, it } from "vitest";
import {
  evaluateArrivalStatus,
  isEffectiveSchoolDay,
  NisnSchema,
  R2_PREFIXES,
  STAFF_ROLE_LABELS,
} from "../domain.ts";
import {
  ClientEnvSchema,
  isClientGoogleAuthReady,
  parseFirebaseServiceAccount,
  sanitizeEnvString,
  sanitizeFirebaseAuthDomain,
} from "../env.ts";
import {
  AcademicYearSchema,
  CreateStaffInputSchema,
  DateKeySchema,
  IanaTimezoneSchema,
  UsernameSchema,
} from "../schemas.ts";

describe("NisnSchema", () => {
  it("mempertahankan nol di depan untuk NISN 10 digit", () => {
    const parsed = NisnSchema.parse(" 0012345678 ");
    expect(parsed).toBe("0012345678");
  });

  it("menolak NISN yang bukan 10 digit angka", () => {
    expect(NisnSchema.safeParse("123456789").success).toBe(false);
    expect(NisnSchema.safeParse("001234567A").success).toBe(false);
  });
});

describe("Aturan operasional D-23", () => {
  it("menetapkan tepat jam batas sebagai Hadir dan melewati jam batas sebagai Terlambat", () => {
    expect(evaluateArrivalStatus("06:59", "07:00")).toBe("present");
    expect(evaluateArrivalStatus("07:00", "07:00")).toBe("present");
    expect(evaluateArrivalStatus("07:01", "07:00")).toBe("late");
  });

  it("menolak hari libur dan hari di luar jadwal efektif mingguan", () => {
    const effective = ["mon", "tue", "wed", "thu", "fri", "sat"] as const;
    expect(isEffectiveSchoolDay("mon", effective, false)).toBe(true);
    expect(isEffectiveSchoolDay("mon", effective, true)).toBe(false);
    expect(isEffectiveSchoolDay("sun", effective, false)).toBe(false);
  });
});

describe("Skema bersama auth & administrasi", () => {
  it("menormalisasi username dan menolak karakter tidak aman", () => {
    expect(UsernameSchema.parse("  Admin.Spensada  ")).toBe("admin.spensada");
    expect(UsernameSchema.safeParse("ab").success).toBe(false);
    expect(UsernameSchema.safeParse("user/evil").success).toBe(false);
  });

  it("memvalidasi tanggal kalender, tahun ajaran, dan zona waktu IANA", () => {
    expect(DateKeySchema.safeParse("2026-12-20").success).toBe(true);
    expect(DateKeySchema.safeParse("2026-02-31").success).toBe(false);
    expect(AcademicYearSchema.safeParse("2026/2027").success).toBe(true);
    expect(AcademicYearSchema.safeParse("2026/2028").success).toBe(false);
    expect(IanaTimezoneSchema.safeParse("Asia/Jakarta").success).toBe(true);
    expect(IanaTimezoneSchema.safeParse("Mars/Olympus").success).toBe(false);
  });

  it("mewajibkan kata sandi atau email Google saat membuat staf baru", () => {
    expect(
      CreateStaffInputSchema.safeParse({
        name: "Budi Contoh",
        username: "budi.contoh",
        password: "",
        allowedGoogleEmail: "",
        roles: ["duty_teacher"],
        active: true,
        homeroomClassName: "",
      }).success,
    ).toBe(false);

    expect(
      CreateStaffInputSchema.safeParse({
        name: "Budi Contoh",
        username: "budi.contoh",
        password: "",
        allowedGoogleEmail: "budi@contoh.sch.id",
        roles: ["duty_teacher", "homeroom_teacher"],
        active: true,
        homeroomClassName: "7A",
      }).success,
    ).toBe(true);
  });

  it("menyediakan label Bahasa Indonesia untuk seluruh peran staf", () => {
    expect(STAFF_ROLE_LABELS.duty_teacher).toBe("Guru Piket");
    expect(STAFF_ROLE_LABELS.homeroom_teacher).toBe("Wali Kelas");
  });
});

describe("parseFirebaseServiceAccount & sanitasi env", () => {
  it("membersihkan tanda kutip, koma, dan skema URL liar dari nilai env Firebase", () => {
    expect(sanitizeEnvString(' "AIzaContohKey", ')).toBe("AIzaContohKey");
    expect(sanitizeFirebaseAuthDomain('spensadaqr.firebaseapp.com"')).toBe(
      "spensadaqr.firebaseapp.com",
    );
    expect(sanitizeFirebaseAuthDomain("https://spensadaqr.firebaseapp.com/,")).toBe(
      "spensadaqr.firebaseapp.com",
    );

    const parsed = ClientEnvSchema.parse({
      VITE_FIREBASE_API_KEY: ' "AIzaContohKey",',
      VITE_FIREBASE_AUTH_DOMAIN: 'spensadaqr.firebaseapp.com"',
      VITE_FIREBASE_PROJECT_ID: "'spensadaqr'",
      VITE_FIREBASE_APP_ID: '"1:123:web:abc";',
    });

    expect(parsed).toEqual({
      VITE_FIREBASE_API_KEY: "AIzaContohKey",
      VITE_FIREBASE_AUTH_DOMAIN: "spensadaqr.firebaseapp.com",
      VITE_FIREBASE_PROJECT_ID: "spensadaqr",
      VITE_FIREBASE_APP_ID: "1:123:web:abc",
    });
  });

  it("menerima JSON service account yang lengkap termasuk yang terbungkus tanda kutip", () => {
    const raw = JSON.stringify({
      type: "service_account",
      project_id: 'prima-dev-example"',
      client_email: "worker@prima-dev-example.iam.gserviceaccount.com",
      private_key: "-----BEGIN PRIVATE KEY-----\nexample\n-----END PRIVATE KEY-----\n",
    });

    const result = parseFirebaseServiceAccount(`'${raw}'`);
    expect(result.valid).toBe(true);
    expect(result.data?.project_id).toBe("prima-dev-example");
  });

  it("menolak JSON rusak atau field penting yang hilang", () => {
    expect(parseFirebaseServiceAccount("bukan-json").valid).toBe(false);
    expect(parseFirebaseServiceAccount(JSON.stringify({ project_id: "hanya-id" })).valid).toBe(
      false,
    );
  });
});

describe("isClientGoogleAuthReady", () => {
  it("mengembalikan true hanya jika seluruh variabel publik Firebase lengkap", () => {
    expect(isClientGoogleAuthReady({ VITE_FIREBASE_API_KEY: "abc" })).toBe(false);
    expect(
      isClientGoogleAuthReady({
        VITE_FIREBASE_API_KEY: "abc",
        VITE_FIREBASE_AUTH_DOMAIN: "prima.firebaseapp.com",
        VITE_FIREBASE_PROJECT_ID: "prima-dev",
        VITE_FIREBASE_APP_ID: "1:123:web:abc",
      }),
    ).toBe(true);
  });
});

describe("R2_PREFIXES", () => {
  it("memiliki seluruh prefix penyimpanan yang disepakati", () => {
    expect(Object.values(R2_PREFIXES)).toEqual([
      "school-assets",
      "exports",
      "imports",
      "students",
      "backups",
    ]);
  });
});
