import {
  AlertCircleIcon,
  CancelCircleIcon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  InformationCircleIcon,
  Note01Icon,
  QrCodeIcon,
  RefreshIcon,
  WifiDisconnected01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { ATTENDANCE_SOURCE_LABELS, ATTENDANCE_STATUS_LABELS } from "@shared/attendance";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { PendingAttendanceSubmission, ScanFeedbackState } from "./types";

interface ScanResultCardProps {
  feedback: ScanFeedbackState;
  isRetrying: boolean;
  onRetry: (submission: PendingAttendanceSubmission) => void;
}

export function ScanResultCard({ feedback, isRetrying, onRetry }: ScanResultCardProps) {
  const surfaceClassName = (() => {
    switch (feedback.kind) {
      case "recorded":
        return feedback.entry.status === "late"
          ? "border-amber-700/35 bg-amber-50 text-amber-950"
          : "border-emerald-700/30 bg-emerald-50 text-emerald-950";
      case "already_recorded":
        return "border-border-strong bg-surface-subtle text-foreground";
      case "rejected":
        return "border-rose-700/30 bg-rose-50 text-rose-950";
      case "unconfirmed_network":
        return "border-amber-700/40 bg-amber-50 text-amber-950";
      default:
        return "border-border bg-surface text-foreground";
    }
  })();

  return (
    <section
      aria-label="Hasil pencatatan kehadiran terakhir"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className={cn(
        "rounded-2xl border p-5 shadow-[0_10px_30px_rgba(16,36,50,0.08)] transition-colors sm:p-7",
        surfaceClassName,
      )}
    >
      {feedback.kind === "idle" && (
        <div className="flex items-start gap-3.5">
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-surface-subtle text-primary">
            <HugeiconsIcon icon={QrCodeIcon} size={20} strokeWidth={1.9} aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <h2 className="text-base font-semibold tracking-tight text-foreground">
              Siap menerima pemindaian siswa
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Nama lengkap siswa, kelas, jam kedatangan, dan status akan tampil menonjol di sini
              segera setelah kode QR terbaca atau NISN dicatat manual.
            </p>
          </div>
        </div>
      )}

      {feedback.kind === "submitting" && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="default">
              <HugeiconsIcon icon={Clock01Icon} size={13} strokeWidth={2} aria-hidden="true" />
              Memproses
            </Badge>
            <span className="text-xs font-medium text-muted-foreground">
              {feedback.submission.source === "qr_scan" ? "Pindai QR" : "Manual NISN"}
            </span>
          </div>
          <p className="text-xl font-semibold tracking-tight tabular-nums text-foreground">
            NISN {feedback.submission.nisn}
          </p>
          <p className="text-sm text-muted-foreground">
            Mencocokkan data siswa dan menyimpan jam kedatangan ke server sekolah…
          </p>
        </div>
      )}

      {feedback.kind === "recorded" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant={feedback.entry.status === "late" ? "warning" : "success"}>
              <HugeiconsIcon
                icon={feedback.entry.status === "late" ? Clock01Icon : CheckmarkCircle02Icon}
                size={14}
                strokeWidth={2}
                aria-hidden="true"
              />
              {ATTENDANCE_STATUS_LABELS[feedback.entry.status]}
            </Badge>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 text-xs font-medium",
                feedback.entry.status === "late" ? "text-amber-900" : "text-emerald-900",
              )}
            >
              <HugeiconsIcon
                icon={feedback.entry.source === "manual" ? Note01Icon : QrCodeIcon}
                size={14}
                strokeWidth={1.9}
                aria-hidden="true"
              />
              {ATTENDANCE_SOURCE_LABELS[feedback.entry.source]}
            </span>
          </div>

          <div className="space-y-1">
            <h2 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
              {feedback.entry.studentName}
            </h2>
            <p
              className={cn(
                "text-lg font-semibold",
                feedback.entry.status === "late" ? "text-amber-900" : "text-emerald-900",
              )}
            >
              Kelas {feedback.entry.className}{" "}
              <span className="text-sm font-medium tabular-nums">· NISN {feedback.entry.nisn}</span>
            </p>
          </div>

          <div
            className={cn(
              "flex flex-wrap items-baseline justify-between gap-3 border-t pt-3 text-sm",
              feedback.entry.status === "late" ? "border-amber-700/20" : "border-emerald-700/20",
            )}
          >
            <div>
              <span
                className={feedback.entry.status === "late" ? "text-amber-900" : "text-emerald-900"}
              >
                Jam datang:{" "}
              </span>
              <strong className="text-base font-bold tabular-nums">
                {(feedback.entry.arrivalTime ?? "--:--").replace(":", ".")}
              </strong>
            </div>
            <span
              className={cn(
                "text-xs tabular-nums",
                feedback.entry.status === "late" ? "text-amber-900" : "text-emerald-900",
              )}
            >
              Batas tepat waktu {feedback.entry.lateThresholdTime.replace(":", ".")}
            </span>
          </div>

          {feedback.entry.reason && (
            <p
              className={cn(
                "border-t pt-2.5 text-xs leading-relaxed",
                feedback.entry.status === "late"
                  ? "border-amber-700/20 text-amber-900"
                  : "border-emerald-700/20 text-emerald-900",
              )}
            >
              Alasan manual: <span className="font-medium">{feedback.entry.reason}</span>
            </p>
          )}
        </div>
      )}

      {feedback.kind === "already_recorded" && (
        <div className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="default">
              <HugeiconsIcon
                icon={InformationCircleIcon}
                size={14}
                strokeWidth={2}
                aria-hidden="true"
              />
              Sudah tercatat
            </Badge>
            <Badge variant={feedback.entry.status === "late" ? "warning" : "success"}>
              {ATTENDANCE_STATUS_LABELS[feedback.entry.status]}
            </Badge>
          </div>

          <div className="space-y-1">
            <h2 className="text-4xl font-bold leading-tight tracking-tight text-foreground sm:text-5xl">
              {feedback.entry.studentName}
            </h2>
            <p className="text-lg font-semibold text-foreground/90">
              Kelas {feedback.entry.className}{" "}
              <span className="text-sm font-medium tabular-nums text-muted-foreground">
                · NISN {feedback.entry.nisn}
              </span>
            </p>
          </div>

          <p className="border-t border-border pt-3 text-sm leading-relaxed text-muted-foreground">
            Siswa ini sudah tercatat hari ini pada pukul{" "}
            <strong className="font-semibold tabular-nums text-foreground">
              {(feedback.entry.arrivalTime ?? "--:--").replace(":", ".")}
            </strong>{" "}
            ({ATTENDANCE_STATUS_LABELS[feedback.entry.status]}). Catatan awal dipertahankan tanpa
            perubahan.
          </p>
        </div>
      )}

      {feedback.kind === "rejected" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="danger">
              <HugeiconsIcon icon={CancelCircleIcon} size={14} strokeWidth={2} aria-hidden="true" />
              Ditolak
            </Badge>
            <span className="text-xs font-medium text-rose-900">
              {feedback.source === "qr_scan" ? "Pindai QR" : "Manual NISN"}
            </span>
          </div>

          <div className="space-y-1">
            <h2 className="text-lg font-bold tracking-tight text-rose-950">{feedback.message}</h2>
            {feedback.rawValue.length > 0 && (
              <p className="break-all text-sm font-medium tabular-nums text-rose-900">
                Data terbaca: {feedback.rawValue.slice(0, 64)}
              </p>
            )}
          </div>
        </div>
      )}

      {feedback.kind === "unconfirmed_network" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="warning">
              <HugeiconsIcon
                icon={WifiDisconnected01Icon}
                size={14}
                strokeWidth={2}
                aria-hidden="true"
              />
              Jaringan terputus
            </Badge>
            <span className="text-xs font-medium text-amber-900">
              {feedback.submission.source === "qr_scan" ? "Pindai QR" : "Manual NISN"}
            </span>
          </div>

          <div className="space-y-1">
            <h2 className="text-xl font-bold tracking-tight text-amber-950">
              Hasil simpan belum dikonfirmasi
            </h2>
            <p className="text-base font-semibold tabular-nums text-amber-900">
              NISN {feedback.submission.nisn}
            </p>
            <p className="text-sm leading-relaxed text-amber-900">{feedback.detail}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-amber-700/20 pt-3">
            <Button
              type="button"
              size="lg"
              disabled={isRetrying}
              onClick={() => onRetry(feedback.submission)}
            >
              <HugeiconsIcon icon={RefreshIcon} size={17} strokeWidth={2} aria-hidden="true" />
              {isRetrying ? "Mengirim ulang…" : "Coba lagi"}
            </Button>
            <span className="flex items-center gap-1.5 text-xs text-amber-900">
              <HugeiconsIcon icon={AlertCircleIcon} size={14} strokeWidth={2} aria-hidden="true" />
              Aman dari catatan ganda
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
