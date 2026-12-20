import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const WORKER_SECRET_KEYS = [
  "FIREBASE_SERVICE_ACCOUNT_JSON",
  "FIREBASE_PROJECT_ID",
  "FIREBASE_WEB_API_KEY",
  "SESSION_SECRET",
];

const args = new Set(process.argv.slice(2));
const dryRun = args.has("--dry-run");
const prebuilt = args.has("--prebuilt");

const secretsMap = {};
const selectedKeys = [];

for (const key of WORKER_SECRET_KEYS) {
  const value = process.env[key]?.trim();
  if (value) {
    secretsMap[key] = value;
    selectedKeys.push(key);
  }
}

const tempDir = mkdtempSync(join(tmpdir(), "prima-cf-deploy-"));
const secretsFilePath = join(tempDir, "secrets.json");

try {
  const cfArgs = ["exec", "cf", "deploy", "--force"];
  if (prebuilt) {
    cfArgs.push("--prebuilt");
  }
  if (dryRun) {
    cfArgs.push("--dry-run");
  }

  if (selectedKeys.length > 0) {
    writeFileSync(secretsFilePath, JSON.stringify(secretsMap), {
      encoding: "utf8",
      mode: 0o600,
    });
    chmodSync(secretsFilePath, 0o600);
    cfArgs.push("--secrets-file", secretsFilePath);
    console.log(
      `${dryRun ? "[dry-run] " : ""}Deploy Worker bersama ${selectedKeys.length} secret: ${selectedKeys.join(", ")}`,
    );
  } else {
    console.log(`${dryRun ? "[dry-run] " : ""}Deploy Worker tanpa secret baru dari environment.`);
  }

  const run = spawnSync("pnpm", cfArgs, {
    stdio: "inherit",
    env: process.env,
  });

  process.exit(run.status ?? 1);
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
