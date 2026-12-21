import { importPKCS8, SignJWT } from "jose";
import type { FirebaseServiceAccount } from "../../shared/env.ts";

const GOOGLE_TOKEN_URI_DEFAULT = "https://oauth2.googleapis.com/token";
const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/datastore",
  "https://www.googleapis.com/auth/identitytoolkit",
  "https://www.googleapis.com/auth/cloud-platform",
].join(" ");
const TOKEN_REFRESH_BUFFER_MS = 5 * 60_000;

interface CachedToken {
  accessToken: string;
  expiresAtMs: number;
}

const tokenCache = new Map<string, CachedToken>();
const discoveredDatabaseIds = new Map<string, string>();

export function clearGoogleTokenCache(): void {
  tokenCache.clear();
  discoveredDatabaseIds.clear();
}

export class FirestoreError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "FirestoreError";
    this.status = status;
    this.code = code;
  }
}

export class FirestoreConflictError extends FirestoreError {
  constructor(message = "Konflik transaksi atau dokumen sudah terdaftar.", code = "ABORTED") {
    super(message, 409, code);
    this.name = "FirestoreConflictError";
  }
}

type FirestorePrimitive =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { stringValue: string }
  | { timestampValue: string }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } };

export type FirestoreValue = FirestorePrimitive;

export interface FirestoreWrite {
  update?: {
    name: string;
    fields: Record<string, FirestoreValue>;
  };
  delete?: string;
  updateMask?: {
    fieldPaths: string[];
  };
  currentDocument?: {
    exists: boolean;
  };
}

export interface FirestoreDocumentResult<T> {
  exists: boolean;
  data: T | null;
  updateTime?: string;
}

export interface FirestoreQueryRow<T> {
  id: string;
  path: string;
  data: T;
}

export interface FirestoreFilter {
  fieldFilter?: {
    field: { fieldPath: string };
    op:
      | "EQUAL"
      | "NOT_EQUAL"
      | "LESS_THAN"
      | "LESS_THAN_OR_EQUAL"
      | "GREATER_THAN"
      | "GREATER_THAN_OR_EQUAL"
      | "ARRAY_CONTAINS"
      | "IN"
      | "ARRAY_CONTAINS_ANY";
    value: FirestoreValue;
  };
  compositeFilter?: {
    op: "AND" | "OR";
    filters: FirestoreFilter[];
  };
}

export interface StructuredQuery {
  from: Array<{ collectionId: string; allDescendants?: boolean }>;
  where?: FirestoreFilter;
  orderBy?: Array<{
    field: { fieldPath: string };
    direction?: "ASCENDING" | "DESCENDING";
  }>;
  limit?: number;
}

export function encodeFirestoreValue(value: unknown): FirestoreValue {
  if (value === null || value === undefined) {
    return { nullValue: null };
  }

  if (typeof value === "boolean") {
    return { booleanValue: value };
  }

  if (typeof value === "number") {
    if (Number.isInteger(value) && Number.isSafeInteger(value)) {
      return { integerValue: String(value) };
    }
    return { doubleValue: value };
  }

  if (typeof value === "string") {
    return { stringValue: value };
  }

  if (Array.isArray(value)) {
    if (value.length === 0) {
      return { arrayValue: {} };
    }
    return { arrayValue: { values: value.map((item) => encodeFirestoreValue(item)) } };
  }

  if (typeof value === "object") {
    const fields = encodeFirestoreFields(value as Record<string, unknown>);
    return { mapValue: { fields } };
  }

  throw new Error(`Tipe nilai Firestore tidak didukung: ${typeof value}`);
}

export function encodeFirestoreFields(
  input: Record<string, unknown>,
): Record<string, FirestoreValue> {
  const fields: Record<string, FirestoreValue> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) {
      fields[key] = encodeFirestoreValue(value);
    }
  }
  return fields;
}

