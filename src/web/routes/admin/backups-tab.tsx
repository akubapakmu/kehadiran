import { AlertCircleIcon, Download01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  BACKUP_FILE_LABELS,
  BACKUP_FILE_NAMES,
  BACKUP_RETENTION_DAYS,
  BACKUP_TRIGGER_LABELS,
  type BackupCreateResponse,
  BackupCreateResponseSchema,
  type BackupFileName,
  type BackupListResponse,
  BackupListResponseSchema,
  type BackupSummary,
} from "@shared/backups";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { readApiErrorMessage, readCsrfToken } from "@/lib/api";
import { downloadBlob } from "@/lib/export-download";

const INDONESIAN_MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

const BACKUPS_QUERY_KEY = ["admin", "backups"] as const;

interface BackupsTabProps {
  timeZone: string;
}

function formatBackupDate(dateKey: string): string {
  const parts = dateKey.split("-");
  const year = parts[0] ?? "";
  const monthIndex = Number(parts[1] ?? "0") - 1;
  const dayNumber = Number(parts[2] ?? "0");
  const monthName = INDONESIAN_MONTHS[monthIndex];

  if (!year || !monthName || !Number.isFinite(dayNumber) || dayNumber <= 0) {
    return dateKey;
  }

  return `${dayNumber} ${monthName} ${year}`;
}

function formatBackupDateTime(iso: string, timeZone: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }

  try {
    const dateKey = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
    const time = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })
      .format(date)
      .replace(":", ".");
    return `${formatBackupDate(dateKey)}, ${time}`;
  } catch {
    return iso;
  }
}

function formatCount(value: number): string {
  return value.toLocaleString("id-ID");
}

function formatRetentionYears(retentionDays: number): string {
  const years = Math.round(retentionDays / 365);
  if (years >= 1) {
    return `${years} tahun`;
  }
  return `${retentionDays} hari`;
}

function backupDownloadName(backup: BackupSummary, filename: BackupFileName): string {
  return `cadangan-${backup.schoolDate}-${filename}`;
}

function backupFileNames(backup: BackupSummary): BackupFileName[] {
  if (backup.files.length === 0) {
    return [...BACKUP_FILE_NAMES];
  }
  const present = new Set(backup.files.map((file) => file.name));
  return BACKUP_FILE_NAMES.filter((name) => present.has(name));
}

function sortBackupsNewestFirst(backups: BackupSummary[]): BackupSummary[] {
  return [...backups].sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

async function fetchBackupList(): Promise<BackupListResponse> {
  const response = await fetch("/api/admin/backups", {
    method: "GET",
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error(
      await readApiErrorMessage(
        response,
        "Daftar cadangan gagal dimuat. Periksa koneksi, lalu coba lagi.",
      ),
    );
  }

  const parsed = BackupListResponseSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new Error("Daftar cadangan tidak bisa dibaca. Muat ulang halaman, lalu coba lagi.");
  }
  return parsed.data;
}

async function createBackupNow(): Promise<BackupCreateResponse> {
  const csrf = readCsrfToken();
  const response = await fetch("/api/admin/backups", {
    method: "POST",
    credentials: "include",
    headers: {
      ...(csrf ? { "x-csrf-token": csrf } : {}),
    },
  });

  if (!response.ok) {
    throw new Error(
      await readApiErrorMessage(
        response,
        "Cadangan gagal dibuat. Periksa koneksi, lalu coba lagi.",
      ),
    );
  }

  const parsed = BackupCreateResponseSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new Error("Hasil cadangan tidak bisa dibaca. Muat ulang halaman, lalu periksa daftar.");
  }
  return parsed.data;
}

async function downloadBackupFile(backup: BackupSummary, filename: BackupFileName): Promise<void> {
  const response = await fetch(
    `/api/admin/backups/${encodeURIComponent(backup.id)}/${encodeURIComponent(filename)}`,
    {
      method: "GET",
      credentials: "include",
    },
  );

  if (!response.ok) {
    throw new Error(
      await readApiErrorMessage(
        response,
        "Berkas cadangan gagal diunduh. Periksa koneksi, lalu coba lagi.",
      ),
    );
  }

  const blob = await response.blob();
  downloadBlob(blob, backupDownloadName(backup, filename));
}

