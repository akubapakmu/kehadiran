import { z } from "zod";
import {
  type FirebaseServiceAccount,
  parseFirebaseServiceAccount,
  sanitizeEnvString,
} from "../../shared/env.ts";

const WorkerSecretEnvSchema = z.object({
  FIREBASE_SERVICE_ACCOUNT_JSON: z.string().optional(),
  FIREBASE_PROJECT_ID: z.preprocess((value) => sanitizeEnvString(value), z.string().optional()),
  FIREBASE_WEB_API_KEY: z.preprocess((value) => sanitizeEnvString(value), z.string().optional()),
  SESSION_SECRET: z.string().trim().optional(),
  FIRESTORE_EMULATOR_HOST: z.string().trim().optional(),
  FIREBASE_AUTH_EMULATOR_HOST: z.string().trim().optional(),
});

export interface WorkerRuntimeChecks {
  firebaseServiceAccountValid: boolean;
  firebaseProjectConfigured: boolean;
  firebaseWebAuthConfigured: boolean;
  sessionSecretConfigured: boolean;
  r2Bound: boolean;
}

export interface ResolvedWorkerEnv {
  checks: WorkerRuntimeChecks;
  firebaseProjectId?: string;
  firebaseProjectMismatch: boolean;
  firebaseServiceAccount?: FirebaseServiceAccount;
  firebaseWebApiKey?: string;
  sessionSecret?: string;
  firestoreEmulatorHost?: string;
  firebaseAuthEmulatorHost?: string;
}

export type WorkerEnvInput = Partial<Cloudflare.Env> & {
  STORAGE?: R2Bucket;
  FIRESTORE_EMULATOR_HOST?: string;
  FIREBASE_AUTH_EMULATOR_HOST?: string;
};

/**
 * Memvalidasi secret dan binding Cloudflare Worker tanpa pernah mengekspos nilai rahasia.
 */
export function inspectWorkerEnv(env: WorkerEnvInput): ResolvedWorkerEnv {
  const parsed = WorkerSecretEnvSchema.parse({
    FIREBASE_SERVICE_ACCOUNT_JSON: env.FIREBASE_SERVICE_ACCOUNT_JSON,
    FIREBASE_PROJECT_ID: env.FIREBASE_PROJECT_ID,
    FIREBASE_WEB_API_KEY: env.FIREBASE_WEB_API_KEY,
    SESSION_SECRET: env.SESSION_SECRET,
    FIRESTORE_EMULATOR_HOST: env.FIRESTORE_EMULATOR_HOST,
    FIREBASE_AUTH_EMULATOR_HOST: env.FIREBASE_AUTH_EMULATOR_HOST,
  });

  const serviceAccountResult = parseFirebaseServiceAccount(parsed.FIREBASE_SERVICE_ACCOUNT_JSON);
  const firebaseProjectId =
    serviceAccountResult.data?.project_id || parsed.FIREBASE_PROJECT_ID || undefined;
  const firebaseProjectMismatch = Boolean(
    parsed.FIREBASE_PROJECT_ID &&
      serviceAccountResult.data?.project_id &&
      parsed.FIREBASE_PROJECT_ID !== serviceAccountResult.data.project_id,
  );
  const sessionSecret =
    parsed.SESSION_SECRET && parsed.SESSION_SECRET.length >= 32 ? parsed.SESSION_SECRET : undefined;

  return {
    firebaseProjectId,
    firebaseProjectMismatch,
    firebaseServiceAccount: serviceAccountResult.data,
    firebaseWebApiKey: parsed.FIREBASE_WEB_API_KEY || undefined,
    sessionSecret,
    firestoreEmulatorHost: parsed.FIRESTORE_EMULATOR_HOST || undefined,
    firebaseAuthEmulatorHost: parsed.FIREBASE_AUTH_EMULATOR_HOST || undefined,
    checks: {
      firebaseServiceAccountValid: serviceAccountResult.valid,
      firebaseProjectConfigured: Boolean(firebaseProjectId),
      firebaseWebAuthConfigured: Boolean(parsed.FIREBASE_WEB_API_KEY),
      sessionSecretConfigured: Boolean(sessionSecret),
      r2Bound: Boolean(env.STORAGE),
    },
  };
}

export function isFirestoreBackendReady(resolved: ResolvedWorkerEnv): boolean {
  return Boolean(
    resolved.firebaseProjectId &&
      (resolved.firebaseServiceAccount || resolved.firestoreEmulatorHost),
  );
}

export function isPasswordAuthBackendReady(resolved: ResolvedWorkerEnv): boolean {
  return Boolean(resolved.firebaseWebApiKey || resolved.firebaseAuthEmulatorHost);
}
