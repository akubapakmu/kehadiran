import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { AttendanceReportQuerySchema, REPORTS_ACCESS_ROLES } from "../../shared/reports.ts";
import { buildAttendanceReport } from "../lib/attendance-report.ts";
import { createWorkerFirestore, requireAuth, type WorkerAppEnv } from "../lib/auth.ts";
import { formatValidationMessage } from "../lib/student-store.ts";

const requireReportsAccess = createMiddleware<WorkerAppEnv>(async (context, next) => {
  const authStaff = context.get("authStaff");
  const permitted = authStaff.roles.some((role) =>
    (REPORTS_ACCESS_ROLES as readonly string[]).includes(role),
  );
  if (!permitted) {
    return context.json(
      { message: "Anda tidak memiliki izin untuk membuka rekap kehadiran." },
      403,
    );
  }
  await next();
});

export const reportsRoutes = new Hono<WorkerAppEnv>()
  .use("*", requireAuth, requireReportsAccess)
  .get(
    "/attendance",
    zValidator("query", AttendanceReportQuerySchema, (result, context) => {
      if (!result.success) {
        return context.json({ message: formatValidationMessage(result.error.issues) }, 400);
      }
    }),
    async (context) => {
      const firestore = createWorkerFirestore(context.env);
      if (!firestore) {
        return context.json({ message: "Koneksi database belum terkonfigurasi." }, 503);
      }

      const outcome = await buildAttendanceReport({
        firestore,
        staff: context.get("authStaff"),
        query: context.req.valid("query"),
        now: new Date(),
      });

      if (!outcome.ok) {
        return context.json({ message: outcome.message }, outcome.status);
      }

      return context.json(outcome.response, 200);
    },
  );
