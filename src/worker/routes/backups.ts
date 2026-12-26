import { Hono } from "hono";
import {
  BACKUP_FILE_CONTENT_TYPES,
  BACKUP_RETENTION_DAYS,
  BackupFileNameSchema,
  BackupIdSchema,
  type BackupListResponse,
} from "../../shared/domain.ts";
import { createWorkerFirestore, requireAuth, requireRole, type WorkerAppEnv } from "../lib/auth.ts";
import {
  BACKUP_STORAGE_UNAVAILABLE_MESSAGE,
  createManualBackup,
  getBackupFile,
  listBackupManifests,
  resolveBackupStorage,
} from "../lib/backup-store.ts";
import { getCacheControlForPrefix } from "../lib/r2.ts";

function contentDisposition(filename: string): string {
  return `attachment; filename="${filename.replaceAll('"', "")}"`;
}

export const backupsRoutes = new Hono<WorkerAppEnv>()
  .use("*", requireAuth, requireRole("admin"))
  .get("/", async (context) => {
    const storage = resolveBackupStorage(context.env);
    if (!storage) {
      return context.json({ message: BACKUP_STORAGE_UNAVAILABLE_MESSAGE }, 503);
    }

    const backups = await listBackupManifests(storage);
    const payload: BackupListResponse = {
      backups,
      latest: backups[0] ?? null,
      retentionDays: BACKUP_RETENTION_DAYS,
    };
    return context.json(payload);
  })
  .post("/", async (context) => {
    const storage = resolveBackupStorage(context.env);
    if (!storage) {
      return context.json({ message: BACKUP_STORAGE_UNAVAILABLE_MESSAGE }, 503);
    }

    const firestore = createWorkerFirestore(context.env);
    if (!firestore) {
      return context.json({ message: "Koneksi data sekolah belum siap." }, 503);
    }

    const staff = context.get("authStaff");
    const result = await createManualBackup({
      firestore,
      storage,
      actor: { uid: staff.uid, name: staff.name },
      now: new Date(),
    });
    return context.json(result, 201);
  })
  .get("/:backupId/:filename", async (context) => {
    const storage = resolveBackupStorage(context.env);
    if (!storage) {
      return context.json({ message: BACKUP_STORAGE_UNAVAILABLE_MESSAGE }, 503);
    }

    const backupIdParsed = BackupIdSchema.safeParse(context.req.param("backupId"));
    if (!backupIdParsed.success) {
      return context.json({ message: "Kode cadangan tidak dikenali." }, 400);
    }

    const filenameParsed = BackupFileNameSchema.safeParse(context.req.param("filename"));
    if (!filenameParsed.success) {
      return context.json({ message: "Nama berkas cadangan tidak dikenali." }, 400);
    }

    const object = await getBackupFile(storage, backupIdParsed.data, filenameParsed.data);
    if (!object) {
      return context.json({ message: "Berkas cadangan tidak ditemukan." }, 404);
    }

    const headers = new Headers();
    headers.set("Content-Type", BACKUP_FILE_CONTENT_TYPES[filenameParsed.data]);
    headers.set("Content-Disposition", contentDisposition(filenameParsed.data));
    headers.set("Cache-Control", getCacheControlForPrefix("backups"));
    headers.set("X-Content-Type-Options", "nosniff");
    if (object.httpEtag) {
      headers.set("ETag", object.httpEtag);
    }

    return new Response(object.body, {
      status: 200,
      headers,
    });
  });
