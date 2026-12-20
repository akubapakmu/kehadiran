import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/worker/index.ts" with { type: "cf-worker" };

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
      FIREBASE_PROJECT_ID: bindings.secret(),
      FIREBASE_SERVICE_ACCOUNT_JSON: bindings.secret(),
    },
  },
}));
