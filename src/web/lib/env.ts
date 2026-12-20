import { type ClientEnv, ClientEnvSchema, isClientGoogleAuthReady } from "@shared/env";

const parsedClientEnv = ClientEnvSchema.safeParse({
  VITE_FIREBASE_API_KEY: import.meta.env.VITE_FIREBASE_API_KEY,
  VITE_FIREBASE_AUTH_DOMAIN: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  VITE_FIREBASE_PROJECT_ID: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  VITE_FIREBASE_APP_ID: import.meta.env.VITE_FIREBASE_APP_ID,
});

export const clientEnv: ClientEnv = parsedClientEnv.success ? parsedClientEnv.data : {};

export const isGoogleAuthConfigured = isClientGoogleAuthReady(clientEnv);
