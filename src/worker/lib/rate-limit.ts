const WINDOW_MS = 5 * 60_000;
const MAX_FAILURES = 8;

const failureBuckets = new Map<string, number[]>();

function prune(nowMs: number, timestamps: number[]): number[] {
  return timestamps.filter((ts) => nowMs - ts < WINDOW_MS);
}

export function buildLoginRateLimitKey(ip: string, identifier: string): string {
  return `${ip.trim() || "unknown"}::${identifier.trim().toLowerCase()}`;
}

export function isLoginRateLimited(key: string, nowMs = Date.now()): boolean {
  const current = failureBuckets.get(key);
  if (!current) {
    return false;
  }
  const active = prune(nowMs, current);
  if (active.length === 0) {
    failureBuckets.delete(key);
    return false;
  }
  failureBuckets.set(key, active);
  return active.length >= MAX_FAILURES;
}

export function recordLoginFailure(key: string, nowMs = Date.now()): void {
  const active = prune(nowMs, failureBuckets.get(key) ?? []);
  active.push(nowMs);
  failureBuckets.set(key, active);
}

export function clearLoginFailures(key: string): void {
  failureBuckets.delete(key);
}

export function resetAllLoginRateLimits(): void {
  failureBuckets.clear();
}
