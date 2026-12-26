import { Hono } from "hono";
import { R2_PREFIXES } from "../shared/domain.ts";
import type { WorkerAppEnv } from "./lib/auth.ts";
import { inspectWorkerEnv } from "./lib/env.ts";
import { FirestoreConflictError, FirestoreError } from "./lib/firestore.ts";
import { adminRoutes } from "./routes/admin.ts";
import { assetsRoutes } from "./routes/assets.ts";
import { attendanceRoutes } from "./routes/attendance.ts";
import { authRoutes } from "./routes/auth.ts";
import { classesRoutes } from "./routes/classes.ts";
import { exportsRoutes } from "./routes/exports.ts";
import { meRoutes } from "./routes/me.ts";
import { reportsRoutes } from "./routes/reports.ts";
import { studentsRoutes } from "./routes/students.ts";

const app = new Hono<WorkerAppEnv>()
  .basePath("/api")
  .get("/health", (context) => {
    const { checks } = inspectWorkerEnv(context.env);

    return context.json({
      status: "ok" as const,
      runtime: "cloudflare-workers" as const,
      timestamp: new Date().toISOString(),
      storagePrefixes: Object.values(R2_PREFIXES),
      checks,
    });
  })
  .route("/auth", authRoutes)
  .route("/me", meRoutes)
  .route("/admin", adminRoutes)
  .route("/assets", assetsRoutes)
  .route("/classes", classesRoutes)
  .route("/students", studentsRoutes)
  .route("/attendance", attendanceRoutes)
  .route("/reports", reportsRoutes)
  .route("/exports", exportsRoutes)
  .notFound((context) => {
    return context.json({ message: "Rute API tidak tersedia." }, 404);
  })
  .onError((error, context) => {
    console.error("Unhandled API error:", error.message);
    if (error instanceof FirestoreConflictError) {
      return context.json({ message: error.message, code: error.code }, 409);
    }
    if (error instanceof FirestoreError) {
      return context.json({ message: error.message, code: error.code }, 502);
    }
    return context.json({ message: "Terjadi kesalahan internal pada server." }, 500);
  });

export type AppType = typeof app;
export default app;
