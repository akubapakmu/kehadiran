import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import {
  AttendanceCorrectionInputSchema,
  AttendanceListQuerySchema,
  ManualAttendanceInputSchema,
  ScanAttendanceInputSchema,
} from "../../shared/attendance.ts";
import { DateKeySchema } from "../../shared/schemas.ts";
import {
  canCorrectAttendanceRole,
  canListAttendance,
  canScanAttendance,
} from "../lib/attendance-access.ts";
import { listAttendanceForViewer } from "../lib/attendance-list.ts";
import {
  correctAttendanceEntry,
  getTodayAttendanceContext,
  recordDailyArrival,
  resolveSchoolClock,
} from "../lib/attendance-store.ts";
import { createWorkerFirestore, requireAuth, type WorkerAppEnv } from "../lib/auth.ts";
import { loadSchoolSettings, loadStaffHomeroomAssignments } from "../lib/school-data.ts";

function formatValidationMessage(issues: ReadonlyArray<{ message?: string }>): string {
  return issues[0]?.message || "Data kehadiran yang dikirim tidak valid.";
}

const requireAttendanceAccess = createMiddleware<WorkerAppEnv>(async (context, next) => {
  const authStaff = context.get("authStaff");
  if (!canScanAttendance(authStaff)) {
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

const requireAttendanceListAccess = createMiddleware<WorkerAppEnv>(async (context, next) => {
  const authStaff = context.get("authStaff");
  if (!canListAttendance(authStaff)) {
    return context.json(
      {
        code: "FORBIDDEN" as const,
        message: "Anda tidak memiliki izin untuk melihat daftar absensi.",
      },
      403,
    );
  }
  await next();
});

const requireAttendanceCorrectionAccess = createMiddleware<WorkerAppEnv>(async (context, next) => {
  const authStaff = context.get("authStaff");
  if (!canCorrectAttendanceRole(authStaff)) {
    return context.json(
      {
        code: "FORBIDDEN" as const,
        message: "Anda tidak memiliki izin untuk mengoreksi catatan absensi.",
      },
      403,
    );
  }
  await next();
});

export const attendanceRoutes = new Hono<WorkerAppEnv>()
  .use("*", requireAuth)
  .get("/today", requireAttendanceAccess, async (context) => {
    const firestore = createWorkerFirestore(context.env);
    if (!firestore) {
      return context.json({ message: "Koneksi database Firestore belum terkonfigurasi." }, 503);
    }

    const todayContext = await getTodayAttendanceContext(firestore, new Date());
    return context.json(todayContext, 200);
  })
  .post(
    "/scans",
    requireAttendanceAccess,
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
    requireAttendanceAccess,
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
  )
  .get(
    "/",
    requireAttendanceListAccess,
    zValidator("query", AttendanceListQuerySchema, (result, context) => {
      if (!result.success) {
        return context.json({ message: formatValidationMessage(result.error.issues) }, 400);
      }
    }),
    async (context) => {
      const firestore = createWorkerFirestore(context.env);
      if (!firestore) {
        return context.json({ message: "Koneksi data sekolah belum siap." }, 503);
      }

      const settings = await loadSchoolSettings(firestore);
      const clock = resolveSchoolClock(new Date(), settings.timezone);
      const query = context.req.valid("query");
      const dateKey = query.dateKey ?? clock.dateKey;
      const authStaff = context.get("authStaff");
      const assignments = authStaff.roles.includes("homeroom_teacher")
        ? await loadStaffHomeroomAssignments(firestore, settings.academicYear, authStaff.uid)
        : [];

      const outcome = await listAttendanceForViewer({
        firestore,
        staff: authStaff,
        assignments,
        academicYear: settings.academicYear,
        dateKey,
        query,
      });

      if (!outcome.ok) {
        if (outcome.status === 403) {
          return context.json(
            {
              code: "FORBIDDEN" as const,
              message: outcome.message,
            },
            403,
          );
        }
        return context.json({ message: outcome.message }, 400);
      }

      return context.json(outcome.response, 200);
    },
  )
  .patch(
    "/:date/:studentId",
    requireAttendanceCorrectionAccess,
    zValidator("json", AttendanceCorrectionInputSchema, (result, context) => {
      if (!result.success) {
        return context.json({ message: formatValidationMessage(result.error.issues) }, 400);
      }
    }),
    async (context) => {
      const firestore = createWorkerFirestore(context.env);
      if (!firestore) {
        return context.json({ message: "Koneksi data sekolah belum siap." }, 503);
      }

      const dateParam = context.req.param("date");
      const studentId = context.req.param("studentId")?.trim() ?? "";
      const parsedDate = DateKeySchema.safeParse(dateParam);
      if (!parsedDate.success) {
        return context.json(
          {
            code: "INVALID_DATE" as const,
            message: "Tanggal absensi tidak valid. Gunakan format YYYY-MM-DD.",
          },
          400,
        );
      }
      if (!studentId) {
        return context.json(
          {
            code: "NOT_FOUND" as const,
            message: "Catatan absensi siswa pada tanggal ini tidak ditemukan.",
          },
          404,
        );
      }

      const authStaff = context.get("authStaff");
      const input = context.req.valid("json");
      const outcome = await correctAttendanceEntry({
        firestore,
        actor: authStaff,
        dateKey: parsedDate.data,
        studentId,
        status: input.status,
        reason: input.reason,
        now: new Date(),
      });

      if (outcome.kind === "rejected") {
        return context.json(outcome.error, outcome.httpStatus);
      }

      return context.json(outcome.payload, outcome.httpStatus);
    },
  );
