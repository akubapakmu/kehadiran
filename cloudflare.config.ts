import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/worker/index.ts" with { type: "cf-worker" };

const r2BucketName = process.env.R2_BUCKET_NAME?.trim() || "spensada-kehadiran-local";

export default defineConfig(() => ({
  worker: {
    name: "spensada-kehadiran",
    compatibilityDate: "2026-12-20",
    entrypoint,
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
    },
  },
}));