export function decodeFirestoreValue(value: FirestoreValue): unknown {
  if ("nullValue" in value) {
    return null;
  }
  if ("booleanValue" in value) {
    return value.booleanValue;
  }
  if ("integerValue" in value) {
    return Number(value.integerValue);
  }
  if ("doubleValue" in value) {
    return value.doubleValue;
  }
  if ("stringValue" in value) {
    return value.stringValue;
  }
  if ("timestampValue" in value) {
    return value.timestampValue;
  }
  if ("arrayValue" in value) {
    return (value.arrayValue.values ?? []).map((item) => decodeFirestoreValue(item));
  }
  if ("mapValue" in value) {
    return decodeFirestoreFields(value.mapValue.fields);
  }
  return null;
}

export function decodeFirestoreFields(
  fields?: Record<string, FirestoreValue>,
): Record<string, unknown> {
  if (!fields) {
    return {};
  }
  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    output[key] = decodeFirestoreValue(value);
  }
  return output;
}

const defaultFetch: typeof fetch = (input, init) => fetch(input, init);

function normalizePemKey(rawKey: string): string {
  return rawKey
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .replace(/\\r\\n/g, "\n")
    .replace(/\r\n/g, "\n")
    .replace(/\\n/g, "\n")
    .trim();
}

/**
 * Membuat dan menyimpan sementara (cache) OAuth2 access token Google dari Service Account
 * menggunakan Web Crypto RS256 lewat `jose` tanpa polyfill Node.
 */
export async function getGoogleAccessToken(
  serviceAccount: FirebaseServiceAccount,
  fetchFn: typeof fetch = defaultFetch,
): Promise<string> {
  const tokenUri = serviceAccount.token_uri || GOOGLE_TOKEN_URI_DEFAULT;
  const cacheKey = `${serviceAccount.client_email}|${tokenUri}`;
  const nowMs = Date.now();
  const cached = tokenCache.get(cacheKey);
  if (cached && nowMs < cached.expiresAtMs - TOKEN_REFRESH_BUFFER_MS) {
    return cached.accessToken;
  }

  let privateKey: CryptoKey;
  try {
    privateKey = await importPKCS8(normalizePemKey(serviceAccount.private_key), "RS256");
  } catch {
    throw new FirestoreError(
      "Kunci privat Service Account tidak dapat dibaca (pastikan format PEM PKCS#8 valid).",
      500,
      "SERVICE_ACCOUNT_KEY_INVALID",
    );
  }
  const nowSec = Math.floor(nowMs / 1000);

  const header: { alg: "RS256"; typ: "JWT"; kid?: string } = { alg: "RS256", typ: "JWT" };
  if (serviceAccount.private_key_id) {
    header.kid = serviceAccount.private_key_id;
  }

  const assertion = await new SignJWT({ scope: GOOGLE_SCOPES })
    .setProtectedHeader(header)
    .setIssuer(serviceAccount.client_email)
    .setSubject(serviceAccount.client_email)
    .setAudience(tokenUri)
    .setIssuedAt(nowSec)
    .setExpirationTime(nowSec + 3600)
    .sign(privateKey);

  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion,
  });

  const response = await fetchFn(tokenUri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!response.ok) {
    let errorCode = "OAUTH_TOKEN_ERROR";
    let message = "Gagal memperoleh token akses layanan Google dari Service Account.";
    try {
      const errBody = (await response.json()) as { error?: string };
      if (errBody.error) {
        errorCode = `OAUTH_${errBody.error.toUpperCase()}`;
        if (errBody.error === "invalid_grant") {
          message =
            "Kunci Service Account ditolak Google (invalid_grant). Periksa apakah kunci masih aktif dan belum dicabut.";
        }
      }
    } catch {
      // Abaikan jika body error bukan JSON
    }
    throw new FirestoreError(message, response.status, errorCode);
  }

  const data = (await response.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) {
    throw new FirestoreError(
      "Respons token OAuth2 Google tidak menyertakan access_token.",
      502,
      "OAUTH_MISSING_TOKEN",
    );
  }

  const expiresInMs = Math.max(60, data.expires_in ?? 3600) * 1000;
  tokenCache.set(cacheKey, {
    accessToken: data.access_token,
    expiresAtMs: nowMs + expiresInMs,
  });

  return data.access_token;
}

