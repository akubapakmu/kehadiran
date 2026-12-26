import { bindings, defineConfig, triggers } from "cf/config";
import * as entrypoint from "./src/worker/index.ts" with { type: "cf-worker" };

const r2BucketName = process.env.R2_BUCKET_NAME?.trim() || "spensada-kehadiran-local";

export default defineConfig(() => ({
  worker: {
    name: "spensada-kehadiran",
    compatibilityDate: "2026-12-20",
    entrypoint,
    triggers: [triggers.scheduled({ schedule: "0 15 28-31 * *" })],
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api", "/api/*"],
    },
    observability: {
      enabled: true,
      traces: { enabled: true },
    },
    env: {
      STORAGE: bindings.r2({ name: r2BucketName }),
      FIREBASE_SERVICE_ACCOUNT_JSON: bindings.secret(),
      FIREBASE_PROJECT_ID: bindings.secret(),
      FIREBASE_WEB_API_KEY: bindings.secret(),
      SESSION_SECRET: bindings.secret(),
      ...(process.env.FIRESTORE_EMULATOR_HOST
        ? { FIRESTORE_EMULATOR_HOST: bindings.text(process.env.FIRESTORE_EMULATOR_HOST) }
        : {}),
      ...(process.env.FIREBASE_AUTH_EMULATOR_HOST
        ? { FIREBASE_AUTH_EMULATOR_HOST: bindings.text(process.env.FIREBASE_AUTH_EMULATOR_HOST) }
        : {}),
    },
  },
}));
