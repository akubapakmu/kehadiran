import {
  AlertCircleIcon,
  Calendar03Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  RefreshIcon,
  VolumeHighIcon,
  VolumeOffIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type {
  AttendanceEntryRecord,
  AttendanceRecordResult,
  AttendanceRejectionCode,
  AttendanceTodayContext,
  ManualAttendanceInput,
} from "@shared/attendance";
import { ATTENDANCE_REJECTION_CODES } from "@shared/attendance";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { apiClient, readApiErrorMessage } from "@/lib/api";
import type { MePayload } from "@/lib/auth";
import {
  playScanTone,
  readScanSoundEnabled,
  resolveScanTone,
  writeScanSoundEnabled,
} from "@/lib/scan-sound";
import { createNisnCooldownTracker, parseScannedQrPayload } from "@/lib/scanner";
import { CameraScannerPanel } from "./scan/camera-scanner-panel";
import { ManualAttendanceForm } from "./scan/manual-attendance-form";
import { RecentScansList } from "./scan/recent-scans-list";
import { ScanResultCard } from "./scan/scan-result-card";
import {
  formatSchoolDateLong,
  type PendingAttendanceSubmission,
  type ScanFeedbackState,
} from "./scan/types";

const SUBMISSION_TIMEOUT_MS = 10_000;
const TODAY_QUERY_KEY = ["attendance", "today"] as const;

class UnconfirmedSaveError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnconfirmedSaveError";
  }
}

function isKnownRejectionCode(raw: unknown): raw is AttendanceRejectionCode {
  return typeof raw === "string" && (ATTENDANCE_REJECTION_CODES as readonly string[]).includes(raw);
}

function mergeRecordedEntryIntoTodayCache(
  previous: AttendanceTodayContext | undefined,
  result: AttendanceRecordResult,
): AttendanceTodayContext | undefined {
  if (!previous) {
    return previous;
  }

  if (result.entry.dateKey !== previous.dateKey) {
    return previous;
  }

  const alreadyInRecent = previous.recentEntries.some((item) => item.id === result.entry.id);
  const filteredRecent = previous.recentEntries.filter((item) => item.id !== result.entry.id);
  const nextRecent: AttendanceEntryRecord[] =
    result.outcome === "recorded"
      ? [result.entry, ...filteredRecent].slice(0, 20)
      : alreadyInRecent
        ? previous.recentEntries.map((item) => (item.id === result.entry.id ? result.entry : item))
        : [result.entry, ...filteredRecent].slice(0, 20);

  if (result.outcome !== "recorded") {
    return {
      ...previous,
      recentEntries: nextRecent,
    };
  }

  const addPresent = result.entry.status === "present" ? 1 : 0;
  const addLate = result.entry.status === "late" ? 1 : 0;

  return {
    ...previous,
    counts: {
      present: previous.counts.present + addPresent,
      late: previous.counts.late + addLate,
      totalArrivals: previous.counts.totalArrivals + addPresent + addLate,
    },
    recentEntries: nextRecent,
  };
}

async function withSubmissionTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            new UnconfirmedSaveError(
              "Waktu tunggu koneksi ke server habis sebelum konfirmasi diterima. Tekan Coba lagi untuk mengirim ulang secara aman.",
            ),
          );
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== null) {
      clearTimeout(timer);
    }
  }
}

