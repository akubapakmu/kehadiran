import {
  AlertCircleIcon,
  Camera01Icon,
  CameraOff01Icon,
  QrCodeIcon,
  RefreshIcon,
  StopIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  buildCameraErrorInfo,
  type CameraErrorInfo,
  classifyCameraError,
  inspectCameraEnvironment,
  listVideoInputDevices,
  loadQrBarcodeDetector,
  type QrBarcodeDetector,
  releaseMediaStream,
  type VideoCameraOption,
} from "@/lib/scanner";
import { cn } from "@/lib/utils";

interface CameraScannerPanelProps {
  disabled: boolean;
  disabledReason?: string | null;
  onQrDetected: (rawValue: string) => void;
  className?: string;
}

type CameraLifecycleState = "idle" | "starting" | "active" | "error";

const DETECT_INTERVAL_MS = 170;

export function CameraScannerPanel({
  disabled,
  disabledReason,
  onQrDetected,
  className,
}: CameraScannerPanelProps) {
  const baseId = useId();
  const headingId = `${baseId}-camera-heading`;
  const selectId = `${baseId}-camera-select`;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const loopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeRunIdRef = useRef(0);
  const onQrDetectedRef = useRef(onQrDetected);
  onQrDetectedRef.current = onQrDetected;

  const [cameraState, setCameraState] = useState<CameraLifecycleState>("idle");
  const [cameraError, setCameraError] = useState<CameraErrorInfo | null>(null);
  const [cameras, setCameras] = useState<VideoCameraOption[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");

  const stopCamera = useCallback(() => {
    activeRunIdRef.current += 1;
    if (loopTimerRef.current !== null) {
      clearTimeout(loopTimerRef.current);
      loopTimerRef.current = null;
    }
    releaseMediaStream(streamRef.current, videoRef.current);
    streamRef.current = null;
    setCameraState("idle");
  }, []);

  const startCamera = useCallback(
    async (preferredDeviceId?: string) => {
      if (disabled) {
        return;
      }

      // Pastikan stream lama dilepas sepenuhnya sebelum membuka kamera baru
      activeRunIdRef.current += 1;
      const runId = activeRunIdRef.current;

      if (loopTimerRef.current !== null) {
        clearTimeout(loopTimerRef.current);
        loopTimerRef.current = null;
      }
      releaseMediaStream(streamRef.current, videoRef.current);
      streamRef.current = null;

      const envIssue = inspectCameraEnvironment();
      if (envIssue) {
        setCameraError(envIssue);
        setCameraState("error");
        return;
      }

      setCameraError(null);
      setCameraState("starting");

      let detector: QrBarcodeDetector;
      try {
        detector = await loadQrBarcodeDetector();
      } catch {
        if (activeRunIdRef.current !== runId) {
          return;
        }
        setCameraError(buildCameraErrorInfo("DETECTOR_LOAD_FAILED"));
        setCameraState("error");
        return;
      }

      if (activeRunIdRef.current !== runId) {
        return;
      }

      const targetDeviceId = (preferredDeviceId ?? selectedDeviceId).trim();
      const videoConstraints: MediaTrackConstraints = targetDeviceId
        ? {
            deviceId: { exact: targetDeviceId },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          }
        : {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          };

      let mediaStream: MediaStream;
      try {
        mediaStream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: videoConstraints,
        });
      } catch (error) {
        if (activeRunIdRef.current !== runId) {
          return;
        }
        setCameraError(classifyCameraError(error));
        setCameraState("error");
        return;
      }

      if (activeRunIdRef.current !== runId) {
        releaseMediaStream(mediaStream, null);
        return;
      }

      streamRef.current = mediaStream;
      const videoElement = videoRef.current;
      if (!videoElement) {
        releaseMediaStream(mediaStream, null);
        streamRef.current = null;
        return;
      }

      videoElement.srcObject = mediaStream;
      try {
        await videoElement.play();
      } catch (playError) {
        if (activeRunIdRef.current !== runId) {
          releaseMediaStream(mediaStream, videoElement);
          return;
        }
        releaseMediaStream(mediaStream, videoElement);
        streamRef.current = null;
        setCameraError(classifyCameraError(playError));
        setCameraState("error");
        return;
      }

      const availableCameras = await listVideoInputDevices();
      if (activeRunIdRef.current !== runId) {
        releaseMediaStream(mediaStream, videoElement);
        return;
      }
      setCameras(availableCameras);

      const activeTrackSettings = mediaStream.getVideoTracks()[0]?.getSettings();
      if (activeTrackSettings?.deviceId) {
        setSelectedDeviceId(activeTrackSettings.deviceId);
      }

      setCameraState("active");

      const runDetectionTick = async () => {
        if (activeRunIdRef.current !== runId) {
          return;
        }

        const currentVideo = videoRef.current;
        if (
          currentVideo &&
          currentVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
          currentVideo.videoWidth > 0 &&
          !currentVideo.paused
        ) {
          try {
            const barcodes = await detector.detect(currentVideo);
            if (activeRunIdRef.current !== runId) {
              return;
            }
            for (const barcode of barcodes) {
              if (typeof barcode.rawValue === "string" && barcode.rawValue.length > 0) {
                onQrDetectedRef.current(barcode.rawValue);
                break;
              }
            }
          } catch {
            // Abaikan kegagalan baca satu frame video dan lanjutkan frame berikutnya
          }
        }

        if (activeRunIdRef.current === runId) {
          loopTimerRef.current = setTimeout(() => {
            void runDetectionTick();
          }, DETECT_INTERVAL_MS);
        }
      };

      loopTimerRef.current = setTimeout(() => {
        void runDetectionTick();
      }, DETECT_INTERVAL_MS);
    },
    [disabled, selectedDeviceId],
  );

  // Lepaskan kamera otomatis saat hari ditutup (libur / luar hari efektif)
  useEffect(() => {
    if (disabled && (cameraState === "active" || cameraState === "starting")) {
      stopCamera();
    }
  }, [disabled, cameraState, stopCamera]);

  // Wajib melepas seluruh track MediaStream saat tab disembunyikan atau halaman di-unmount
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        stopCamera();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      stopCamera();
    };
  }, [stopCamera]);

  const isRunning = cameraState === "active" || cameraState === "starting";

  return (
    <section
      aria-labelledby={headingId}
      className={cn("overflow-hidden rounded-xl border border-border bg-surface", className)}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
        <div className="space-y-0.5">
          <h2 id={headingId} className="text-lg font-semibold tracking-tight text-foreground">
            Kamera pemindai QR
          </h2>
          <p className="text-sm text-muted-foreground">
            Arahkan kartu QR siswa (NISN 10 digit) ke tengah bingkai kamera.
          </p>
        </div>
      </div>

      <div className="relative aspect-[4/3] w-full overflow-hidden border-y border-border bg-foreground">
        <video
          ref={videoRef}
          playsInline
          muted
          aria-label="Pratinjau kamera pemindai QR siswa"
          className={cn(
            "h-full w-full object-cover transition-opacity duration-200",
            cameraState === "active" ? "opacity-100" : "opacity-0",
          )}
        />

        {cameraState === "active" && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center p-6"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 220 220"
              className="size-48 max-h-full max-w-full text-primary-foreground/90 sm:size-56"
              fill="none"
            >
              <path
                d="M16 56V24C16 19.5817 19.5817 16 24 16H56"
                stroke="currentColor"
                strokeWidth="4"
                strokeLinecap="round"
              />
              <path
                d="M164 16H196C200.418 16 204 19.5817 204 24V56"
                stroke="currentColor"
                strokeWidth="4"
                strokeLinecap="round"
              />
              <path
                d="M16 164V196C16 200.418 19.5817 204 24 204H56"
                stroke="currentColor"
                strokeWidth="4"
                strokeLinecap="round"
              />
              <path
                d="M164 204H196C200.418 204 204 200.418 204 196V164"
                stroke="currentColor"
                strokeWidth="4"
                strokeLinecap="round"
              />
            </svg>
          </div>
        )}

        {cameraState === "idle" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center text-primary-foreground">
            <HugeiconsIcon
              icon={disabled ? CameraOff01Icon : QrCodeIcon}
              size={34}
              strokeWidth={1.8}
              aria-hidden="true"
              className="text-primary-foreground/85"
            />
            <div className="max-w-sm space-y-1">
              <p className="text-base font-semibold">
                {disabled ? "Pemindaian kamera tidak aktif hari ini" : "Kamera belum dijalankan"}
              </p>
              <p className="text-xs leading-relaxed text-primary-foreground/80">
                {disabled
                  ? (disabledReason ??
                    "Pemindaian ditutup karena hari ini bukan hari efektif sekolah.")
                  : "Tekan Mulai kamera untuk memindai kartu QR siswa secara beruntun tanpa menekan tombol per siswa."}
              </p>
            </div>
          </div>
        )}

        {cameraState === "starting" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 px-6 text-center text-primary-foreground">
            <HugeiconsIcon
              icon={Camera01Icon}
              size={32}
              strokeWidth={1.9}
              aria-hidden="true"
              className="animate-pulse text-primary-foreground/90"
            />
            <p className="text-sm font-medium">Menyiapkan kamera dan pembaca kode QR…</p>
          </div>
        )}

        {cameraState === "error" && cameraError && (
          <div
            role="alert"
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 overflow-y-auto px-6 py-5 text-center text-primary-foreground"
          >
            {cameraError.code === "PERMISSION_DENIED" ? (
              <img
                src="/illustrations/camera-denied.png"
                alt="Kamera tertutup di samping kartu kosong tanpa foto."
                className="size-20 rounded-lg bg-surface object-cover"
              />
            ) : (
              <HugeiconsIcon
                icon={AlertCircleIcon}
                size={30}
                strokeWidth={2}
                aria-hidden="true"
                className="shrink-0 text-amber-300"
              />
            )}
            <div className="max-w-md space-y-1.5">
              <p className="text-base font-semibold">{cameraError.title}</p>
              <p className="text-xs leading-relaxed text-primary-foreground/85">
                {cameraError.recoveryHint}
              </p>
            </div>
            {!disabled && (
              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={() => void startCamera()}
              >
                <HugeiconsIcon icon={RefreshIcon} size={16} strokeWidth={2} aria-hidden="true" />
                Coba mulai kamera lagi
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="space-y-3.5 px-5 py-4">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          {!isRunning ? (
            <Button
              type="button"
              size="lg"
              className="w-full sm:w-auto"
              disabled={disabled}
              onClick={() => void startCamera()}
            >
              <HugeiconsIcon icon={Camera01Icon} size={18} strokeWidth={2} aria-hidden="true" />
              Mulai kamera
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="w-full sm:w-auto"
              onClick={stopCamera}
            >
              <HugeiconsIcon icon={StopIcon} size={17} strokeWidth={2} aria-hidden="true" />
              Berhenti
            </Button>
          )}

          {cameraState === "active" && (
            <p className="text-xs text-muted-foreground">
              Kamera aktif · Jeda otomatis <span className="tabular-nums">3</span> detik untuk NISN
              yang sama.
            </p>
          )}
        </div>

        {cameras.length > 1 && (
          <div className="space-y-1.5 border-t border-border pt-3">
            <Label htmlFor={selectId}>Pilih perangkat kamera</Label>
            <select
              id={selectId}
              name="cameraDevice"
              value={selectedDeviceId}
              disabled={disabled || cameraState === "starting"}
              onChange={(event) => {
                const nextId = event.target.value;
                setSelectedDeviceId(nextId);
                if (cameraState === "active" || cameraState === "error") {
                  void startCamera(nextId);
                }
              }}
              className="flex min-h-11 w-full rounded-lg border border-border-strong bg-surface px-3.5 py-2 text-base text-foreground transition-colors focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-70 sm:text-sm"
            >
              {cameras.map((camera) => (
                <option key={camera.deviceId} value={camera.deviceId}>
                  {camera.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    </section>
  );
}
