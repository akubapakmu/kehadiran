import { createWorkerFirestore } from "./auth.ts";
import {
  BACKUP_STORAGE_UNAVAILABLE_MESSAGE,
  createScheduledBackup,
  resolveBackupStorage,
} from "./backup-store.ts";
import type { WorkerEnvInput } from "./env.ts";

export async function handleScheduledBackup(
  _controller: ScheduledController,
  env: WorkerEnvInput,
  _ctx: ExecutionContext,
): Promise<void> {
  const storage = resolveBackupStorage(env);
  if (!storage) {
    console.error(BACKUP_STORAGE_UNAVAILABLE_MESSAGE);
    return;
  }

  const firestore = createWorkerFirestore(env);
  if (!firestore) {
    console.error("Koneksi data sekolah belum siap. Cadangan harian dilewati.");
    return;
  }

  try {
    await createScheduledBackup({ firestore, storage, now: new Date() });
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    console.error("Cadangan harian gagal diselesaikan.", message);
  }
}
