import { Hono } from "hono";
import { createWorkerFirestore, requireAuth, type WorkerAppEnv } from "../lib/auth.ts";
import { loadActiveHomeroomAssignments, loadSchoolSettings } from "../lib/school-data.ts";
import { setCsrfCookie } from "../lib/session.ts";

export const meRoutes = new Hono<WorkerAppEnv>().get("/", requireAuth, async (context) => {
  const firestore = createWorkerFirestore(context.env);
  if (!firestore) {
    return context.json({ message: "Koneksi database Firestore belum terkonfigurasi." }, 503);
  }

  const authStaff = context.get("authStaff");
  const csrfToken = context.get("csrfToken");
  const school = await loadSchoolSettings(firestore);
  const homeroomAssignments = await loadActiveHomeroomAssignments(
    firestore,
    school.academicYear,
    authStaff.uid,
  );

  setCsrfCookie(context, csrfToken);

  return context.json({
    user: {
      ...authStaff,
      homeroomClassName: homeroomAssignments[0]?.className ?? null,
    },
    homeroomAssignments,
    school,
    csrfToken,
  });
});
