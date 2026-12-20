import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { decodeJwt, exportPKCS8, generateKeyPair, jwtVerify } from "jose";
import { convertV4MiniflareOptions, Miniflare, Response as WorkerResponse } from "miniflare";
import { build } from "vite";

const project = "demo-prima";
const tokenUrl = "https://oauth2.googleapis.com/token";
const firestoreOrigin = "https://firestore.googleapis.com";
const databasesPath = `/v1/projects/${project}/databases`;
const documentPath = `${databasesPath}/(default)/documents/primaSmoke/abs-05`;

function emulatorOrigin(variable) {
  const endpoint = process.env[variable] ?? "";
  assert.match(endpoint, /^(127\.0\.0\.1|localhost):\d+$/, `${variable} harus menunjuk ke emulator lokal.`);
  return `http://${endpoint}`;
}

assert.equal(process.env.GCLOUD_PROJECT, project, "Gunakan proyek emulator demo-prima.");
const firestore = emulatorOrigin("FIRESTORE_EMULATOR_HOST");
const auth = `${emulatorOrigin("FIREBASE_AUTH_EMULATOR_HOST")}/identitytoolkit.googleapis.com/v1`;

test("Workerd menukar kredensial akun layanan dan membaca Firestore", async (context) => {
  const { publicKey, privateKey } = await generateKeyPair("RS256", { extractable: true });
  const account = {
    type: "service_account",
    project_id: project,
    client_email: "prima-smoke@demo-prima.iam.gserviceaccount.com",
    private_key_id: "test-key",
    private_key: await exportPKCS8(privateKey),
  };

  const fields = { status: { stringValue: "contoh" } };
  const seeded = await fetch(`${firestore}${documentPath}`, {
    method: "PATCH",
    headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    body: JSON.stringify({ fields }),
  });
  assert.equal(seeded.status, 200);

  const result = await build({
    configFile: false,
    logLevel: "silent",
    build: {
      lib: {
        entry: fileURLToPath(new URL("./worker.ts", import.meta.url)),
        formats: ["es"],
      },
      write: false,
    },
  });
  const bundle = result[0].output.find((output) => output.type === "chunk" && output.isEntry);
  assert.ok(bundle);
  let tokenRequests = 0;
  const expectedDatabase = {
    name: `projects/${project}/databases/(default)`,
    databaseEdition: "STANDARD",
    locationId: "test",
  };
  const worker = new Miniflare(convertV4MiniflareOptions({
    compatibilityDate: "2026-12-20",
    modules: true,
    script: bundle.code,
    bindings: {
      FIREBASE_PROJECT_ID: project,
      FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify(account),
    },
    async outboundService(request) {
      const url = new URL(request.url);
      if (url.href === tokenUrl) {
        tokenRequests += 1;
        assert.equal(request.method, "POST");
        const form = new URLSearchParams(await request.text());
        assert.equal(form.get("grant_type"), "urn:ietf:params:oauth:grant-type:jwt-bearer");
        const { payload, protectedHeader } = await jwtVerify(form.get("assertion"), publicKey, {
          issuer: account.client_email,
          audience: tokenUrl,
          algorithms: ["RS256"],
          maxTokenAge: "5m",
        });
        assert.equal(protectedHeader.kid, account.private_key_id);
        assert.equal(payload.scope, "https://www.googleapis.com/auth/datastore");
        return WorkerResponse.json({ access_token: "test-access-token" });
      }
      assert.equal(url.origin, firestoreOrigin);
      assert.equal(request.method, "GET");
      assert.equal(request.headers.get("Authorization"), "Bearer test-access-token");
      if (url.pathname === databasesPath) {
        return WorkerResponse.json({ databases: [expectedDatabase] });
      }
      assert.ok(url.pathname.startsWith(`${databasesPath}/(default)/documents/primaSmoke/`));
      const response = await fetch(`${firestore}${url.pathname}`, {
        headers: { Authorization: "Bearer owner" },
      });
      return new WorkerResponse(await response.text(), { status: response.status });
    },
  }));
  context.after(() => worker.dispose());

  const health = await worker.dispatchFetch("http://prima.test/api/health");
  assert.deepEqual(await health.json(), {
    status: "ok",
    firebaseProjectConfigured: true,
    firebaseServiceAccountConfigured: true,
  });
  assert.equal(tokenRequests, 0);

  const response = await worker.dispatchFetch("http://prima.test/read-fixture");
  assert.equal(response.status, 200, response.ok ? undefined : await response.text());
  const { document, missing } = await response.json();
  assert.deepEqual(document.fields, fields);
  assert.equal(missing, null);
  assert.equal(tokenRequests, 1);

  const list = await worker.dispatchFetch("http://prima.test/list-databases");
  assert.equal(list.status, 200);
  assert.deepEqual(await list.json(), [expectedDatabase]);

  const direct = await fetch(`${firestore}${documentPath}`);
  assert.equal(direct.status, 403);
});

async function authRequest(path, body, admin = false) {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (admin) headers.set("Authorization", "Bearer owner");
  const response = await fetch(`${auth}/${path}?key=demo-key`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  const data = await response.json();
  assert.equal(response.status, 200, data.error?.message);
  return data;
}

test("Sandi dan Google simulasi membuat sesi Firebase untuk UID yang sama", async () => {
  const email = `staf-${crypto.randomUUID()}@example.test`;
  const password = "prima-contoh-saja-543";
  const input = { email, password, returnSecureToken: true };
  const account = await authRequest("accounts:signUp", input);
  const passwordLogin = await authRequest("accounts:signInWithPassword", input);
  const google = {
    requestUri: "http://localhost",
    postBody: new URLSearchParams({
      providerId: "google.com",
      id_token: JSON.stringify({ sub: account.localId, email, email_verified: true }),
    }).toString(),
    returnSecureToken: true,
  };
  await authRequest("accounts:signInWithIdp", { ...google, idToken: passwordLogin.idToken });
  const googleLogin = await authRequest("accounts:signInWithIdp", google);

  assert.equal(passwordLogin.localId, account.localId);
  assert.equal(googleLogin.localId, account.localId);
  for (const login of [passwordLogin, googleLogin]) {
    const { sessionCookie } = await authRequest(`projects/${project}:createSessionCookie`, {
      idToken: login.idToken,
      validDuration: 3_600,
    }, true);
    // Cookie yang diterbitkan emulator tidak memiliki tanda tangan produksi.
    const { sub, aud, iss } = decodeJwt(sessionCookie);
    assert.equal(sub, account.localId);
    assert.equal(aud, project);
    assert.equal(iss, `https://session.firebase.google.com/${project}`);
  }
});
