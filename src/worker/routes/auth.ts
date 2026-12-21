import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { normalizeEmail, normalizeUsername } from "../../shared/domain.ts";
import {
  BootstrapAdminInputSchema,
  DEFAULT_SCHOOL_SETTINGS,
  GoogleLoginInputSchema,
  UsernameLoginInputSchema,
} from "../../shared/schemas.ts";
import {
  createWorkerFirestore,
  requireAuth,
  type StoredStaffDoc,
  toStaffProfile,
  type WorkerAppEnv,
} from "../lib/auth.ts";
import {
  inspectWorkerEnv,
  isFirestoreBackendReady,
  isPasswordAuthBackendReady,
} from "../lib/env.ts";
import {
  internalStaffAuthEmail,
  upsertIdentityToolkitUser,
  verifyFirebaseIdToken,
  verifyPasswordWithIdentityToolkit,
} from "../lib/firebase-auth.ts";
import { FirestoreConflictError, FirestoreError } from "../lib/firestore.ts";
import {
  buildLoginRateLimitKey,
  clearLoginFailures,
  isLoginRateLimited,
  recordLoginFailure,
} from "../lib/rate-limit.ts";
import { loadActiveHomeroomAssignments, loadSchoolSettings } from "../lib/school-data.ts";
import {
  clearAuthCookies,
  createSessionToken,
  setAuthCookies,
  verifySameOriginRequest,
} from "../lib/session.ts";

interface StaffUsernameIndexDoc {
  uid: string;
  authEmail: string;
  createdAt: string;
  updatedAt: string;
}

interface StaffGoogleIndexDoc {
  uid: string;
  email: string;
  updatedAt: string;
}

interface BootstrapLockDoc {
  completedAt: string;
  firstAdminUid: string;
}

function getClientIp(headerValue: string | undefined): string {
  return headerValue?.split(",")[0]?.trim() || "local";
}

function formatValidationMessage(issues: ReadonlyArray<{ message?: string }>): string {
  return issues[0]?.message || "Data yang dikirim tidak valid.";
}

const INVALID_CREDENTIALS_MESSAGE = "Username atau kata sandi tidak valid.";
const INACTIVE_STAFF_MESSAGE = "Akun staf sedang dinonaktifkan. Hubungi Admin sekolah.";

