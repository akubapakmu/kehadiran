import { z } from "zod";

const nonEmptyTrimmed = z.string().trim().min(1);

/**
 * Membersihkan tanda kutip, backtick, koma, atau titik koma liar di awal/akhir
 * nilai environment variable (mis. akibat kesalahan salin ke GitHub Secrets).
 */
export function sanitizeEnvString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  let cleaned = value.trim();
  while (cleaned.length > 0) {
    const next = cleaned.replace(/^["'`\s]+|["'`,;\s]+$/g, "");
    if (next === cleaned) {
      break;
    }
    cleaned = next;
  }

  return cleaned.length > 0 ? cleaned : undefined;
}

/**
 * Menormalkan domain auth Firebase (mis. `spensadaqr.firebaseapp.com"`)
 * menjadi hostname murni tanpa skema, path, maupun tanda kutip.
 */
export function sanitizeFirebaseAuthDomain(value: unknown): string | undefined {
  const cleaned = sanitizeEnvString(value);
  if (!cleaned) {
    return undefined;
  }

  const withoutScheme = cleaned.replace(/^https?:\/\//i, "");
  const hostOnly = withoutScheme.split("/")[0] ?? "";
  return sanitizeEnvString(hostOnly);
}

const sanitizedString = (value: unknown) => sanitizeEnvString(value);
const sanitizedAuthDomain = (value: unknown) => sanitizeFirebaseAuthDomain(value);

export const FirebaseServiceAccountSchema = z.object({
  type: z.literal("service_account").optional(),
  project_id: z.preprocess(sanitizedString, nonEmptyTrimmed),
  private_key_id: z.string().optional(),
  private_key: nonEmptyTrimmed.refine(
    (value) => value.includes("BEGIN PRIVATE KEY") || value.includes("BEGIN RSA PRIVATE KEY"),
    "private_key harus dalam format PEM yang valid.",
  ),
  client_email: z.preprocess(sanitizedString, z.email()),
  token_uri: z.preprocess(sanitizedString, z.url().optional()),
});

export type FirebaseServiceAccount = z.infer<typeof FirebaseServiceAccountSchema>;

export const ClientEnvSchema = z.object({
  VITE_FIREBASE_API_KEY: z.preprocess(sanitizedString, nonEmptyTrimmed.optional()),
  VITE_FIREBASE_AUTH_DOMAIN: z.preprocess(sanitizedAuthDomain, nonEmptyTrimmed.optional()),
  VITE_FIREBASE_PROJECT_ID: z.preprocess(sanitizedString, nonEmptyTrimmed.optional()),
  VITE_FIREBASE_APP_ID: z.preprocess(sanitizedString, nonEmptyTrimmed.optional()),
});

export type ClientEnv = z.infer<typeof ClientEnvSchema>;

export function parseFirebaseServiceAccount(rawJson: string | undefined): {
  valid: boolean;
  data?: FirebaseServiceAccount;
  error?: string;
} {
  let trimmed = rawJson?.trim();
  if (!trimmed) {
    return { valid: false, error: "FIREBASE_SERVICE_ACCOUNT_JSON belum diisi." };
  }

  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    const unwrapped = trimmed.slice(1, -1).trim();
    if (unwrapped.startsWith("{")) {
      trimmed = unwrapped;
    }
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(trimmed);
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