function BackupCounts({ backup }: { backup: BackupSummary }) {
  return (
    <dl className="m-0 grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
      <div className="flex items-baseline justify-between gap-3 sm:block">
        <dt className="text-muted-foreground">Siswa</dt>
        <dd className="m-0 font-medium tabular-nums text-foreground">
          {formatCount(backup.counts.students)}
        </dd>
      </div>
      <div className="flex items-baseline justify-between gap-3 sm:block">
        <dt className="text-muted-foreground">Staf</dt>
        <dd className="m-0 font-medium tabular-nums text-foreground">
          {formatCount(backup.counts.staff)}
        </dd>
      </div>
      <div className="flex items-baseline justify-between gap-3 sm:block">
        <dt className="text-muted-foreground">Catatan kehadiran</dt>
        <dd className="m-0 font-medium tabular-nums text-foreground">
          {formatCount(backup.counts.attendanceEntries)}
        </dd>
      </div>
    </dl>
  );
}

function BackupDownloadButtons({
  backup,
  downloadingKey,
  onDownload,
}: {
  backup: BackupSummary;
  downloadingKey: string | null;
  onDownload: (backup: BackupSummary, filename: BackupFileName) => void;
}) {
  const dateLabel = formatBackupDate(backup.schoolDate);

  return (
    <div className="flex flex-wrap gap-2">
      {backupFileNames(backup).map((filename) => {
        const key = `${backup.id}:${filename}`;
        const busy = downloadingKey === key;
        const label = BACKUP_FILE_LABELS[filename];
        return (
          <Button
            key={filename}
            type="button"
            variant="outline"
            className="min-h-11 max-w-full whitespace-normal"
            disabled={downloadingKey !== null}
            aria-label={`Unduh ${label} untuk cadangan ${dateLabel}`}
            onClick={() => onDownload(backup, filename)}
          >
            <HugeiconsIcon icon={Download01Icon} size={16} strokeWidth={2} aria-hidden="true" />
            {busy ? "Mengunduh…" : label}
          </Button>
        );
      })}
    </div>
  );
}