interface FirestoreRawError {
  error?: {
    code?: number;
    status?: string;
    message?: string;
  };
}

function isConflictStatus(httpStatus: number, grpcStatus?: string): boolean {
  return (
    httpStatus === 409 ||
    grpcStatus === "ALREADY_EXISTS" ||
    grpcStatus === "ABORTED" ||
    grpcStatus === "FAILED_PRECONDITION"
  );
}

function isMissingDatabase404(httpStatus: number, message: string): boolean {
  return httpStatus === 404 && /database\b.*does not exist|not found.*database/i.test(message);
}

async function readRawFirestoreError(response: Response): Promise<{
  grpcStatus?: string;
  rawMessage: string;
}> {
  let grpcStatus: string | undefined;
  let rawMessage = "";

  try {
    const parsed = (await response.json()) as FirestoreRawError | FirestoreRawError[];
    const errObj = Array.isArray(parsed) ? parsed[0]?.error : parsed?.error;
    grpcStatus = errObj?.status;
    if (errObj?.message) {
      rawMessage = errObj.message;
    }
  } catch {
    // Abaikan jika body error bukan JSON
  }

  return { grpcStatus, rawMessage };
}

function buildFirestoreErrorFromRaw(
  httpStatus: number,
  grpcStatus: string | undefined,
  rawMessage: string,
): FirestoreError {
  const detailMessage = rawMessage || `Permintaan Firestore gagal (HTTP ${httpStatus}).`;

  if (isConflictStatus(httpStatus, grpcStatus)) {
    return new FirestoreConflictError(detailMessage, grpcStatus ?? "CONFLICT");
  }

  if (grpcStatus === "PERMISSION_DENIED") {
    return new FirestoreError(
      "Akses Firestore ditolak (PERMISSION_DENIED). Pastikan Cloud Firestore API aktif dan Service Account memiliki peran Cloud Datastore User.",
      httpStatus,
      grpcStatus,
    );
  }

  if (grpcStatus === "UNAUTHENTICATED") {
    return new FirestoreError(
      "Autentikasi ke Firestore gagal (UNAUTHENTICATED). Periksa kredensial Service Account pada Worker.",
      httpStatus,
      grpcStatus,
    );
  }

  if (isMissingDatabase404(httpStatus, rawMessage)) {
    return new FirestoreError(
      "Database Firestore tidak ditemukan pada proyek Service Account. Pastikan Firestore sudah dibuat dan Service Account berasal dari proyek Firebase yang sama.",
      httpStatus,
      "DATABASE_NOT_FOUND",
    );
  }

  if (grpcStatus === "NOT_FOUND") {
    return new FirestoreError(detailMessage, httpStatus, grpcStatus);
  }

  return new FirestoreError(detailMessage, httpStatus, grpcStatus);
}

async function parseFirestoreError(response: Response): Promise<FirestoreError> {
  const { grpcStatus, rawMessage } = await readRawFirestoreError(response);
  return buildFirestoreErrorFromRaw(response.status, grpcStatus, rawMessage);
}

function normalizeDocPath(path: string): string {
  return path.replace(/^\/+|\/+$/g, "");
}

function normalizeEmulatorHost(host: string): string {
  if (host.startsWith("http://") || host.startsWith("https://")) {
    return host.replace(/\/+$/, "");
  }
  return `http://${host.replace(/\/+$/, "")}`;
}

export interface FirestoreClientOptions {
  projectId: string;
  databaseId?: string;
  serviceAccount?: FirebaseServiceAccount;
  emulatorHost?: string;
  fetchFn?: typeof fetch;
}