export function ScanPage(_props: { session: MePayload }) {
  const queryClient = useQueryClient();
  const cooldownRef = useRef(createNisnCooldownTracker());
  const inFlightNisnRef = useRef<string | null>(null);
  const resultCardContainerRef = useRef<HTMLDivElement | null>(null);

  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => readScanSoundEnabled());
  const [feedback, setFeedback] = useState<ScanFeedbackState>({ kind: "idle" });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const todayQuery = useQuery({
    queryKey: TODAY_QUERY_KEY,
    queryFn: async () => {
      const response = await apiClient.api.attendance.today.$get();
      if (!response.ok) {
        throw new Error(
          await readApiErrorMessage(response, "Gagal memuat konteks kehadiran hari ini."),
        );
      }
      return (await response.json()) as AttendanceTodayContext;
    },
    refetchInterval: 45_000,
  });

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    writeScanSoundEnabled(next);
    if (next) {
      playScanTone("present", true);
    }
  };

  const executeAttendanceSubmission = useCallback(
    async (submission: PendingAttendanceSubmission): Promise<boolean> => {
      inFlightNisnRef.current = submission.nisn;
      setIsSubmitting(true);
      setFeedback({ kind: "submitting", submission });

      try {
        const response = await withSubmissionTimeout(
          submission.source === "qr_scan"
            ? apiClient.api.attendance.scans.$post({
                json: { nisn: submission.nisn },
              })
            : apiClient.api.attendance.manual.$post({
                json: { nisn: submission.nisn, reason: submission.reason },
              }),
          SUBMISSION_TIMEOUT_MS,
        );

        if (response.status >= 500) {
          throw new UnconfirmedSaveError(
            "Server belum dapat mengonfirmasi hasil penyimpanan (gangguan layanan sementara). Tekan Coba lagi untuk memastikan catatan tersimpan.",
          );
        }

        if (!response.ok) {
          let rejectionCode: AttendanceRejectionCode = "INVALID_NISN";
          let message = "Pencatatan kehadiran ditolak oleh server.";
          try {
            const errBody = (await response.json()) as { code?: unknown; message?: unknown };
            if (isKnownRejectionCode(errBody.code)) {
              rejectionCode = errBody.code;
            }
            if (typeof errBody.message === "string" && errBody.message.trim().length > 0) {
              message = errBody.message;
            }
          } catch {
            // Gunakan fallback pesan penolakan
          }

          playScanTone("rejected", soundEnabledRef.current);
          setFeedback({
            kind: "rejected",
            code: rejectionCode,
            rawValue: submission.nisn,
            message,
            source: submission.source,
          });
          return false;
        }

        const result = (await response.json()) as AttendanceRecordResult;
        const tone = resolveScanTone({
          outcome: result.outcome,
          status: result.entry.status,
        });
        playScanTone(tone, soundEnabledRef.current);

        queryClient.setQueryData<AttendanceTodayContext>(TODAY_QUERY_KEY, (prev) =>
          mergeRecordedEntryIntoTodayCache(prev, result),
        );
        void queryClient.invalidateQueries({ queryKey: TODAY_QUERY_KEY });

        if (result.outcome === "already_recorded") {
          setFeedback({ kind: "already_recorded", entry: result.entry });
        } else {
          setFeedback({ kind: "recorded", entry: result.entry });
        }

        return true;
      } catch (error) {
        // Buka cooldown untuk NISN ini agar tombol Coba lagi atau pindai ulang dapat langsung jalan
        cooldownRef.current.release(submission.nisn);

        const detail =
          error instanceof UnconfirmedSaveError
            ? error.message
            : "Sambungan jaringan terputus saat mengirim data ke server. Tekan Coba lagi untuk mengirim ulang tanpa risiko catatan ganda.";

        playScanTone("rejected", soundEnabledRef.current);
        setFeedback({
          kind: "unconfirmed_network",
          submission,
          detail,
        });
        return false;
      } finally {
        inFlightNisnRef.current = null;
        setIsSubmitting(false);
      }
    },
    [queryClient],
  );

  const handleQrDetected = useCallback(
    (rawValue: string) => {
      const parsed = parseScannedQrPayload(rawValue);
      if (!parsed.valid) {
        // Hindari membanjiri suara bila QR non-NISN yang sama terus berada di depan kamera
        const syntheticKey = `invalid:${parsed.rawValue.slice(0, 40)}`;
        if (!cooldownRef.current.tryAcquire(syntheticKey)) {
          return;
        }
        playScanTone("rejected", soundEnabledRef.current);
        setFeedback({
          kind: "rejected",
          code: "INVALID_QR_PAYLOAD",
          rawValue: parsed.rawValue,
          message: parsed.message,
          source: "qr_scan",
        });
        return;
      }

      if (inFlightNisnRef.current === parsed.nisn) {
        return;
      }

      if (!cooldownRef.current.tryAcquire(parsed.nisn)) {
        return;
      }

      void executeAttendanceSubmission({
        source: "qr_scan",
        nisn: parsed.nisn,
      });
    },
    [executeAttendanceSubmission],
  );

  const handleManualSubmit = useCallback(
    async (values: ManualAttendanceInput): Promise<boolean> => {
      const ok = await executeAttendanceSubmission({
        source: "manual",
        nisn: values.nisn,
        reason: values.reason,
      });
      resultCardContainerRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
      return ok;
    },
    [executeAttendanceSubmission],
  );

  const handleRetrySubmission = useCallback(
    (submission: PendingAttendanceSubmission) => {
      void executeAttendanceSubmission(submission);
    },
    [executeAttendanceSubmission],
  );

  if (todayQuery.isPending) {
    return (
      <div className="space-y-6">
        <div className="space-y-2 border-b border-border pb-5">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-5 w-80 max-w-full" />
        </div>
        <Skeleton className="h-20 w-full rounded-xl" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Skeleton className="h-96 w-full rounded-xl" />
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  if (todayQuery.isError) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Pindai QR</h1>
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-rose-700/30 bg-rose-50 p-5 text-rose-950 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <HugeiconsIcon
              icon={AlertCircleIcon}
              size={20}
              strokeWidth={2}
              aria-hidden="true"
              className="mt-0.5 shrink-0"
            />
            <div className="space-y-0.5">
              <p className="text-sm font-semibold">Konteks kehadiran hari ini gagal dimuat</p>
              <p className="text-sm text-rose-900">{todayQuery.error.message}</p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={() => void todayQuery.refetch()}
          >
            <HugeiconsIcon icon={RefreshIcon} size={16} strokeWidth={2} aria-hidden="true" />
            Muat ulang
          </Button>
        </div>
      </div>
    );
  }

  const today = todayQuery.data;
  const formattedDate = formatSchoolDateLong(today.dateKey, today.weekday);
  const recordingDisabled = !today.isSchoolDay;

  return (
    <div className="space-y-6">
      <header className="space-y-4 border-b border-border pb-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Pindai QR
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              <span className="font-medium text-foreground">{formattedDate}</span>
              {" · "}
              Batas tepat waktu{" "}
              <strong className="font-semibold tabular-nums text-foreground">
                {today.lateThresholdTime.replace(":", ".")}
              </strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="lg"
              aria-pressed={soundEnabled}
              onClick={handleToggleSound}
            >
              <HugeiconsIcon
                icon={soundEnabled ? VolumeHighIcon : VolumeOffIcon}
                size={18}
                strokeWidth={1.9}
                aria-hidden="true"
              />
              {soundEnabled ? "Suara aktif" : "Suara nonaktif"}
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="lg"
              aria-label="Segarkan data kehadiran hari ini"
              disabled={todayQuery.isFetching}
              onClick={() => void todayQuery.refetch()}
            >
              <HugeiconsIcon icon={RefreshIcon} size={17} strokeWidth={1.9} aria-hidden="true" />
              Segarkan
            </Button>
          </div>
        </div>

        <dl className="m-0 grid grid-cols-3 divide-x divide-border overflow-hidden rounded-xl border border-border bg-surface">
          <div className="px-4 py-3 sm:px-5 sm:py-3.5">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <HugeiconsIcon
                icon={CheckmarkCircle02Icon}
                size={14}
                strokeWidth={2}
                aria-hidden="true"
                className="text-emerald-700"
              />
              Hadir
            </dt>
            <dd className="m-0 mt-1 text-xl font-bold tabular-nums text-foreground sm:text-2xl">
              {today.counts.present}
            </dd>
          </div>

          <div className="px-4 py-3 sm:px-5 sm:py-3.5">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <HugeiconsIcon
                icon={Clock01Icon}
                size={14}
                strokeWidth={2}
                aria-hidden="true"
                className="text-amber-700"
              />
              Terlambat
            </dt>
            <dd className="m-0 mt-1 text-xl font-bold tabular-nums text-foreground sm:text-2xl">
              {today.counts.late}
            </dd>
          </div>

          <div className="px-4 py-3 sm:px-5 sm:py-3.5">
            <dt className="text-xs font-medium text-muted-foreground">Total datang</dt>
            <dd className="m-0 mt-1 text-xl font-bold tabular-nums text-foreground sm:text-2xl">
              {today.counts.totalArrivals}
            </dd>
          </div>
        </dl>
      </header>

      {recordingDisabled && (
        <div
          role="status"
          className="overflow-hidden rounded-xl border border-amber-700/35 bg-amber-50 text-amber-950"
        >
          <img
            src="/illustrations/holiday.png"
            alt="Halaman sekolah yang sepi dengan gerbang tertutup."
            className="h-36 w-full object-cover sm:h-44"
          />
          <div className="flex items-start gap-3 px-5 py-4">
            <HugeiconsIcon
              icon={Calendar03Icon}
              size={20}
              strokeWidth={2}
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-amber-900"
            />
            <div className="space-y-1">
              <p className="text-sm font-semibold">
                {today.closedReasonType === "holiday"
                  ? `Hari libur sekolah${today.holidayName ? `: ${today.holidayName}` : ""}`
                  : "Di luar jadwal hari efektif sekolah"}
              </p>
              <p className="text-sm leading-relaxed text-amber-900">
                {today.closedReasonMessage ??
                  "Pencatatan ditutup karena hari ini bukan hari sekolah. Kembali pada hari efektif berikutnya."}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:items-start">
        <div ref={resultCardContainerRef} className="scroll-mt-6 lg:col-start-2 lg:row-start-1">
          <ScanResultCard
            feedback={feedback}
            isRetrying={isSubmitting}
            onRetry={handleRetrySubmission}
          />
        </div>

        <CameraScannerPanel
          disabled={recordingDisabled}
          disabledReason={today.closedReasonMessage}
          onQrDetected={handleQrDetected}
          className="lg:col-start-1 lg:row-span-2 lg:row-start-1"
        />

        <ManualAttendanceForm
          disabled={recordingDisabled}
          isSubmitting={isSubmitting}
          onSubmitManual={handleManualSubmit}
          className="lg:col-start-1 lg:row-start-3"
        />

        <RecentScansList
          entries={today.recentEntries}
          className="lg:col-start-2 lg:row-span-2 lg:row-start-2"
        />
      </div>
    </div>
  );
}
