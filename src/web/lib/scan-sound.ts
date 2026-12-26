import type { AttendanceRecordOutcome } from "@shared/attendance";
import type { AttendanceStatus } from "@shared/domain";

export type ScanToneKind = "present" | "late" | "rejected";

export const SCAN_SOUND_STORAGE_KEY = "prima_scan_sound_enabled";

interface ToneNote {
  frequency: number;
  startOffsetSec: number;
  durationSec: number;
  type: OscillatorType;
  peakGain: number;
}

const TONE_PATTERNS: Record<ScanToneKind, readonly ToneNote[]> = {
  // Hadir: dua nada naik cerah (D5 -> A5)
  present: [
    { frequency: 587.33, startOffsetSec: 0, durationSec: 0.09, type: "sine", peakGain: 0.18 },
    { frequency: 880, startOffsetSec: 0.1, durationSec: 0.15, type: "sine", peakGain: 0.2 },
  ],
  // Terlambat: dua nada peringatan sedang menurun (A4 -> F4)
  late: [
    { frequency: 440, startOffsetSec: 0, durationSec: 0.11, type: "triangle", peakGain: 0.2 },
    { frequency: 349.23, startOffsetSec: 0.13, durationSec: 0.17, type: "triangle", peakGain: 0.2 },
  ],
  // Ditolak / Sudah tercatat: dua ketuk rendah tegas (A3 -> E3)
  rejected: [
    { frequency: 220, startOffsetSec: 0, durationSec: 0.11, type: "sawtooth", peakGain: 0.13 },
    {
      frequency: 164.81,
      startOffsetSec: 0.13,
      durationSec: 0.19,
      type: "sawtooth",
      peakGain: 0.14,
    },
  ],
};

const VIBRATION_PATTERNS: Record<ScanToneKind, number | number[]> = {
  present: 35,
  late: [45, 40, 45],
  rejected: [85, 50, 85],
};

/**
 * D-36: `already_recorded` memakai nada Ditolak agar guru piket segera menyadari
 * pemindaian ulang atau penolakan tanpa melihat layar terus-menerus.
 */
export function resolveScanTone(params: {
  outcome?: AttendanceRecordOutcome;
  status?: AttendanceStatus;
}): ScanToneKind {
  if (params.outcome === "already_recorded") {
    return "rejected";
  }
  if (params.outcome === "recorded") {
    if (params.status === "present") {
      return "present";
    }
    if (params.status === "late") {
      return "late";
    }
  }
  return "rejected";
}

export function readScanSoundEnabled(): boolean {
  if (typeof window === "undefined") {
    return true;
  }
  try {
    const stored = window.localStorage.getItem(SCAN_SOUND_STORAGE_KEY);
    if (stored === null) {
      return true;
    }
    return stored !== "false";
  } catch {
    return true;
  }
}

export function writeScanSoundEnabled(enabled: boolean): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(SCAN_SOUND_STORAGE_KEY, enabled ? "true" : "false");
  } catch {
    // Abaikan bila localStorage dibatasi mode privat browser
  }
}

let sharedAudioContext: AudioContext | null = null;

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === "undefined") {
    return null;
  }
  if (sharedAudioContext && sharedAudioContext.state !== "closed") {
    return sharedAudioContext;
  }

  const AudioCtx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

  if (!AudioCtx) {
    return null;
  }

  try {
    sharedAudioContext = new AudioCtx();
    return sharedAudioContext;
  } catch {
    return null;
  }
}

function triggerHapticFeedback(kind: ScanToneKind): void {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") {
    return;
  }
  try {
    navigator.vibrate(VIBRATION_PATTERNS[kind]);
  } catch {
    // Abaikan bila perangkat menolak getaran
  }
}

export function playScanTone(kind: ScanToneKind, enabled = true): void {
  if (!enabled) {
    return;
  }

  triggerHapticFeedback(kind);

  const ctx = getOrCreateAudioContext();
  if (!ctx) {
    return;
  }

  const scheduleNotes = () => {
    const now = ctx.currentTime;
    const notes = TONE_PATTERNS[kind];

    for (const note of notes) {
      const oscillator = ctx.createOscillator();
      const gainNode = ctx.createGain();

      oscillator.type = note.type;
      oscillator.frequency.setValueAtTime(note.frequency, now + note.startOffsetSec);

      const startAt = now + note.startOffsetSec;
      const endAt = startAt + note.durationSec;

      gainNode.gain.setValueAtTime(0.0001, startAt);
      gainNode.gain.exponentialRampToValueAtTime(note.peakGain, startAt + 0.012);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, endAt);

      oscillator.connect(gainNode);
      gainNode.connect(ctx.destination);

      oscillator.start(startAt);
      oscillator.stop(endAt + 0.015);
    }
  };

  try {
    if (ctx.state === "suspended") {
      void ctx
        .resume()
        .then(() => {
          scheduleNotes();
        })
        .catch(() => {
          // Abaikan bila browser memblokir autoplay sebelum interaksi pengguna
        });
      return;
    }
    scheduleNotes();
  } catch {
    // Aman bila AudioContext gagal pada perangkat tertentu
  }
}