export function BackupsTab({ timeZone }: BackupsTabProps) {
  const queryClient = useQueryClient();
  const baseId = useId();
  const [createError, setCreateError] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

  const backupsQuery = useQuery({
    queryKey: BACKUPS_QUERY_KEY,
    queryFn: fetchBackupList,
  });

  const createMutation = useMutation({
    mutationFn: createBackupNow,
    onSuccess: async (data) => {
      setCreateError(null);
      await queryClient.invalidateQueries({ queryKey: BACKUPS_QUERY_KEY });
      toast.success(
        data.reusedExisting
          ? "Cadangan yang sudah ada dipakai kembali. Tidak ada salinan baru."
          : "Cadangan sekolah sudah dibuat.",
      );
    },
    onError: (error) => {
      const message =
        error instanceof Error
          ? error.message
          : "Cadangan gagal dibuat. Periksa koneksi, lalu coba lagi.";
      setCreateError(message);
      toast.error(message);
    },
  });

  async function handleDownload(backup: BackupSummary, filename: BackupFileName) {
    const key = `${backup.id}:${filename}`;
    setDownloadingKey(key);
    setDownloadError(null);
    try {
      await downloadBackupFile(backup, filename);
      toast.success(`${BACKUP_FILE_LABELS[filename]} sudah diunduh.`);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Berkas cadangan gagal diunduh. Periksa koneksi, lalu coba lagi.";
      setDownloadError(message);
      toast.error(message);
    } finally {
      setDownloadingKey(null);
    }
  }

  if (backupsQuery.isPending) {
    return (
      <div className="space-y-4" aria-busy="true" aria-live="polite">
        <p className="sr-only">Memuat daftar cadangan.</p>
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  const backups = backupsQuery.data ? sortBackupsNewestFirst(backupsQuery.data.backups) : [];
  const latest = backupsQuery.data?.latest ?? null;
  const retentionLabel = formatRetentionYears(
    backupsQuery.data?.retentionDays ?? BACKUP_RETENTION_DAYS,
  );
  const isEmpty = backupsQuery.isSuccess && backups.length === 0;

  return (
    <div className="space-y-6">
      <section
        aria-labelledby={`${baseId}-intro-heading`}
        className="rounded-xl border border-border bg-surface p-5 sm:p-6"
      >
        <div className="space-y-1">
          <h2
            id={`${baseId}-intro-heading`}
            className="text-lg font-semibold tracking-tight text-foreground"
          >
            Cadangan data sekolah
          </h2>
          <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground">
            Cadangan menyalin data sekolah. Sistem membuat cadangan pada hari terakhir setiap bulan
            pukul 22.00. Anda dapat membuat cadangan sekarang. Cadangan disimpan {retentionLabel}.
            Pemulihan otomatis belum tersedia. Berkas cadangan bisa diunduh untuk disimpan sekolah.
          </p>
        </div>

        {createError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-700/25 bg-rose-50 px-4 py-3 text-sm text-rose-900"
          >
            <HugeiconsIcon icon={AlertCircleIcon} size={18} strokeWidth={2} aria-hidden="true" />
            <span>{createError}</span>
          </div>
        )}

        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center">
          <Button
            type="button"
            className="w-full sm:w-auto"
            disabled={createMutation.isPending}
            onClick={() => createMutation.mutate()}
          >
            {createMutation.isPending ? "Membuat cadangan…" : "Buat cadangan sekarang"}
          </Button>
          <p role="status" className="text-sm text-muted-foreground">
            {createMutation.isPending
              ? "Cadangan sedang dibuat. Tunggu sampai proses ini selesai."
              : null}
          </p>
        </div>
      </section>

      {!isEmpty && latest && (
        <section
          aria-labelledby={`${baseId}-latest-heading`}
          className="rounded-xl border border-border bg-surface p-5 sm:p-6"
        >
          <h2
            id={`${baseId}-latest-heading`}
            className="mb-4 text-lg font-semibold tracking-tight text-foreground"
          >
            Cadangan terakhir
          </h2>
          <dl className="m-0 space-y-3 text-sm">
            <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
              <dt className="text-muted-foreground">Waktu</dt>
              <dd className="m-0 font-medium tabular-nums text-foreground">
                {formatBackupDateTime(latest.createdAt, timeZone)}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
              <dt className="text-muted-foreground">Pemicu</dt>
              <dd className="m-0 font-medium text-foreground">
                {BACKUP_TRIGGER_LABELS[latest.trigger]}
              </dd>
            </div>
            {latest.actorName && (
              <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                <dt className="text-muted-foreground">Dibuat oleh</dt>
                <dd className="m-0 font-medium text-foreground">{latest.actorName}</dd>
              </div>
            )}
          </dl>
          <div className="mt-4 border-t border-border pt-4">
            <BackupCounts backup={latest} />
          </div>
        </section>
      )}

      <section
        aria-labelledby={`${baseId}-list-heading`}
        className="rounded-xl border border-border bg-surface p-5 sm:p-6"
      >
        <h2
          id={`${baseId}-list-heading`}
          className="text-lg font-semibold tracking-tight text-foreground"
        >
          Daftar cadangan
        </h2>

        {downloadError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-700/25 bg-rose-50 px-4 py-3 text-sm text-rose-900"
          >
            <HugeiconsIcon icon={AlertCircleIcon} size={18} strokeWidth={2} aria-hidden="true" />
            <span>{downloadError}</span>
          </div>
        )}

        {backupsQuery.isError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-700/25 bg-rose-50 px-4 py-3 text-sm text-rose-900"
          >
            <HugeiconsIcon icon={AlertCircleIcon} size={18} strokeWidth={2} aria-hidden="true" />
            <div className="space-y-3">
              <p>{backupsQuery.error.message}</p>
              <Button type="button" variant="outline" onClick={() => void backupsQuery.refetch()}>
                Coba lagi
              </Button>
            </div>
          </div>
        )}

        {isEmpty ? (
          <p className="mt-4 max-w-[65ch] text-sm leading-relaxed text-muted-foreground">
            Belum ada cadangan. Buat cadangan pertama agar data sekolah tersalin.
          </p>
        ) : backupsQuery.isSuccess ? (
          <ul className="m-0 mt-4 list-none divide-y divide-border p-0">
            {backups.map((backup) => (
              <li key={backup.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <p className="font-medium tabular-nums text-foreground">
                      {formatBackupDate(backup.schoolDate)}
                    </p>
                    <p className="text-sm tabular-nums text-muted-foreground">
                      {formatBackupDateTime(backup.createdAt, timeZone)}
                    </p>
                  </div>
                  <Badge variant="default">{BACKUP_TRIGGER_LABELS[backup.trigger]}</Badge>
                </div>
                <BackupCounts backup={backup} />
                <BackupDownloadButtons
                  backup={backup}
                  downloadingKey={downloadingKey}
                  onDownload={(item, filename) => {
                    void handleDownload(item, filename);
                  }}
                />
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  );
}
