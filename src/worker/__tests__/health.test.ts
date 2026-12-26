import { describe, expect, it } from "vitest";
import { app } from "../index.ts";
import { buildR2Key, getCacheControlForPrefix } from "../lib/r2.ts";

describe("R2 helper", () => {
  it("menyusun key aman di bawah prefix yang diminta", () => {
    expect(buildR2Key("schoolAssets", "logo-prima.png")).toBe("school-assets/logo-prima.png");
    expect(buildR2Key("exports", "2026-12-20", "rekap-7a.jpg")).toBe(
      "exports/2026-12-20/rekap-7a.jpg",
    );
  });

  it("menolak segmen path traversal", () => {
    expect(() => buildR2Key("students", "../backups/dump.json")).toThrow();
    expect(() => buildR2Key("imports", "   ")).toThrow();
  });

  it("membedakan Cache-Control aset sekolah vs data privat", () => {
    expect(getCacheControlForPrefix("schoolAssets")).toContain("public");
    expect(getCacheControlForPrefix("students")).toBe("private, no-store");
    expect(getCacheControlForPrefix("backups")).toBe("private, no-store");
  });
});

describe("Worker API /api/health", () => {
  it("melaporkan kesiapan env dan R2 tanpa mengekspos nilai secret", async () => {
    const fakeServiceAccount = JSON.stringify({
      type: "service_account",
      project_id: "prima-test-project",
      client_email: "svc@prima-test-project.iam.gserviceaccount.com",
      private_key: "-----BEGIN PRIVATE KEY-----\nTEST\n-----END PRIVATE KEY-----\n",
    });

    const response = await app.request("/api/health", {}, {
      STORAGE: {} as R2Bucket,
      FIREBASE_SERVICE_ACCOUNT_JSON: fakeServiceAccount,
      FIREBASE_PROJECT_ID: "",
      FIREBASE_WEB_API_KEY: "web-api-key-example",
      SESSION_SECRET: "0123456789abcdef0123456789abcdef",
    } as Cloudflare.Env);

    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      status: string;
      checks: Record<string, boolean>;
    };
    const serialized = JSON.stringify(body);

    expect(body.status).toBe("ok");
    expect(body.checks).toEqual({
      firebaseServiceAccountValid: true,
      firebaseProjectConfigured: true,
      firebaseWebAuthConfigured: true,
      sessionSecretConfigured: true,
      r2Bound: true,
    });
    expect(serialized).not.toContain("prima-test-project");
    expect(serialized).not.toContain("web-api-key-example");
    expect(serialized).not.toContain("0123456789abcdef");
  });

  it("mengembalikan 404 JSON untuk rute API yang tidak dikenal", async () => {
    const response = await app.request("/api/tidak-ada");
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ message: "Rute API tidak tersedia." });
  });
});
