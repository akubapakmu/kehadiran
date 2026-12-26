import type { AttendanceReportRow, AttendanceReportTotals } from "@shared/reports";

const FLYER_WIDTH = 1080;
const FLYER_BASE_HEIGHT = 1350;
const CLASS_ROW_HEIGHT = 56;

export interface FlyerJpegInput {
  schoolName: string;
  dateKey: string;
  dateLabel: string;
  scopeLabel: string;
  logoDataUrl: string;
  totals: AttendanceReportTotals;
  classRows: AttendanceReportRow[];
}

export interface FlyerCopy {
  schoolName: string;
  title: string;
  dateLabel: string;
  scopeLabel: string;
  statusLines: Array<{ label: string; value: string }>;
  totalArrivalsLine: string;
  unrecordedNote: string;
  classSummaryTitle: string | null;
  classSummaryLines: string[];
  allText: string[];
}

function shouldShowClassSummary(scopeLabel: string, classRows: AttendanceReportRow[]): boolean {
  if (classRows.length === 0) {
    return false;
  }
  if (scopeLabel === "Semua kelas") {
    return true;
  }
  const uniqueClasses = new Set(classRows.map((row) => row.className));
  return uniqueClasses.size > 1;
}

/**
 * Menyusun teks flyer dari angka rekap. Identitas siswa tidak masuk ke masukan ini.
 */
export function buildFlyerCopy(input: FlyerJpegInput): FlyerCopy {
  const statusLines = [
    { label: "Hadir", value: String(input.totals.present) },
    { label: "Terlambat", value: String(input.totals.late) },
    { label: "Izin", value: String(input.totals.excused) },
    { label: "Sakit", value: String(input.totals.sick) },
    { label: "Alfa", value: String(input.totals.absent) },
    { label: "Belum ada catatan", value: String(input.totals.unrecorded) },
  ];
  const totalArrivals = input.totals.present + input.totals.late;
  const showClasses = shouldShowClassSummary(input.scopeLabel, input.classRows);
  const classSummaryLines = showClasses
    ? input.classRows.map(
        (row) =>
          `${row.className}: Hadir ${row.present}, Terlambat ${row.late}, Izin ${row.excused}, Sakit ${row.sick}, Alfa ${row.absent}, Belum ada catatan ${row.unrecorded}`,
      )
    : [];

  const allText = [
    input.schoolName,
    "Rekap kehadiran harian",
    input.dateLabel,
    input.scopeLabel,
    ...statusLines.map((line) => `${line.label} ${line.value}`),
    `Total kedatangan ${totalArrivals}`,
    "Hadir dan Terlambat dijumlahkan sebagai total kedatangan.",
    "Belum ada catatan dibedakan dari Alfa.",
    ...(showClasses ? ["Ringkasan per kelas", ...classSummaryLines] : []),
  ];

  return {
    schoolName: input.schoolName,
    title: "Rekap kehadiran harian",
    dateLabel: input.dateLabel,
    scopeLabel: input.scopeLabel,
    statusLines,
    totalArrivalsLine: `Total kedatangan ${totalArrivals}`,
    unrecordedNote: "Belum ada catatan dibedakan dari Alfa.",
    classSummaryTitle: showClasses ? "Ringkasan per kelas" : null,
    classSummaryLines,
    allText,
  };
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Logo sekolah gagal dimuat."));
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function canvasToJpegBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (output) => {
        if (output) {
          resolve(output);
          return;
        }
        reject(new Error("Flyer JPG gagal dibuat. Coba lagi."));
      },
      "image/jpeg",
      0.92,
    );
  });
}

/**
 * Membuat flyer JPG rekap satu hari. Identitas siswa tidak digambar.
 */
