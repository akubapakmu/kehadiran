import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { ManualAttendanceInputSchema, ScanAttendanceInputSchema } from "../../shared/attendance.ts";
import { getTodayAttendanceContext, recordDailyArrival } from "../lib/attendance-store.ts";
import { createWorkerFirestore, requireAuth, type WorkerAppEnv } from "../lib/auth.ts";

function formatValidationMessage(issues: ReadonlyArray<{ message?: string }>): string {
  return issues[0]?.message || "Data kehadiran yang dikirim tidak valid.";
}

const requireAttendanceAccess = createMiddleware<WorkerAppEnv>(async (context, next) => {
  const authStaff = context.get("authStaff");
  const permitted = authStaff.roles.some((role) => role === "duty_teacher" || role === "admin");
  if (!permitted) {
    return context.json(
      {
        code: "FORBIDDEN" as const,
        message: "Anda tidak memiliki izin untuk mencatat atau membuka pemindai kehadiran.",
      },
      403,
    );
  }
  await next();
});

export const attendanceRoutes = new Hono<WorkerAppEnv>()
  .use("*", requireAuth, requireAttendanceAccess)
  .get("/today", async (context) => {
    const firestore = createWorkerFirestore(context.env);
    if (!firestore) {
      return context.json({ message: "Koneksi database Firestore belum terkonfigurasi." }, 503);
    }

    const todayContext = await getTodayAttendanceContext(firestore, new Date());
    return context.json(todayContext, 200);
  })
  .post(
    "/scans",
    zValidator("json", ScanAttendanceInputSchema, (result, context) => {
      if (!result.success) {
        return context.json(
          {
            code: "INVALID_NISN" as const,
            message: formatValidationMessage(result.error.issues),
          },
          400,
        );
      }
    }),
    async (context) => {
      const firestore = createWorkerFirestore(context.env);
      if (!firestore) {
        return context.json({ message: "Koneksi database Firestore belum terkonfigurasi." }, 503);
      }

      const authStaff = context.get("authStaff");
      const input = context.req.valid("json");
      const outcome = await recordDailyArrival({
        firestore,
        actor: authStaff,
        nisn: input.nisn,
        source: "qr_scan",
        reason: null,
        now: new Date(),
      });

      if (outcome.kind === "rejected") {
        return context.json(outcome.error, outcome.httpStatus);
      }

      return context.json(outcome.payload, outcome.httpStatus);
    },
  )
  .post(
    "/manual",
    zValidator("json", ManualAttendanceInputSchema, (result, context) => {
      if (!result.success) {
        const firstIssue = result.error.issues[0];
        const message = formatValidationMessage(result.error.issues);
        if (firstIssue?.path[0] === "nisn") {
          return context.json(
            {
              code: "INVALID_NISN" as const,
              message,
            },
            400,
          );
        }
        return context.json({ message }, 400);
      }
    }),
    async (context) => {
      const firestore = createWorkerFirestore(context.env);
      if (!firestore) {
        return context.json({ message: "Koneksi database Firestore belum terkonfigurasi." }, 503);
      }

      const authStaff = context.get("authStaff");
      const input = context.req.valid("json");
      const outcome = await recordDailyArrival({
        firestore,
        actor: authStaff,
        nisn: input.nisn,
        source: "manual",
        reason: input.reason,
        now: new Date(),
      });

      if (outcome.kind === "rejected") {
        return context.json(outcome.error, outcome.httpStatus);
      }

      return context.json(outcome.payload, outcome.httpStatus);
    },
  );
