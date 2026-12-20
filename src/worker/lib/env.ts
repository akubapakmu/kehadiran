import { z } from "zod";
import { type FirebaseServiceAccount, parseFirebaseServiceAccount } from "../../shared/env.ts";

const WorkerSecretEnvSchema = z.object({
  FIREBASE_SERVICE_ACCOUNT_JSON: z.string().optional(),
  FIREBASE_PROJECT_ID: z.string().trim().optional(),
  FIREBASE_WEB_API_KEY: z.string().trim().optional(),
  SESSION_SECRET: z.string().trim().optional(),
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
  firebaseServiceAccount?: FirebaseServiceAccount;
}

/**
 * Memvalidasi secret dan binding Cloudflare Worker tanpa pernah mengekspos nilai rahasia.
 */
export function inspectWorkerEnv(
  env: Partial<Cloudflare.Env> & { STORAGE?: R2Bucket },
): ResolvedWorkerEnv {
  const parsed = WorkerSecretEnvSchema.parse({
    FIREBASE_SERVICE_ACCOUNT_JSON: env.FIREBASE_SERVICE_ACCOUNT_JSON,
    FIREBASE_PROJECT_ID: env.FIREBASE_PROJECT_ID,
    FIREBASE_WEB_API_KEY: env.FIREBASE_WEB_API_KEY,
    SESSION_SECRET: env.SESSION_SECRET,
  });

  const serviceAccountResult = parseFirebaseServiceAccount(parsed.FIREBASE_SERVICE_ACCOUNT_JSON);
  const firebaseProjectId =
    serviceAccountResult.data?.project_id || parsed.FIREBASE_PROJECT_ID || undefined;

  return {
    firebaseProjectId,
    firebaseServiceAccount: serviceAccountResult.data,
    checks: {
      firebaseServiceAccountValid: serviceAccountResult.valid,
      firebaseProjectConfigured: Boolean(firebaseProjectId),
      firebaseWebAuthConfigured: Boolean(parsed.FIREBASE_WEB_API_KEY),
      sessionSecretConfigured: Boolean(parsed.SESSION_SECRET && parsed.SESSION_SECRET.length >= 32),
      r2Bound: Boolean(env.STORAGE),
    },
  };
}