export async function buildFlyerJpegBlob(input: FlyerJpegInput): Promise<Blob> {
  if (typeof document === "undefined") {
    throw new Error("Flyer JPG hanya bisa dibuat di peramban.");
  }

  const copy = buildFlyerCopy(input);
  const extraHeight = copy.classSummaryLines.length * CLASS_ROW_HEIGHT;
  const canvas = document.createElement("canvas");
  canvas.width = FLYER_WIDTH;
  canvas.height = Math.max(FLYER_BASE_HEIGHT, 980 + extraHeight + 160);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Flyer JPG gagal dibuat. Coba peramban lain.");
  }

  const fontFamily = '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif';

  ctx.fillStyle = "#eef3f6";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#14496b";
  ctx.fillRect(0, 0, canvas.width, 220);

  try {
    const logo = await loadImageElement(input.logoDataUrl);
    const maxW = 420;
    const maxH = 96;
    const ratio = Math.min(
      maxW / Math.max(1, logo.naturalWidth || maxW),
      maxH / Math.max(1, logo.naturalHeight || maxH),
    );
    const drawW = (logo.naturalWidth || maxW) * ratio;
    const drawH = (logo.naturalHeight || maxH) * ratio;
    ctx.drawImage(logo, 64, 48, drawW, drawH);
  } catch {
    ctx.fillStyle = "#ffffff";
    ctx.font = `700 36px ${fontFamily}`;
    ctx.fillText(copy.schoolName, 64, 110);
  }

  ctx.fillStyle = "#dbeafe";
  ctx.font = `600 24px ${fontFamily}`;
  ctx.fillText(copy.title, 64, 188);

  ctx.fillStyle = "#102432";
  ctx.font = `700 48px ${fontFamily}`;
  ctx.fillText(copy.dateLabel, 64, 300);

  ctx.fillStyle = "#3d5566";
  ctx.font = `600 28px ${fontFamily}`;
  ctx.fillText(`${copy.schoolName} · ${copy.scopeLabel}`, 64, 348);

  const cardTop = 390;
  const cardGap = 20;
  const cardWidth = (FLYER_WIDTH - 128 - cardGap * 2) / 3;
  const cardHeight = 150;

  copy.statusLines.forEach((line, index) => {
    const col = index % 3;
    const row = Math.floor(index / 3);
    const x = 64 + col * (cardWidth + cardGap);
    const y = cardTop + row * (cardHeight + cardGap);
    drawRoundedRect(ctx, x, y, cardWidth, cardHeight, 16);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.strokeStyle = "#c5d4de";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#3d5566";
    ctx.font = `600 22px ${fontFamily}`;
    ctx.fillText(line.label, x + 24, y + 48);

    ctx.fillStyle = "#102432";
    ctx.font = `700 52px ${fontFamily}`;
    ctx.fillText(line.value, x + 24, y + 112);
  });

  const totalsY = cardTop + 2 * (cardHeight + cardGap) + 24;
  drawRoundedRect(ctx, 64, totalsY, FLYER_WIDTH - 128, 120, 16);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "#c5d4de";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#14496b";
  ctx.font = `700 32px ${fontFamily}`;
  ctx.fillText(copy.totalArrivalsLine, 88, totalsY + 52);
  ctx.fillStyle = "#3d5566";
  ctx.font = `500 22px ${fontFamily}`;
  ctx.fillText("Hadir dan Terlambat dijumlahkan sebagai total kedatangan.", 88, totalsY + 90);

  ctx.fillStyle = "#3d5566";
  ctx.font = `500 22px ${fontFamily}`;
  ctx.fillText(copy.unrecordedNote, 64, totalsY + 156);

  if (copy.classSummaryTitle) {
    let classY = totalsY + 210;
    ctx.fillStyle = "#102432";
    ctx.font = `700 28px ${fontFamily}`;
    ctx.fillText(copy.classSummaryTitle, 64, classY);
    classY += 28;
    ctx.font = `500 22px ${fontFamily}`;
    ctx.fillStyle = "#102432";
    for (const line of copy.classSummaryLines) {
      classY += CLASS_ROW_HEIGHT - 16;
      ctx.fillText(line, 64, classY);
    }
  }

  return canvasToJpegBlob(canvas);
}
