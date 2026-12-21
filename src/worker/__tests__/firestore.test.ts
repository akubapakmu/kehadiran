import { exportPKCS8, generateKeyPair, jwtVerify } from "jose";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearGoogleTokenCache,
  createFirestoreClient,
  decodeFirestoreFields,
  encodeFirestoreFields,
  FirestoreConflictError,
  getGoogleAccessToken,
} from "../lib/firestore.ts";

afterEach(() => {
  clearGoogleTokenCache();
  vi.unstubAllGlobals();
});

describe("Firestore value codec", () => {
  it("mengonversi tipe JS ke Firestore REST values dan sebaliknya secara akurat", () => {
    const input = {
      name: "Budi Contoh",
      active: true,
      count: 42,
      score: 98.5,
      note: null,
      emptyList: [],
      roles: ["admin", "duty_teacher"],
      meta: { nested: "ok", year: 2026 },
      ignored: undefined,
    };

    const encoded = encodeFirestoreFields(input);
    expect(encoded.ignored).toBeUndefined();
    expect(encoded.count).toEqual({ integerValue: "42" });
    expect(encoded.emptyList).toEqual({ arrayValue: {} });

    const decoded = decodeFirestoreFields(encoded);
    expect(decoded).toEqual({
      name: "Budi Contoh",
      active: true,
      count: 42,
      score: 98.5,
      note: null,
      emptyList: [],
      roles: ["admin", "duty_teacher"],
      meta: { nested: "ok", year: 2026 },
    });
  });
});

describe("getGoogleAccessToken (Web Crypto RS256)", () => {
  it("menandatangani assertion RS256 yang valid dan meng-cache token selama berlaku", async () => {
    const { publicKey, privateKey } = await generateKeyPair("RS256", { extractable: true });
    const pkcs8 = await exportPKCS8(privateKey);

    let capturedAssertion = "";
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const params = new URLSearchParams(String(init?.body ?? ""));
      capturedAssertion = params.get("assertion") ?? "";
      return new Response(
        JSON.stringify({ access_token: "ya29.mock-access-token", expires_in: 3600 }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const serviceAccount = {
      type: "service_account" as const,
      project_id: "prima-test",
      client_email: "worker@prima-test.iam.gserviceaccount.com",
      private_key: pkcs8.replace(/\n/g, "\\n"),
      token_uri: "https://oauth2.googleapis.com/token",
    };

    const firstToken = await getGoogleAccessToken(serviceAccount, fetchMock as typeof fetch);
    const secondToken = await getGoogleAccessToken(serviceAccount, fetchMock as typeof fetch);

    expect(firstToken).toBe("ya29.mock-access-token");
    expect(secondToken).toBe("ya29.mock-access-token");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const verified = await jwtVerify(capturedAssertion, publicKey, {
      issuer: serviceAccount.client_email,
      audience: "https://oauth2.googleapis.com/token",
    });
    expect(verified.payload.sub).toBe(serviceAccount.client_email);
    expect(String(verified.payload.scope)).toContain("datastore");
  });
});

describe("createFirestoreClient", () => {
  it("menangani getDocument, runQuery kosong, patchDocument, dan konflik transaksi", async () => {
    const calls: Array<{ url: string; method: string; body?: unknown }> = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ url, method, body });

      if (method === "GET" && url.includes("staff/missing")) {
        return new Response(JSON.stringify({ error: { status: "NOT_FOUND" } }), { status: 404 });
      }
      if (url.endsWith(":runQuery")) {
        return new Response(JSON.stringify([{ readTime: "2026-12-20T00:00:00Z" }]), {
          status: 200,
        });
      }
      if (method === "PATCH") {
        return new Response(JSON.stringify({ name: "ok" }), { status: 200 });
      }
      if (url.endsWith(":beginTransaction")) {
        return new Response(JSON.stringify({ transaction: "tx-123" }), { status: 200 });
      }
      if (url.endsWith(":commit")) {
        return new Response(
          JSON.stringify({ error: { code: 409, status: "ABORTED", message: "Conflict" } }),
          { status: 409 },
        );
      }
      if (url.endsWith(":rollback")) {
        return new Response("{}", { status: 200 });
      }
      return new Response("{}", { status: 200 });
    });

    const client = createFirestoreClient({
      projectId: "prima-test",
      emulatorHost: "127.0.0.1:8080",
      fetchFn: fetchMock as typeof fetch,
    });

    const missing = await client.getDocument("staff/missing");
    expect(missing).toEqual({ exists: false, data: null });

    const rows = await client.runQuery({ from: [{ collectionId: "staff" }], limit: 1 });
    expect(rows).toEqual([]);

    await client.patchDocument("settings/school", { lateThresholdTime: "07:15" });
    const patchCall = calls.find((c) => c.method === "PATCH");
    expect(patchCall?.url).toContain("updateMask.fieldPaths=lateThresholdTime");

    await expect(
      client.runTransaction(async (tx) => {
        tx.create("staffUsernames/budi", { uid: "u-1" });
      }),
    ).rejects.toBeInstanceOf(FirestoreConflictError);

    expect(calls.some((c) => c.url.endsWith(":rollback"))).toBe(true);
  });

  it("menemukan otomatis database Firestore bernama ketika (default) mengembalikan array 404", async () => {
    const { privateKey } = await generateKeyPair("RS256", { extractable: true });
    const pkcs8 = await exportPKCS8(privateKey);
    const seenUrls: string[] = [];

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      seenUrls.push(url);

      if (url === "https://oauth2.googleapis.com/token") {
        return new Response(JSON.stringify({ access_token: "ya29.mock", expires_in: 3600 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (url.includes("/databases/(default)/documents:runQuery")) {
        return new Response(
          JSON.stringify([
            {
              error: {
                code: 404,
                status: "NOT_FOUND",
                message: "The database (default) does not exist for project prima-test.",
              },
            },
          ]),
          { status: 404, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url === "https://firestore.googleapis.com/v1/projects/prima-test/databases") {
        return new Response(
          JSON.stringify({
            databases: [{ name: "projects/prima-test/databases/spensada-db" }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url.includes("/databases/spensada-db/documents:runQuery")) {
        return new Response(JSON.stringify([{ readTime: "2026-12-21T00:00:00Z" }]), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      return new Response("Not found", { status: 404 });
    });

    const client = createFirestoreClient({
      projectId: "prima-test",
      serviceAccount: {
        type: "service_account",
        project_id: "prima-test",
        client_email: "svc@prima-test.iam.gserviceaccount.com",
        private_key: pkcs8,
        token_uri: "https://oauth2.googleapis.com/token",
      },
      fetchFn: fetchMock as typeof fetch,
    });

    const rows = await client.runQuery({ from: [{ collectionId: "staff" }], limit: 1 });
    expect(rows).toEqual([]);
    expect(seenUrls.some((u) => u.includes("/databases/spensada-db/documents:runQuery"))).toBe(
      true,
    );
  });
});
