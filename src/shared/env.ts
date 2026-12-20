import { z } from "zod";

const nonEmptyTrimmed = z.string().trim().min(1);

export const FirebaseServiceAccountSchema = z.object({
  type: z.literal("service_account").optional(),
  project_id: nonEmptyTrimmed,
  private_key_id: z.string().optional(),
  private_key: nonEmptyTrimmed.refine(
    (value) => value.includes("BEGIN PRIVATE KEY") || value.includes("BEGIN RSA PRIVATE KEY"),
    "private_key harus dalam format PEM yang valid.",
  ),
  client_email: z.email(),
  token_uri: z.url().optional(),
});

export type FirebaseServiceAccount = z.infer<typeof FirebaseServiceAccountSchema>;

export const ClientEnvSchema = z.object({
  VITE_FIREBASE_API_KEY: nonEmptyTrimmed.optional(),
  VITE_FIREBASE_AUTH_DOMAIN: nonEmptyTrimmed.optional(),
  VITE_FIREBASE_PROJECT_ID: nonEmptyTrimmed.optional(),
  VITE_FIREBASE_APP_ID: nonEmptyTrimmed.optional(),
});

export type ClientEnv = z.infer<typeof ClientEnvSchema>;

export function parseFirebaseServiceAccount(rawJson: string | undefined): {
  valid: boolean;
  data?: FirebaseServiceAccount;
  error?: string;
} {
  if (!rawJson?.trim()) {
    return { valid: false, error: "FIREBASE_SERVICE_ACCOUNT_JSON belum diisi." };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawJson);
  } catch {
    return { valid: false, error: "FIREBASE_SERVICE_ACCOUNT_JSON bukan JSON yang valid." };
  }

  const result = FirebaseServiceAccountSchema.safeParse(parsedJson);
  if (!result.success) {
    return {
      valid: false,
      error: "Struktur FIREBASE_SERVICE_ACCOUNT_JSON tidak lengkap.",
    };
  }

  return { valid: true, data: result.data };
}

export function isClientGoogleAuthReady(env: ClientEnv): boolean {
  return Boolean(
    env.VITE_FIREBASE_API_KEY &&
      env.VITE_FIREBASE_AUTH_DOMAIN &&
      env.VITE_FIREBASE_PROJECT_ID &&
      env.VITE_FIREBASE_APP_ID,
  );
}
