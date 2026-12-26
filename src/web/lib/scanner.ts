export const SCAN_COOLDOWN_MS = 3_000;
const NISN_QR_PATTERN = /^\d{10}$/;

export type ParsedQrPayload =
  | {
      valid: true;
      nisn: string;
    }
  | {
      valid: false;
      rawValue: string;
      message: string;
    };

/**
 * D-06: Kode QR siswa hanya memuat string NISN tepat 10 digit angka.
 */
export function parseScannedQrPayload(rawValue: string): ParsedQrPayload {
  const cleaned = rawValue.trim();
  if (cleaned.length === 0) {
    return {
      valid: false,
      rawValue: "",
      message: "Kode QR kosong dan tidak memuat NISN.",
    };
  }

  if (!NISN_QR_PATTERN.test(cleaned)) {
    return {
      valid: false,
      rawValue: cleaned,
      message: "Kode QR harus memuat tepat 10 digit angka NISN siswa.",
    };
  }

  return {
    valid: true,
    nisn: cleaned,
  };
}

export interface NisnCooldownTracker {
  tryAcquire: (nisn: string, nowMs?: number) => boolean;
  isCoolingDown: (nisn: string, nowMs?: number) => boolean;
  release: (nisn: string) => void;
  clear: () => void;
}

/**
 * D-36: Jeda pengabaian 3 detik per NISN di sisi klien agar kartu QR di depan kamera
 * tidak memicu pengiriman beruntun. Bila pengiriman gagal karena jaringan putus,
 * `release(nisn)` membuka kembali NISN agar dapat langsung dicoba ulang.
 */
export function createNisnCooldownTracker(cooldownMs = SCAN_COOLDOWN_MS): NisnCooldownTracker {
  const seenAtByNisn = new Map<string, number>();

  function pruneExpired(nowMs: number): void {
    for (const [key, recordedAt] of seenAtByNisn.entries()) {
      if (nowMs - recordedAt >= cooldownMs) {
        seenAtByNisn.delete(key);
      }
    }
  }

  function isCoolingDown(nisn: string, nowMs = Date.now()): boolean {
    const key = nisn.trim();
    const lastAt = seenAtByNisn.get(key);
    if (lastAt === undefined) {
      return false;
    }
    if (nowMs - lastAt >= cooldownMs) {
      seenAtByNisn.delete(key);
      return false;
    }
    return true;
  }

  function tryAcquire(nisn: string, nowMs = Date.now()): boolean {
    const key = nisn.trim();
    if (!key) {
      return false;
    }
    pruneExpired(nowMs);
    const lastAt = seenAtByNisn.get(key);
    if (lastAt !== undefined && nowMs - lastAt < cooldownMs) {
      return false;
    }
    seenAtByNisn.set(key, nowMs);
    return true;
  }

  function release(nisn: string): void {
    seenAtByNisn.delete(nisn.trim());
  }

  function clear(): void {
    seenAtByNisn.clear();
  }

  return {
    tryAcquire,
    isCoolingDown,
    release,
    clear,
  };
}

export type CameraErrorCode =
  | "INSECURE_CONTEXT"
  | "UNSUPPORTED_MEDIA"
  | "PERMISSION_DENIED"
  | "DEVICE_NOT_FOUND"
  | "DEVICE_IN_USE"
  | "DETECTOR_LOAD_FAILED"
  | "UNKNOWN";

export interface CameraErrorInfo {
  code: CameraErrorCode;
  title: string;
  recoveryHint: string;
}

const CAMERA_ERROR_MESSAGES: Record<CameraErrorCode, Omit<CameraErrorInfo, "code">> = {
  INSECURE_CONTEXT: {
    title: "Koneksi halaman belum aman untuk akses kamera",
    recoveryHint:
      "Buka aplikasi melalui alamat HTTPS resmi sekolah (atau localhost saat pengembangan), atau gunakan formulir Catat Manual NISN.",
  },
  UNSUPPORTED_MEDIA: {
    title: "Browser ini tidak mendukung pemindaian kamera",
    recoveryHint:
      "Gunakan Chrome, Edge, Firefox, atau Safari versi terbaru, atau catat kehadiran lewat formulir Catat Manual NISN.",
  },
  PERMISSION_DENIED: {
    title: "Izin akses kamera ditolak",
    recoveryHint:
      "Buka pengaturan izin situs pada bilah alamat browser, ubah izin Kamera menjadi Izinkan, lalu tekan Mulai kamera kembali.",
  },
  DEVICE_NOT_FOUND: {
    title: "Perangkat kamera tidak ditemukan",
    recoveryHint:
      "Pastikan kamera terpasang dan aktif pada perangkat ini, atau gunakan formulir Catat Manual NISN.",
  },
  DEVICE_IN_USE: {
    title: "Kamera sedang dipakai aplikasi lain",
    recoveryHint:
      "Tutup aplikasi rapat video, kamera, atau tab lain yang sedang memakai kamera, lalu tekan Mulai kamera kembali.",
  },
  DETECTOR_LOAD_FAILED: {
    title: "Modul pembaca kode QR gagal dimuat",
    recoveryHint:
      "Periksa sambungan internet perangkat lalu coba mulai ulang kamera, atau gunakan formulir Catat Manual NISN.",
  },
  UNKNOWN: {
    title: "Kamera tidak dapat dijalankan",
    recoveryHint:
      "Coba tekan Mulai kamera kembali atau pilih kamera lain. Bila masih terkendala, gunakan formulir Catat Manual NISN.",
  },
};

