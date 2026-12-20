import { describe, expect, it } from "vitest";
import { NisnSchema, R2_PREFIXES } from "../domain.ts";
import { isClientGoogleAuthReady, parseFirebaseServiceAccount } from "../env.ts";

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

describe("parseFirebaseServiceAccount", () => {
  it("menerima JSON service account yang lengkap", () => {
    const raw = JSON.stringify({
      type: "service_account",
      project_id: "prima-dev-example",
      client_email: "worker@prima-dev-example.iam.gserviceaccount.com",
      private_key: "-----BEGIN PRIVATE KEY-----\nexample\n-----END PRIVATE KEY-----\n",
    });

    const result = parseFirebaseServiceAccount(raw);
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