export const authRoutes = new Hono<WorkerAppEnv>()
  .get("/setup-status", async (context) => {
    const resolved = inspectWorkerEnv(context.env);
    const firestore = createWorkerFirestore(context.env);
    const passwordAuthReady = isPasswordAuthBackendReady(resolved);

    if (!firestore || !resolved.sessionSecret || !isFirestoreBackendReady(resolved)) {
      return context.json({
        configured: false,
        needsBootstrap: false,
        passwordAuthReady,
        backendError: null,
      });
    }

    try {
      const bootstrapSnap = await firestore.getDocument<BootstrapLockDoc>("settings/bootstrap");
      if (bootstrapSnap.exists) {
        return context.json({
          configured: true,
          needsBootstrap: false,
          passwordAuthReady,
          backendError: null,
        });
      }

      const existingStaff = await firestore.runQuery<StoredStaffDoc>({
        from: [{ collectionId: "staff" }],
        limit: 1,
      });

      return context.json({
        configured: true,
        needsBootstrap: existingStaff.length === 0,
        passwordAuthReady,
        backendError: null,
      });
    } catch (error) {
      const baseMessage =
        error instanceof FirestoreError
          ? error.message
          : "Gagal memeriksa status awal Firestore pada Worker.";
      const message = resolved.firebaseProjectMismatch
        ? `${baseMessage} Project ID pada FIREBASE_SERVICE_ACCOUNT_JSON berbeda dari VITE_FIREBASE_PROJECT_ID.`
        : baseMessage;
      console.error("Setup status check failed:", error instanceof Error ? error.message : error);
      return context.json({
        configured: true,
        needsBootstrap: false,
        passwordAuthReady,
        backendError: {
          code:
            error instanceof FirestoreError ? (error.code ?? "FIRESTORE_ERROR") : "INTERNAL_ERROR",
          status: error instanceof FirestoreError ? error.status : 500,
          message,
        },
      });
    }
  })
  .post(
    "/setup",
    zValidator("json", BootstrapAdminInputSchema, (result, context) => {
      if (!result.success) {
        return context.json({ message: formatValidationMessage(result.error.issues) }, 400);
      }
    }),
    async (context) => {
      if (!verifySameOriginRequest(context)) {
        return context.json(
          { message: "Permintaan ditolak karena berasal dari origin yang berbeda." },
          403,
        );
      }

      const resolved = inspectWorkerEnv(context.env);
      const firestore = createWorkerFirestore(context.env);
      if (
        !firestore ||
        !resolved.firebaseProjectId ||
        !resolved.sessionSecret ||
        !isPasswordAuthBackendReady(resolved)
      ) {
        return context.json(
          {
            message:
              "Konfigurasi Firebase atau SESSION_SECRET pada Worker belum lengkap untuk setup awal.",
          },
          503,
        );
      }

      const bootstrapSnap = await firestore.getDocument<BootstrapLockDoc>("settings/bootstrap");
      if (bootstrapSnap.exists) {
        return context.json(
          { message: "Setup awal sudah selesai. Silakan masuk melalui halaman login." },
          409,
        );
      }

      const existingStaff = await firestore.runQuery<StoredStaffDoc>({
        from: [{ collectionId: "staff" }],
        limit: 1,
      });
      if (existingStaff.length > 0) {
        return context.json(
          { message: "Akun staf sudah terdaftar. Setup awal terkunci otomatis." },
          409,
        );
      }

      const input = context.req.valid("json");
      const username = normalizeUsername(input.username);
      let allowedGoogleEmail: string | null = input.allowedGoogleEmail
        ? normalizeEmail(input.allowedGoogleEmail)
        : null;

      if (input.googleIdToken) {
        const verifiedGoogle = await verifyFirebaseIdToken({
          idToken: input.googleIdToken,
          projectId: resolved.firebaseProjectId,
          apiKey: resolved.firebaseWebApiKey,
          emulatorHost: resolved.firebaseAuthEmulatorHost,
        });
        if (!verifiedGoogle?.emailVerified) {
          return context.json(
            { message: "Token akun Google untuk verifikasi Admin pertama tidak valid." },
            400,
          );
        }
        allowedGoogleEmail = verifiedGoogle.email;
      }

      const uid = crypto.randomUUID();
      const authEmail = internalStaffAuthEmail(uid);
      const nowIso = new Date().toISOString();

      const accessToken = await firestore.getAccessToken();
      await upsertIdentityToolkitUser({
        projectId: resolved.firebaseProjectId,
        accessToken,
        uid,
        email: authEmail,
        password: input.password,
        disabled: false,
        emulatorHost: resolved.firebaseAuthEmulatorHost,
      });

      const staffDoc: StoredStaffDoc = {
        uid,
        name: input.adminName,
        username,
        allowedGoogleEmail,
        hasPassword: true,
        roles: ["admin"],
        active: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      try {
        await firestore.runTransaction(async (tx) => {
          const lockCheck = await tx.get<BootstrapLockDoc>("settings/bootstrap");
          if (lockCheck.exists) {
            throw new FirestoreConflictError("Setup awal sudah diselesaikan.");
          }

          const schoolCheck = await tx.get<Record<string, unknown>>("settings/school");
          tx.create("settings/bootstrap", {
            completedAt: nowIso,
            firstAdminUid: uid,
          });
          tx.create(`staffUsernames/${username}`, {
            uid,
            authEmail,
            createdAt: nowIso,
            updatedAt: nowIso,
          });
          if (allowedGoogleEmail) {
            tx.create(`staffGoogleEmails/${allowedGoogleEmail}`, {
              uid,
              email: allowedGoogleEmail,
              updatedAt: nowIso,
            });
          }
          tx.create(`staff/${uid}`, staffDoc as unknown as Record<string, unknown>);
          if (!schoolCheck.exists) {
            tx.set("settings/school", {
              ...DEFAULT_SCHOOL_SETTINGS,
              schoolName: input.schoolName,
            });
          }
        });
      } catch (error) {
        if (error instanceof FirestoreConflictError) {
          return context.json(
            { message: "Setup awal sudah diselesaikan. Silakan masuk melalui halaman login." },
            409,
          );
        }
        throw error;
      }

      const { token, csrfToken } = await createSessionToken(resolved.sessionSecret, uid);
      setAuthCookies(context, token, csrfToken);

      return context.json(
        {
          user: toStaffProfile(staffDoc, null),
          csrfToken,
        },
        201,
      );
    },
  )
  .post(
    "/username",
    zValidator("json", UsernameLoginInputSchema, (result, context) => {
      if (!result.success) {
        return context.json({ message: formatValidationMessage(result.error.issues) }, 400);
      }
    }),
    async (context) => {
      if (!verifySameOriginRequest(context)) {
        return context.json(
          { message: "Permintaan ditolak karena berasal dari origin yang berbeda." },
          403,
        );
      }

      const input = context.req.valid("json");
      const username = normalizeUsername(input.username);
      const clientIp = getClientIp(context.req.header("cf-connecting-ip"));
      const rateLimitKey = buildLoginRateLimitKey(clientIp, username);

      if (isLoginRateLimited(rateLimitKey)) {
        return context.json(
          { message: "Terlalu banyak percobaan masuk gagal. Coba lagi beberapa menit lagi." },
          429,
        );
      }

      const resolved = inspectWorkerEnv(context.env);
      const firestore = createWorkerFirestore(context.env);
      if (!firestore || !resolved.sessionSecret || !isPasswordAuthBackendReady(resolved)) {
        return context.json(
          { message: "Layanan login username belum terkonfigurasi lengkap pada server." },
          503,
        );
      }

      const usernameSnap = await firestore.getDocument<StaffUsernameIndexDoc>(
        `staffUsernames/${username}`,
      );
      if (!usernameSnap.exists || !usernameSnap.data?.uid || !usernameSnap.data.authEmail) {
        recordLoginFailure(rateLimitKey);
        return context.json({ message: INVALID_CREDENTIALS_MESSAGE }, 401);
      }

      const passwordResult = await verifyPasswordWithIdentityToolkit({
        apiKey: resolved.firebaseWebApiKey,
        email: usernameSnap.data.authEmail,
        password: input.password,
        emulatorHost: resolved.firebaseAuthEmulatorHost,
      });

      if (!passwordResult.ok) {
        if (passwordResult.reason === "rate_limited") {
          return context.json(
            { message: "Terlalu banyak percobaan masuk. Coba lagi beberapa menit lagi." },
            429,
          );
        }
        if (passwordResult.reason === "upstream_error") {
          return context.json(
            { message: "Layanan verifikasi sandi sedang tidak dapat dihubungi." },
            502,
          );
        }
        recordLoginFailure(rateLimitKey);
        return context.json({ message: INVALID_CREDENTIALS_MESSAGE }, 401);
      }

      const staffSnap = await firestore.getDocument<StoredStaffDoc>(
        `staff/${usernameSnap.data.uid}`,
      );
      if (!staffSnap.exists || !staffSnap.data) {
        recordLoginFailure(rateLimitKey);
        return context.json({ message: INVALID_CREDENTIALS_MESSAGE }, 401);
      }

      if (!staffSnap.data.active) {
        return context.json({ message: INACTIVE_STAFF_MESSAGE }, 403);
      }

      clearLoginFailures(rateLimitKey);

      const school = await loadSchoolSettings(firestore);
      const assignments = await loadActiveHomeroomAssignments(
        firestore,
        school.academicYear,
        staffSnap.data.uid,
      );
      const { token, csrfToken } = await createSessionToken(
        resolved.sessionSecret,
        staffSnap.data.uid,
      );
      setAuthCookies(context, token, csrfToken);

      return context.json({
        user: toStaffProfile(staffSnap.data, assignments[0]?.className ?? null),
        csrfToken,
      });
    },
  )
  .post(
    "/google",
    zValidator("json", GoogleLoginInputSchema, (result, context) => {
      if (!result.success) {
        return context.json({ message: formatValidationMessage(result.error.issues) }, 400);
      }
    }),
    async (context) => {
      if (!verifySameOriginRequest(context)) {
        return context.json(
          { message: "Permintaan ditolak karena berasal dari origin yang berbeda." },
          403,
        );
      }

      const resolved = inspectWorkerEnv(context.env);
      const firestore = createWorkerFirestore(context.env);
      if (!firestore || !resolved.firebaseProjectId || !resolved.sessionSecret) {
        return context.json(
          { message: "Layanan login Google belum terkonfigurasi lengkap pada server." },
          503,
        );
      }

      const input = context.req.valid("json");
      const verified = await verifyFirebaseIdToken({
        idToken: input.idToken,
        projectId: resolved.firebaseProjectId,
        apiKey: resolved.firebaseWebApiKey,
        emulatorHost: resolved.firebaseAuthEmulatorHost,
      });

      if (!verified) {
        return context.json(
          { message: "Token autentikasi Google tidak valid atau berakhir." },
          401,
        );
      }

      if (!verified.emailVerified) {
        return context.json({ message: "Alamat email Google Anda belum terverifikasi." }, 403);
      }

      const emailIndexSnap = await firestore.getDocument<StaffGoogleIndexDoc>(
        `staffGoogleEmails/${verified.email}`,
      );
      if (!emailIndexSnap.exists || !emailIndexSnap.data?.uid) {
        return context.json({ message: "Email Google belum diizinkan oleh Admin sekolah." }, 403);
      }

      const staffSnap = await firestore.getDocument<StoredStaffDoc>(
        `staff/${emailIndexSnap.data.uid}`,
      );
      if (!staffSnap.exists || !staffSnap.data) {
        return context.json({ message: "Email Google belum diizinkan oleh Admin sekolah." }, 403);
      }

      const allowedEmail = staffSnap.data.allowedGoogleEmail
        ? normalizeEmail(staffSnap.data.allowedGoogleEmail)
        : null;
      if (allowedEmail !== verified.email) {
        return context.json({ message: "Email Google belum diizinkan oleh Admin sekolah." }, 403);
      }

      if (!staffSnap.data.active) {
        return context.json({ message: INACTIVE_STAFF_MESSAGE }, 403);
      }

      const school = await loadSchoolSettings(firestore);
      const assignments = await loadActiveHomeroomAssignments(
        firestore,
        school.academicYear,
        staffSnap.data.uid,
      );
      const { token, csrfToken } = await createSessionToken(
        resolved.sessionSecret,
        staffSnap.data.uid,
      );
      setAuthCookies(context, token, csrfToken);

      return context.json({
        user: toStaffProfile(staffSnap.data, assignments[0]?.className ?? null),
        csrfToken,
      });
    },
  )
  .post("/logout", requireAuth, (context) => {
    clearAuthCookies(context);
    return context.json({ ok: true as const });
  });