export function buildCameraErrorInfo(code: CameraErrorCode): CameraErrorInfo {
  return {
    code,
    ...CAMERA_ERROR_MESSAGES[code],
  };
}

export function inspectCameraEnvironment(env?: {
  isSecureContext?: boolean;
  hasGetUserMedia?: boolean;
}): CameraErrorInfo | null {
  const isSecure =
    env?.isSecureContext ?? (typeof window !== "undefined" ? window.isSecureContext : false);
  if (!isSecure) {
    return buildCameraErrorInfo("INSECURE_CONTEXT");
  }

  const hasMedia =
    env?.hasGetUserMedia ??
    Boolean(
      typeof navigator !== "undefined" &&
        navigator.mediaDevices &&
        typeof navigator.mediaDevices.getUserMedia === "function",
    );
  if (!hasMedia) {
    return buildCameraErrorInfo("UNSUPPORTED_MEDIA");
  }

  return null;
}

export function classifyCameraError(error: unknown): CameraErrorInfo {
  const name =
    error && typeof error === "object" && "name" in error && typeof error.name === "string"
      ? error.name
      : "";

  if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
    return buildCameraErrorInfo("PERMISSION_DENIED");
  }

  if (
    name === "NotFoundError" ||
    name === "DevicesNotFoundError" ||
    name === "OverconstrainedError"
  ) {
    return buildCameraErrorInfo("DEVICE_NOT_FOUND");
  }

  if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError") {
    return buildCameraErrorInfo("DEVICE_IN_USE");
  }

  return buildCameraErrorInfo("UNKNOWN");
}

export interface VideoCameraOption {
  deviceId: string;
  label: string;
}

export async function listVideoInputDevices(): Promise<VideoCameraOption[]> {
  if (
    typeof navigator === "undefined" ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.enumerateDevices !== "function"
  ) {
    return [];
  }

  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const cameras: VideoCameraOption[] = [];
    for (const device of devices) {
      if (device.kind !== "videoinput") {
        continue;
      }
      const index = cameras.length + 1;
      const cleanLabel = device.label.trim();
      cameras.push({
        deviceId: device.deviceId,
        label: cleanLabel.length > 0 ? cleanLabel : `Kamera ${index}`,
      });
    }
    return cameras;
  } catch {
    return [];
  }
}

export function releaseMediaStream(
  stream: MediaStream | null,
  videoElement?: HTMLVideoElement | null,
): void {
  if (stream) {
    for (const track of stream.getTracks()) {
      try {
        track.stop();
      } catch {
        // Abaikan bila track sudah berhenti
      }
    }
  }

  if (videoElement) {
    const attached = videoElement.srcObject;
    if (attached && "getTracks" in attached && typeof attached.getTracks === "function") {
      for (const track of attached.getTracks()) {
        try {
          track.stop();
        } catch {
          // Abaikan bila track sudah berhenti
        }
      }
    }
    try {
      videoElement.pause();
    } catch {
      // Abaikan bila video belum pernah diputar
    }
    videoElement.srcObject = null;
  }
}

export interface QrDetectedItem {
  rawValue: string;
}

export interface QrBarcodeDetector {
  detect: (source: HTMLVideoElement) => Promise<QrDetectedItem[]>;
}

let cachedDetectorPromise: Promise<QrBarcodeDetector> | null = null;

/**
 * Memuat `barcode-detector/ponyfill` (ZXing WASM) secara malas hanya ketika kamera dimulai.
 */
export async function loadQrBarcodeDetector(): Promise<QrBarcodeDetector> {
  if (!cachedDetectorPromise) {
    cachedDetectorPromise = import("barcode-detector/ponyfill")
      .then(({ BarcodeDetector }) => new BarcodeDetector({ formats: ["qr_code"] }))
      .catch((error: unknown) => {
        cachedDetectorPromise = null;
        throw error;
      });
  }
  return cachedDetectorPromise;
}
