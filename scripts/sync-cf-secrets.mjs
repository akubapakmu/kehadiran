import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ALLOWED_SECRET_KEYS = [
  "FIREBASE_SERVICE_ACCOUNT_JSON",
  "FIREBASE_PROJECT_ID",
  "FIREBASE_WEB_API_KEY",
  "SESSION_SECRET",
];

const WORKER_NAME = process.env.CF_WORKER_NAME?.trim() || "spensada-kehadiran";

function parseDotEnvFile(filePath) {
  const result = {};
  const content = readFileSync(filePath, "utf8");

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }

    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) {
      continue;
    }

    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (value) {
      result[key] = value;
    }
  }

  return result;
}

const args = new Set(process.argv.slice(2));
const dryRun = args.has("--dry-run");
const fromDevVars = args.has("--from-dev-vars");

let sourceEnv = process.env;
if (fromDevVars) {
  const devVarsPath = join(process.cwd(), ".dev.vars");
  if (!existsSync(devVarsPath)) {
    console.error(
      "Berkas .dev.vars tidak ditemukan. Salin dari .dev.vars.example terlebih dahulu.",
    );
    process.exit(1);
  }
  sourceEnv = { ...parseDotEnvFile(devVarsPath), ...process.env };
}

const secretsPayload = {};
const selectedKeys = [];

for (const key of ALLOWED_SECRET_KEYS) {
  const value = sourceEnv[key]?.trim();
  if (value) {
    secretsPayload[key] = {
      type: "secret_text",
      text: value,
    };
    selectedKeys.push(key);
  }
}

if (selectedKeys.length === 0) {
  console.log("Tidak ada Worker secret yang terisi untuk disinkronkan. Melewati langkah ini.");
  process.exit(0);
}

console.log(
  `${dryRun ? "[dry-run] " : ""}Menyinkronkan ${selectedKeys.length} secret ke Worker "${WORKER_NAME}": ${selectedKeys.join(", ")}`,
);

const tempDir = mkdtempSync(join(tmpdir(), "prima-cf-secrets-"));
const payloadPath = join(tempDir, "secrets.json");

try {
  writeFileSync(payloadPath, JSON.stringify({ secrets: secretsPayload }), {
    encoding: "utf8",
    mode: 0o600,
  });
  chmodSync(payloadPath, 0o600);

  const cfArgs = [
    "exec",
    "cf",
    "workers",
    "secrets",
    "bulk-edit",
    "--worker",
    WORKER_NAME,
    "--file",
    payloadPath,
  ];
  if (dryRun) {
    cfArgs.push("--dry-run");
  }

  const run = spawnSync("pnpm", cfArgs, {
    stdio: dryRun ? ["ignore", "pipe", "inherit"] : "inherit",
    env: process.env,
  });

  if (dryRun && run.status === 0) {
    console.log("Dry-run bulk-edit valid (nilai secret tidak ditampilkan).");
  }

  process.exit(run.status ?? 1);
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