export interface FirestoreTransactionContext {
  get: <T>(path: string) => Promise<FirestoreDocumentResult<T>>;
  create: (path: string, data: Record<string, unknown>) => void;
  set: (
    path: string,
    data: Record<string, unknown>,
    opts?: { currentDocumentExists?: boolean },
  ) => void;
  update: (path: string, partialData: Record<string, unknown>) => void;
  delete: (path: string) => void;
}

export interface FirestoreClient {
  getAccessToken: () => Promise<string>;
  getDocument: <T>(
    path: string,
    opts?: { transaction?: string },
  ) => Promise<FirestoreDocumentResult<T>>;
  setDocument: (
    path: string,
    data: Record<string, unknown>,
    opts?: { currentDocumentExists?: boolean },
  ) => Promise<void>;
  patchDocument: (
    path: string,
    partialData: Record<string, unknown>,
    opts?: { currentDocumentExists?: boolean },
  ) => Promise<void>;
  deleteDocument: (path: string) => Promise<void>;
  runQuery: <T>(
    structuredQuery: StructuredQuery,
    parentPath?: string,
  ) => Promise<FirestoreQueryRow<T>[]>;
  beginTransaction: () => Promise<string>;
  commitTransaction: (transaction: string, writes: FirestoreWrite[]) => Promise<void>;
  runTransaction: <T>(fn: (tx: FirestoreTransactionContext) => Promise<T>) => Promise<T>;
}

interface RawFirestoreDocument {
  name: string;
  fields?: Record<string, FirestoreValue>;
  updateTime?: string;
}

