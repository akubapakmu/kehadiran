import { importPKCS8, SignJWT } from "jose";

type FirebaseBindings = {
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_SERVICE_ACCOUNT_JSON?: string;
};

type Database = {
  name: string;
  locationId?: string;
  databaseEdition?: string;
  type?: string;
};

type Document = {
  name: string;
  fields?: Record<string, unknown>;
};

const tokenUrl = "https://oauth2.googleapis.com/token";
const datastoreScope = "https://www.googleapis.com/auth/datastore";

function readCredentials(env: FirebaseBindings) {
  const projectId = env.FIREBASE_PROJECT_ID?.trim();
  if (!projectId || !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId)) {
    throw new Error("Isi FIREBASE_PROJECT_ID dengan ID proyek Firebase yang valid.");
  }
  if (!env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()) {
    throw new Error("Isi secret FIREBASE_SERVICE_ACCOUNT_JSON.");
  }

  let account: Record<string, unknown> | null;
  try {
    account = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON);
  } catch {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON harus berisi JSON akun layanan.");
  }
  if (
    !account ||
    typeof account !== "object" ||
    account.type !== "service_account" ||
    typeof account.client_email !== "string" ||
    !account.client_email ||
    typeof account.private_key_id !== "string" ||
    !account.private_key_id ||
    typeof account.private_key !== "string"
  ) {
    throw new Error("JSON akun layanan Firebase tidak lengkap.");
  }
  if (account.project_id !== projectId) {
    throw new Error("Akun layanan Firebase berasal dari proyek yang berbeda.");
  }

  return {
    projectId,
    email: account.client_email,
    keyId: account.private_key_id,
    privateKey: account.private_key,
  };
}

// Gunakan satu klien per permintaan Worker agar beberapa pembacaan memakai token yang sama.
export async function createFirestoreClient(env: FirebaseBindings) {
  const { projectId, email, keyId, privateKey } = readCredentials(env);
  const key = await importPKCS8(privateKey, "RS256").catch(() => {
    throw new Error("Kunci privat akun layanan Firebase tidak valid.");
  });
  const assertion = await new SignJWT({ scope: datastoreScope })
    .setProtectedHeader({ alg: "RS256", typ: "JWT", kid: keyId })
    .setIssuer(email)
    .setAudience(tokenUrl)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(key);
  const tokenResponse = await fetch(tokenUrl, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
    redirect: "manual",
    signal: AbortSignal.timeout(10_000),
  });
  if (!tokenResponse.ok) {
    throw new Error(`Google OAuth menolak pertukaran token (HTTP ${tokenResponse.status}).`);
  }
  const token = await tokenResponse.json<{ access_token?: unknown }>();
  if (typeof token.access_token !== "string" || !token.access_token) {
    throw new Error("Respons Google OAuth tidak memuat token akses.");
  }
  const accessToken = token.access_token;

  const databasesUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases`;
  function read(path = "") {
    return fetch(`${databasesUrl}${path}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    });
  }

  return {
    async listDatabases(): Promise<Database[]> {
      const response = await read();
      if (!response.ok) {
        throw new Error(`Firestore gagal mengembalikan daftar database (HTTP ${response.status}).`);
      }
      const { databases = [] } = await response.json<{ databases?: Database[] }>();
      return databases;
    },
    async readDocument(databaseId: string, collectionId: string, documentId: string) {
      const segments = [databaseId, collectionId, documentId];
      if (segments.some((value) => !value || value === "." || value === ".." || value.includes("/"))) {
        throw new Error("ID database, koleksi, dan dokumen Firestore harus berupa segmen tunggal.");
      }
      const [database, collection, document] = segments.map(encodeURIComponent);
      const response = await read(`/${database}/documents/${collection}/${document}`);
      if (response.status === 404) return null;
      if (!response.ok) {
        throw new Error(`Firestore gagal membaca dokumen (HTTP ${response.status}).`);
      }
      return response.json<Document>();
    },
  };
}
