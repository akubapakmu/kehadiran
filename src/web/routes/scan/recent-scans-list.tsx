import {
  CheckmarkCircle02Icon,
  Clock01Icon,
  Edit02Icon,
  Note01Icon,
  QrCodeIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { ATTENDANCE_STATUS_LABELS, type AttendanceEntryRecord } from "@shared/attendance";
import type { AttendanceSource, AttendanceStatus } from "@shared/domain";
import { useId } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface RecentScansListProps {
  entries: readonly AttendanceEntryRecord[];
  className?: string;
}

function resolveStatusBadgeVariant(
  status: AttendanceStatus,
): "success" | "warning" | "danger" | "default" {
  switch (status) {
    case "present":
      return "success";
    case "late":
      return "warning";
    case "absent":
      return "danger";
    default:
      return "default";
  }
}

function resolveSourceShortLabel(source: AttendanceSource): string {
  switch (source) {
    case "qr_scan":
      return "QR";
    case "manual":
      return "Manual";
    case "correction":
      return "Koreksi";
  }
}

function resolveSourceIcon(source: AttendanceSource) {
  switch (source) {
    case "qr_scan":
      return QrCodeIcon;
    case "manual":
      return Note01Icon;
    case "correction":
      return Edit02Icon;
  }
}

export function RecentScansList({ entries, className }: RecentScansListProps) {
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      className={cn("overflow-hidden rounded-xl border border-border bg-surface", className)}
    >
      <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div className="space-y-0.5">
          <h2 id={headingId} className="text-lg font-semibold tracking-tight text-foreground">
            Pemindaian Terbaru Hari Ini
          </h2>
          <p className="text-xs text-muted-foreground">
            Menampilkan hingga <span className="tabular-nums">20</span> catatan kedatangan terbaru.
          </p>
        </div>
        <Badge variant="default" className="tabular-nums">
          {entries.length} tercatat
        </Badge>
      </div>

      {entries.length === 0 ? (
        <div className="px-5 py-8 text-center">
          <p className="mx-auto max-w-sm text-sm leading-relaxed text-muted-foreground">
            Belum ada kedatangan siswa yang tercatat hari ini. Mulai kamera pemindai QR atau simpan
            lewat formulir Catat Manual NISN untuk memulai pencatatan.
          </p>
        </div>
      ) : (
        <ul className="m-0 list-none divide-y divide-border p-0">
          {entries.map((entry) => {
            const SourceIcon = resolveSourceIcon(entry.source);
            return (
              <li key={entry.id} className="px-5 py-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {entry.studentName}
                    </p>
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                      <span className="font-medium text-foreground/90">
                        Kelas {entry.className}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">NISN {entry.nisn}</span>
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <Badge variant={resolveStatusBadgeVariant(entry.status)}>
                      <HugeiconsIcon
                        icon={entry.status === "late" ? Clock01Icon : CheckmarkCircle02Icon}
                        size={13}
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                      {ATTENDANCE_STATUS_LABELS[entry.status]}
                    </Badge>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1 font-medium">
                        <HugeiconsIcon
                          icon={SourceIcon}
                          size={13}
                          strokeWidth={1.9}
                          aria-hidden="true"
                        />
                        {resolveSourceShortLabel(entry.source)}
                      </span>
                      {entry.arrivalTime && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold tabular-nums text-foreground">
                            {entry.arrivalTime}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {entry.source !== "qr_scan" && entry.reason && (
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                    Alasan: {entry.reason}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