export function createFirestoreClient(options: FirestoreClientOptions): FirestoreClient {
  const fetchFn = options.fetchFn ?? defaultFetch;
  const baseUrl = options.emulatorHost
    ? `${normalizeEmulatorHost(options.emulatorHost)}/v1`
    : "https://firestore.googleapis.com/v1";

  let currentDatabaseId =
    options.databaseId || discoveredDatabaseIds.get(options.projectId) || "(default)";

  const getDatabaseRoot = () => {
    const encodedDb =
      currentDatabaseId === "(default)" ? "(default)" : encodeURIComponent(currentDatabaseId);
    return `projects/${options.projectId}/databases/${encodedDb}/documents`;
  };

  const docName = (path: string) => `${getDatabaseRoot()}/${normalizeDocPath(path)}`;

  const getAccessToken = async (): Promise<string> => {
    if (options.emulatorHost) {
      return "owner";
    }
    if (!options.serviceAccount) {
      throw new FirestoreError("Kredensial Firebase Service Account belum tersedia.", 500);
    }
    return getGoogleAccessToken(options.serviceAccount, fetchFn);
  };

  const authHeaders = async (): Promise<Record<string, string>> => {
    const token = await getAccessToken();
    return {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };
  };

  const discoverProjectDatabaseId = async (): Promise<string | null> => {
    if (options.emulatorHost || options.databaseId) {
      return null;
    }

    try {
      const response = await fetchFn(`${baseUrl}/projects/${options.projectId}/databases`, {
        method: "GET",
        headers: await authHeaders(),
      });
      if (!response.ok) {
        return null;
      }

      const payload = (await response.json()) as {
        databases?: Array<{ name?: string; type?: string }>;
      };
      const ids = (payload.databases ?? [])
        .map((db) => db.name?.split("/databases/")[1]?.trim() ?? "")
        .filter(Boolean);

      if (ids.length === 0) {
        return null;
      }

      const selected = ids.includes("(default)") ? "(default)" : (ids[0] ?? null);
      if (!selected) {
        return null;
      }

      discoveredDatabaseIds.set(options.projectId, selected);
      currentDatabaseId = selected;
      return selected;
    } catch {
      return null;
    }
  };

  const executeWithDbDiscovery = async (
    requestFactory: () => Promise<Response>,
  ): Promise<Response> => {
    const response = await requestFactory();
    if (response.ok || currentDatabaseId !== "(default)" || options.databaseId) {
      return response;
    }

    if (response.status === 404) {
      const cloned = response.clone();
      const { rawMessage } = await readRawFirestoreError(cloned);
      if (isMissingDatabase404(response.status, rawMessage)) {
        const discovered = await discoverProjectDatabaseId();
        if (discovered && discovered !== "(default)") {
          return requestFactory();
        }
      }
    }

    return response;
  };

  const getDocument = async <T>(
    path: string,
    opts?: { transaction?: string },
  ): Promise<FirestoreDocumentResult<T>> => {
    const response = await executeWithDbDiscovery(async () => {
      const url = new URL(`${baseUrl}/${docName(path)}`);
      if (opts?.transaction) {
        url.searchParams.set("transaction", opts.transaction);
      }
      return fetchFn(url.toString(), {
        method: "GET",
        headers: await authHeaders(),
      });
    });

    if (response.status === 404) {
      const { grpcStatus, rawMessage } = await readRawFirestoreError(response);
      if (isMissingDatabase404(response.status, rawMessage)) {
        throw buildFirestoreErrorFromRaw(response.status, grpcStatus, rawMessage);
      }
      return { exists: false, data: null };
    }

    if (!response.ok) {
      throw await parseFirestoreError(response);
    }

    const raw = (await response.json()) as RawFirestoreDocument;
    return {
      exists: true,
      data: decodeFirestoreFields(raw.fields) as T,
      updateTime: raw.updateTime,
    };
  };

  const setDocument = async (
    path: string,
    data: Record<string, unknown>,
    opts?: { currentDocumentExists?: boolean },
  ): Promise<void> => {
    const response = await executeWithDbDiscovery(async () => {
      const url = new URL(`${baseUrl}/${docName(path)}`);
      if (opts?.currentDocumentExists !== undefined) {
        url.searchParams.set("currentDocument.exists", String(opts.currentDocumentExists));
      }
      return fetchFn(url.toString(), {
        method: "PATCH",
        headers: await authHeaders(),
        body: JSON.stringify({ fields: encodeFirestoreFields(data) }),
      });
    });

    if (!response.ok) {
      throw await parseFirestoreError(response);
    }
  };

  const patchDocument = async (
    path: string,
    partialData: Record<string, unknown>,
    opts?: { currentDocumentExists?: boolean },
  ): Promise<void> => {
    const entries = Object.entries(partialData).filter(([, value]) => value !== undefined);
    const response = await executeWithDbDiscovery(async () => {
      const url = new URL(`${baseUrl}/${docName(path)}`);
      for (const [key] of entries) {
        url.searchParams.append("updateMask.fieldPaths", key);
      }
      if (opts?.currentDocumentExists !== undefined) {
        url.searchParams.set("currentDocument.exists", String(opts.currentDocumentExists));
      }
      return fetchFn(url.toString(), {
        method: "PATCH",
        headers: await authHeaders(),
        body: JSON.stringify({
          fields: encodeFirestoreFields(Object.fromEntries(entries)),
        }),
      });
    });

    if (!response.ok) {
      throw await parseFirestoreError(response);
    }
  };

  const deleteDocument = async (path: string): Promise<void> => {
    const response = await fetchFn(`${baseUrl}/${docName(path)}`, {
      method: "DELETE",
      headers: await authHeaders(),
    });

    if (response.status === 404) {
      return;
    }

    if (!response.ok) {
      throw await parseFirestoreError(response);
    }
  };

  const runQuery = async <T>(
    structuredQuery: StructuredQuery,
    parentPath?: string,
  ): Promise<FirestoreQueryRow<T>[]> => {
    const response = await executeWithDbDiscovery(async () => {
      const targetRoot = parentPath ? docName(parentPath) : getDatabaseRoot();
      return fetchFn(`${baseUrl}/${targetRoot}:runQuery`, {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({ structuredQuery }),
      });
    });

    if (!response.ok) {
      throw await parseFirestoreError(response);
    }

    const payload = (await response.json()) as Array<{
      document?: RawFirestoreDocument;
      readTime?: string;
    }>;

    const databaseRoot = getDatabaseRoot();
    const rows: FirestoreQueryRow<T>[] = [];
    for (const item of payload) {
      if (!item.document) {
        continue;
      }
      const prefix = `${databaseRoot}/`;
      const relPath = item.document.name.startsWith(prefix)
        ? item.document.name.slice(prefix.length)
        : item.document.name;
      const segments = relPath.split("/");
      const id = segments[segments.length - 1] ?? relPath;
      rows.push({
        id,
        path: relPath,
        data: decodeFirestoreFields(item.document.fields) as T,
      });
    }

    return rows;
  };

  const beginTransaction = async (): Promise<string> => {
    const response = await executeWithDbDiscovery(async () =>
      fetchFn(`${baseUrl}/${getDatabaseRoot()}:beginTransaction`, {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({ options: { readWrite: {} } }),
      }),
    );

    if (!response.ok) {
      throw await parseFirestoreError(response);
    }

    const payload = (await response.json()) as { transaction?: string };
    if (!payload.transaction) {
      throw new FirestoreError("Respons beginTransaction tidak memuat ID transaksi.", 502);
    }
    return payload.transaction;
  };

  const commitTransaction = async (
    transaction: string,
    writes: FirestoreWrite[],
  ): Promise<void> => {
    const response = await fetchFn(`${baseUrl}/${getDatabaseRoot()}:commit`, {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify({ transaction, writes }),
    });

    if (!response.ok) {
      throw await parseFirestoreError(response);
    }
  };

  const rollbackTransaction = async (transaction: string): Promise<void> => {
    try {
      await fetchFn(`${baseUrl}/${getDatabaseRoot()}:rollback`, {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({ transaction }),
      });
    } catch {
      // Abaikan kegagalan rollback best-effort
    }
  };

  const runTransaction = async <T>(
    fn: (tx: FirestoreTransactionContext) => Promise<T>,
  ): Promise<T> => {
    const transaction = await beginTransaction();
    const writes: FirestoreWrite[] = [];

    const tx: FirestoreTransactionContext = {
      get: <D>(path: string) => getDocument<D>(path, { transaction }),
      create: (path: string, data: Record<string, unknown>) => {
        writes.push({
          update: {
            name: docName(path),
            fields: encodeFirestoreFields(data),
          },
          currentDocument: { exists: false },
        });
      },
      set: (
        path: string,
        data: Record<string, unknown>,
        opts?: { currentDocumentExists?: boolean },
      ) => {
        const write: FirestoreWrite = {
          update: {
            name: docName(path),
            fields: encodeFirestoreFields(data),
          },
        };
        if (opts?.currentDocumentExists !== undefined) {
          write.currentDocument = { exists: opts.currentDocumentExists };
        }
        writes.push(write);
      },
      update: (path: string, partialData: Record<string, unknown>) => {
        const entries = Object.entries(partialData).filter(([, value]) => value !== undefined);
        if (entries.length === 0) {
          return;
        }
        writes.push({
          update: {
            name: docName(path),
            fields: encodeFirestoreFields(Object.fromEntries(entries)),
          },
          updateMask: {
            fieldPaths: entries.map(([key]) => key),
          },
          currentDocument: { exists: true },
        });
      },
      delete: (path: string) => {
        writes.push({ delete: docName(path) });
      },
    };

    try {
      const result = await fn(tx);
      await commitTransaction(transaction, writes);
      return result;
    } catch (error) {
      await rollbackTransaction(transaction);
      throw error;
    }
  };

  return {
    getAccessToken,
    getDocument,
    setDocument,
    patchDocument,
    deleteDocument,
    runQuery,
    beginTransaction,
    commitTransaction,
    runTransaction,
  };
}
