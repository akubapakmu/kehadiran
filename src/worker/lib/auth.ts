import { createMiddleware } from "hono/factory";
import type { StaffRole } from "../../shared/domain.ts";
import type { StaffProfile } from "../../shared/schemas.ts";
import { inspectWorkerEnv, isFirestoreBackendReady, type WorkerEnvInput } from "./env.ts";
import { createFirestoreClient, type FirestoreClient } from "./firestore.ts";
import {
  CSRF_HEADER_NAME,
  clearAuthCookies,
  constantTimeEqual,
  getSessionCookie,
  verifySameOriginRequest,
  verifySessionToken,
} from "./session.ts";

export interface StoredStaffDoc {
  uid: string;
  name: string;
  username: string;
  allowedGoogleEmail: string | null;
  hasPassword: boolean;
  roles: StaffRole[];
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StoredClassAssignmentDoc {
  id: string;
  staffUid: string;
  classId: string;
  className: string;
  academicYear: string;
  startDate: string;
  endDate: string | null;
  active: boolean;
}

export interface WorkerVariables {
  authStaff: StaffProfile;
  csrfToken: string;
}

export interface WorkerAppEnv {
  Bindings: WorkerEnvInput;
  Variables: WorkerVariables;
}

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function createWorkerFirestore(env: WorkerEnvInput): FirestoreClient | null {
  const resolved = inspectWorkerEnv(env);
  if (!isFirestoreBackendReady(resolved) || !resolved.firebaseProjectId) {
    return null;
  }

  return createFirestoreClient({
    projectId: resolved.firebaseProjectId,
    serviceAccount: resolved.firebaseServiceAccount,
    emulatorHost: resolved.firestoreEmulatorHost,
  });
}

export function toStaffProfile(
  doc: StoredStaffDoc,
  homeroomClassName: string | null = null,
): StaffProfile {
  return {
    uid: doc.uid,
    name: doc.name,
    username: doc.username,
    allowedGoogleEmail: doc.allowedGoogleEmail ?? null,
    hasPassword: Boolean(doc.hasPassword),
    roles: doc.roles,
    active: Boolean(doc.active),
    homeroomClassName,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export const requireAuth = createMiddleware<WorkerAppEnv>(async (context, next) => {
  const resolved = inspectWorkerEnv(context.env);
  if (!resolved.sessionSecret) {
    return context.json(
      { message: "Konfigurasi keamanan sesi server belum siap (SESSION_SECRET)." },
      503,
    );
  }

  const sessionToken = getSessionCookie(context);
  if (!sessionToken) {
    return context.json({ message: "Sesi masuk tidak ditemukan atau telah berakhir." }, 401);
  }

  const session = await verifySessionToken(resolved.sessionSecret, sessionToken);
  if (!session) {
    clearAuthCookies(context);
    return context.json({ message: "Sesi masuk tidak valid atau telah kedaluwarsa." }, 401);
  }

  if (MUTATING_METHODS.has(context.req.method.toUpperCase())) {
    if (!verifySameOriginRequest(context)) {
      return context.json(
        { message: "Permintaan ditolak karena berasal dari origin yang berbeda." },
        403,
      );
    }

    const csrfHeader = context.req.header(CSRF_HEADER_NAME) ?? "";
    if (!csrfHeader || !constantTimeEqual(csrfHeader, session.csrf)) {
      return context.json(
        { message: "Permintaan ditolak karena token keamanan (CSRF) tidak valid." },
        403,
      );
    }
  }

  const firestore = createWorkerFirestore(context.env);
  if (!firestore) {
    return context.json({ message: "Koneksi database Firestore belum terkonfigurasi." }, 503);
  }

  const staffSnap = await firestore.getDocument<StoredStaffDoc>(`staff/${session.uid}`);
  if (!staffSnap.exists || !staffSnap.data?.active) {
    clearAuthCookies(context);
    return context.json({ message: "Akun staf tidak aktif atau akses telah dicabut." }, 403);
  }

  context.set("authStaff", toStaffProfile(staffSnap.data));
  context.set("csrfToken", session.csrf);
  await next();
});

export function requireRole(...allowedRoles: StaffRole[]) {
  return createMiddleware<WorkerAppEnv>(async (context, next) => {
    const authStaff = context.get("authStaff");
    const permitted = authStaff.roles.some((role) => allowedRoles.includes(role));
    if (!permitted) {
      return context.json({ message: "Anda tidak memiliki izin untuk mengakses fitur ini." }, 403);
    }
    await next();
  });
}
