import { NisnSchema } from "@shared/domain";
import type { StudentListResponse, StudentRecord } from "@shared/students";
import { apiClient, readApiErrorMessage } from "@/lib/api";
import { DEFAULT_SQUARE_LOGO_SRC } from "@/lib/brand-assets";

export const QR_CARD_WIDTH_MM = 85.6;
export const QR_CARD_HEIGHT_MM = 54;
export const A4_PORTRAIT_WIDTH_MM = 210;
export const A4_PORTRAIT_HEIGHT_MM = 297;
export const QR_CARDS_PER_A4_PAGE = 8;

const CANVAS_PX_PER_MM = 15;
export const QR_CARD_CANVAS_WIDTH = Math.round(QR_CARD_WIDTH_MM * CANVAS_PX_PER_MM); // 1284 px
export const QR_CARD_CANVAS_HEIGHT = Math.round(QR_CARD_HEIGHT_MM * CANVAS_PX_PER_MM); // 810 px

export interface QrCardSchoolIdentity {
  schoolName: string;
  academicYear: string;
  logoSquareKey: string | null;
}

export interface A4CardSlotMm {
  index: number;
  col: number;
  row: number;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
}

/**
 * D-06: QR siswa hanya memuat string NISN 10 digit murni tanpa PII tambahan.
 */
export function getQrCardPayload(student: Pick<StudentRecord, "nisn">): string {
  return NisnSchema.parse(student.nisn);
}

export function getSchoolAssetUrl(key: string | null | undefined): string | null {
  if (!key) {
    return null;
  }
  const filename = key.startsWith("school-assets/") ? key.slice("school-assets/".length) : key;
  return `/api/assets/school/${encodeURIComponent(filename)}`;
}

/**
 * D-31: Menyusun 8 slot kartu ukuran KTP (85,6 x 54 mm -> 2 kolom x 4 baris) pada lembar A4 portrait.
 */
export function computeA4CardSlots(): A4CardSlotMm[] {
  const cols = 2;
  const rows = 4;
  const colGapMm = 6;
  const rowGapMm = 5.5;
  const totalGridWidth = cols * QR_CARD_WIDTH_MM + (cols - 1) * colGapMm;
  const startX = (A4_PORTRAIT_WIDTH_MM - totalGridWidth) / 2;
  const startY = 23;

  const slots: A4CardSlotMm[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      slots.push({
        index: row * cols + col,
        col,
        row,
        xMm: Number((startX + col * (QR_CARD_WIDTH_MM + colGapMm)).toFixed(2)),
        yMm: Number((startY + row * (QR_CARD_HEIGHT_MM + rowGapMm)).toFixed(2)),
        widthMm: QR_CARD_WIDTH_MM,
        heightMm: QR_CARD_HEIGHT_MM,
      });
    }
  }
  return slots;
}

export function slugifyFilenamePart(raw: string): string {
  return (
    raw
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "siswa"
  );
}

export function buildStudentCardFilename(
  student: Pick<StudentRecord, "nisn" | "name" | "className">,
  ext: "png" | "pdf",
): string {
  const classSlug = slugifyFilenamePart(student.className);
  const nameSlug = slugifyFilenamePart(student.name);
  return `kartu-qr-${classSlug}-${student.nisn}-${nameSlug}.${ext}`;
}

export async function fetchAllActiveStudentsForClass(classId: string): Promise<StudentRecord[]> {
  const collected: StudentRecord[] = [];
  let cursor: string | undefined;

  for (let pageGuard = 0; pageGuard < 50; pageGuard += 1) {
    const response = await apiClient.api.students.$get({
      query: {
        classId,
        active: "active",
        sort: "name",
        dir: "asc",
        limit: "200",
        ...(cursor ? { cursor } : {}),
      },
    });
    if (!response.ok) {
      throw new Error(await readApiErrorMessage(response, "Gagal memuat daftar siswa kelas."));
    }
    const data = (await response.json()) as StudentListResponse;
    collected.push(...data.students);
    if (!data.nextCursor) {
      break;
    }
    cursor = data.nextCursor;
  }

  return collected;
}

async function loadQrCodeLib() {
  const mod = await import("qrcode");
  return mod.default ?? mod;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Gagal memuat gambar."));
    img.src = src;
  });
}

function drawRoundedRectPath(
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

/**
 * Menggambar fallback lambang vektor geometris PRIMA selaras dengan `BrandMark`.
 */
function drawPrimaFallbackEmblem(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  onDarkHeader: boolean,
): void {
  const scale = size / 40;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  drawRoundedRectPath(ctx, 0, 0, 40, 40, 10);
  ctx.fillStyle = onDarkHeader ? "#0f3a56" : "#14496b";
  ctx.fill();
  if (onDarkHeader) {
    ctx.strokeStyle = "rgba(255,255,255,0.28)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // Huruf geometris P dari BrandMark
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(11, 12.5);
  ctx.lineTo(21.25, 12.5);
  ctx.bezierCurveTo(25.2541, 12.5, 28.5, 15.1863, 28.5, 18.5);
  ctx.bezierCurveTo(28.5, 21.8137, 25.2541, 24.5, 21.25, 24.5);
  ctx.lineTo(15.5, 24.5);
  ctx.lineTo(15.5, 29.5);
  ctx.lineTo(11, 29.5);
  ctx.closePath();
  ctx.fill();

  drawRoundedRectPath(ctx, 15.5, 16.2, 5.4, 4.6, 2.2);
  ctx.fillStyle = onDarkHeader ? "#0f3a56" : "#14496b";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(26.5, 27.2, 2.7, 0, Math.PI * 2);
  ctx.fillStyle = "#7dd3fc";
  ctx.fill();

  ctx.restore();
}

async function resolveLogoCanvasDataUrl(
  logoSquareKey: string | null,
  onDarkHeader: boolean,
): Promise<{ image: HTMLImageElement | null; dataUrl: string }> {
  const logoUrl = getSchoolAssetUrl(logoSquareKey) ?? DEFAULT_SQUARE_LOGO_SRC;
  let loadedLogo: HTMLImageElement | null = null;
  try {
    loadedLogo = await loadImageElement(logoUrl);
  } catch {
    if (logoUrl !== DEFAULT_SQUARE_LOGO_SRC) {
      try {
        loadedLogo = await loadImageElement(DEFAULT_SQUARE_LOGO_SRC);
      } catch {
        loadedLogo = null;
      }
    }
  }

  const iconCanvas = document.createElement("canvas");
  iconCanvas.width = 160;
  iconCanvas.height = 160;
  const ctx = iconCanvas.getContext("2d");
  if (!ctx) {
    throw new Error("Konteks Canvas 2D tidak tersedia pada peramban ini.");
  }

  if (loadedLogo) {
    drawRoundedRectPath(ctx, 0, 0, 160, 160, 36);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    const pad = 16;
    const avail = 160 - pad * 2;
    const ratio = Math.min(
      avail / Math.max(1, loadedLogo.naturalWidth || 160),
      avail / Math.max(1, loadedLogo.naturalHeight || 160),
    );
    const drawW = (loadedLogo.naturalWidth || 160) * ratio;
    const drawH = (loadedLogo.naturalHeight || 160) * ratio;
    ctx.drawImage(loadedLogo, (160 - drawW) / 2, (160 - drawH) / 2, drawW, drawH);
  } else {
    drawPrimaFallbackEmblem(ctx, 0, 0, 160, onDarkHeader);
  }

  return {
    image: loadedLogo,
    dataUrl: iconCanvas.toDataURL("image/png"),
  };
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return [""];
  }

  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) {
        break;
      }
    }
  }

  const consumedWords = lines.join(" ").split(/\s+/).filter(Boolean).length;
  const remainingWords = words.slice(consumedWords);
  if (remainingWords.length > 0) {
    let lastLine = remainingWords.join(" ");
    while (lastLine.length > 1 && ctx.measureText(`${lastLine}…`).width > maxWidth) {
      lastLine = lastLine.slice(0, -1).trimEnd();
    }
    if (remainingWords.join(" ") !== lastLine) {
      lastLine = `${lastLine}…`;
    }
    lines.push(lastLine);
  } else if (current) {
    lines.push(current);
  }

  return lines.slice(0, maxLines);
}

async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((output) => {
      if (output) {
        resolve(output);
      } else {
        reject(new Error("Gagal mengekspor gambar PNG dari Canvas."));
      }
    }, "image/png");
  });
  return new Uint8Array(await blob.arrayBuffer());
}

export async function renderStudentQrCardPngBytes(options: {
  student: StudentRecord;
  school: QrCardSchoolIdentity;
  preloadedLogoDataUrl?: string;
}): Promise<Uint8Array> {
  const { student, school } = options;
  const QRCode = await loadQrCodeLib();
  const payload = getQrCardPayload(student);

  const [qrDataUrl, logoAsset] = await Promise.all([
    QRCode.toDataURL(payload, {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 440,
      color: { dark: "#102432", light: "#ffffff" },
    }),
    options.preloadedLogoDataUrl
      ? Promise.resolve({ dataUrl: options.preloadedLogoDataUrl })
      : resolveLogoCanvasDataUrl(school.logoSquareKey, true),
  ]);

  const [qrImage, logoImage] = await Promise.all([
    loadImageElement(qrDataUrl),
    loadImageElement(logoAsset.dataUrl),
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = QR_CARD_CANVAS_WIDTH;
  canvas.height = QR_CARD_CANVAS_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Konteks Canvas 2D tidak tersedia.");
  }

  const fontFamily = '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif';

  // Latar kartu putih bersih dengan sudut membulat KTP
  drawRoundedRectPath(ctx, 0, 0, QR_CARD_CANVAS_WIDTH, QR_CARD_CANVAS_HEIGHT, 36);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.save();
  ctx.clip();

  // Pita header identitas sekolah
  const headerHeight = 198;
  ctx.fillStyle = "#14496b";
  ctx.fillRect(0, 0, QR_CARD_CANVAS_WIDTH, headerHeight);

  // Lambang sekolah / fallback PRIMA
  ctx.drawImage(logoImage, 56, 37, 124, 124);

  ctx.fillStyle = "#dbeafe";
  ctx.font = `600 23px ${fontFamily}`;
  ctx.fillText(`KARTU KEHADIRAN SISWA · TA ${school.academicYear}`, 206, 82);

  ctx.fillStyle = "#ffffff";
  ctx.font = `700 38px ${fontFamily}`;
  const schoolLine = wrapCanvasText(ctx, school.schoolName, QR_CARD_CANVAS_WIDTH - 262, 1)[0] ?? "";
  ctx.fillText(schoolLine, 206, 136);

  // Kolom kiri: Nama siswa, Kelas, NISN (tabular)
  const leftX = 60;
  const leftMaxWidth = 720;

  ctx.fillStyle = "#102432";
  ctx.font = `700 46px ${fontFamily}`;
  const nameLines = wrapCanvasText(ctx, student.name, leftMaxWidth, 2);
  let cursorY = 300;
  for (const line of nameLines) {
    ctx.fillText(line, leftX, cursorY);
    cursorY += 56;
  }

  // Pill Kelas
  const classText = `Kelas ${student.className}`;
  ctx.font = `600 30px ${fontFamily}`;
  const pillWidth = Math.ceil(ctx.measureText(classText).width) + 52;
  const pillY = cursorY + 6;
  drawRoundedRectPath(ctx, leftX, pillY, pillWidth, 58, 29);
  ctx.fillStyle = "#eef3f7";
  ctx.fill();
  ctx.strokeStyle = "#cedbe4";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#14496b";
  ctx.fillText(classText, leftX + 26, pillY + 39);

  // Blok NISN (dan NIS opsional)
  const nisnLabelY = 636;
  ctx.fillStyle = "#465d6e";
  ctx.font = `600 23px ${fontFamily}`;
  ctx.fillText("NISN", leftX, nisnLabelY);

  ctx.fillStyle = "#102432";
  ctx.font = `700 48px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
  ctx.fillText(student.nisn, leftX, nisnLabelY + 54);

  if (student.nis) {
    ctx.fillStyle = "#465d6e";
    ctx.font = `500 25px ${fontFamily}`;
    ctx.fillText(`NIS Lokal: ${student.nis}`, leftX, nisnLabelY + 98);
  }

  // Kolom kanan: Kotak QR tajam
  const qrBoxSize = 408;
  const qrBoxX = QR_CARD_CANVAS_WIDTH - qrBoxSize - 58;
  const qrBoxY = 248;

  drawRoundedRectPath(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 24);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "#cedbe4";
  ctx.lineWidth = 3;
  ctx.stroke();

  const qrPad = 24;
  ctx.drawImage(
    qrImage,
    qrBoxX + qrPad,
    qrBoxY + qrPad,
    qrBoxSize - qrPad * 2,
    qrBoxSize - qrPad * 2,
  );

  ctx.fillStyle = "#465d6e";
  ctx.font = `600 23px ${fontFamily}`;
  const qrCaption = "Pindai QR Kehadiran";
  const captionWidth = ctx.measureText(qrCaption).width;
  ctx.fillText(qrCaption, qrBoxX + (qrBoxSize - captionWidth) / 2, qrBoxY + qrBoxSize + 44);

  ctx.restore();

  // Garis tepi kartu luar
  drawRoundedRectPath(ctx, 2, 2, QR_CARD_CANVAS_WIDTH - 4, QR_CARD_CANVAS_HEIGHT - 4, 34);
  ctx.strokeStyle = "#cedbe4";
  ctx.lineWidth = 4;
  ctx.stroke();

  return canvasToPngBytes(canvas);
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
}

function toArrayBufferCopy(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

/**
 * Mengunduh PNG langsung bila 1 siswa, atau bundel `.zip` (`fflate`) bila lebih dari 1 siswa.
 */
export async function downloadStudentQrPngOrZip(options: {
  students: readonly StudentRecord[];
  school: QrCardSchoolIdentity;
  archiveLabel?: string;
}): Promise<{ count: number; format: "png" | "zip" }> {
  const { students, school } = options;
  if (students.length === 0) {
    throw new Error("Pilih minimal satu siswa untuk membuat kartu QR.");
  }

  const logoAsset = await resolveLogoCanvasDataUrl(school.logoSquareKey, true);

  if (students.length === 1 && students[0]) {
    const single = students[0];
    const pngBytes = await renderStudentQrCardPngBytes({
      student: single,
      school,
      preloadedLogoDataUrl: logoAsset.dataUrl,
    });
    triggerBlobDownload(
      new Blob([toArrayBufferCopy(pngBytes)], { type: "image/png" }),
      buildStudentCardFilename(single, "png"),
    );
    return { count: 1, format: "png" };
  }

  const { zipSync } = await import("fflate");
  const files: Record<string, Uint8Array> = {};
  const usedNames = new Set<string>();

  for (const student of students) {
    const pngBytes = await renderStudentQrCardPngBytes({
      student,
      school,
      preloadedLogoDataUrl: logoAsset.dataUrl,
    });
    let fileName = buildStudentCardFilename(student, "png");
    if (usedNames.has(fileName)) {
      fileName = fileName.replace(/\.png$/, `-${student.id.slice(0, 6)}.png`);
    }
    usedNames.add(fileName);
    files[fileName] = pngBytes;
  }

  const archiveBytes = zipSync(files, { level: 6 });
  const labelSlug = slugifyFilenamePart(options.archiveLabel ?? school.academicYear);
  triggerBlobDownload(
    new Blob([toArrayBufferCopy(archiveBytes)], { type: "application/zip" }),
    `kartu-qr-siswa-${labelSlug}.zip`,
  );

  return { count: students.length, format: "zip" };
}

/**
 * D-31: Membuat lembar cetak PDF A4 portrait berisi 8 kartu ukuran KTP (85,6 x 54 mm)
 * per halaman lengkap dengan garis bantu potong tipis.
 */
export async function downloadStudentQrPdfSheet(options: {
  students: readonly StudentRecord[];
  school: QrCardSchoolIdentity;
  documentLabel?: string;
}): Promise<{ count: number; pageCount: number }> {
  const { students, school } = options;
  if (students.length === 0) {
    throw new Error("Pilih minimal satu siswa untuk membuat lembar cetak PDF kartu QR.");
  }

  const [{ jsPDF }, QRCode, logoAsset] = await Promise.all([
    import("jspdf"),
    loadQrCodeLib(),
    resolveLogoCanvasDataUrl(school.logoSquareKey, true),
  ]);

  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  });

  const slots = computeA4CardSlots();
  const totalPages = Math.ceil(students.length / QR_CARDS_PER_A4_PAGE);

  for (let pageIndex = 0; pageIndex < totalPages; pageIndex += 1) {
    if (pageIndex > 0) {
      pdf.addPage("a4", "portrait");
    }

    // Header informasi lembar cetak di luar bidang potong
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9.5);
    pdf.setTextColor(16, 36, 50);
    pdf.text(`${school.schoolName} — Kartu QR Kehadiran Siswa`, 16.4, 12.5);

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(70, 93, 110);
    pdf.text(
      `Tahun Ajaran ${school.academicYear} · Ukuran standar 85,6 x 54 mm · Halaman ${pageIndex + 1} dari ${totalPages}`,
      16.4,
      17,
    );

    const pageStudents = students.slice(
      pageIndex * QR_CARDS_PER_A4_PAGE,
      (pageIndex + 1) * QR_CARDS_PER_A4_PAGE,
    );

    const qrUrls = await Promise.all(
      pageStudents.map((student) =>
        QRCode.toDataURL(getQrCardPayload(student), {
          errorCorrectionLevel: "M",
          margin: 1,
          width: 360,
          color: { dark: "#102432", light: "#ffffff" },
        }),
      ),
    );

    for (let slotIndex = 0; slotIndex < pageStudents.length; slotIndex += 1) {
      const student = pageStudents[slotIndex];
      const slot = slots[slotIndex];
      const qrDataUrl = qrUrls[slotIndex];
      if (!student || !slot || !qrDataUrl) {
        continue;
      }

      const { xMm: x, yMm: y, widthMm: w, heightMm: h } = slot;

      // Garis bantu potong tipis pada keempat sudut kartu
      pdf.setDrawColor(159, 179, 196);
      pdf.setLineWidth(0.15);
      const tick = 2.2;
      const gap = 0.7;
      // Kiri-atas
      pdf.line(x - gap - tick, y, x - gap, y);
      pdf.line(x, y - gap - tick, x, y - gap);
      // Kanan-atas
      pdf.line(x + w + gap, y, x + w + gap + tick, y);
      pdf.line(x + w, y - gap - tick, x + w, y - gap);
      // Kiri-bawah
      pdf.line(x - gap - tick, y + h, x - gap, y + h);
      pdf.line(x, y + h + gap, x, y + h + gap + tick);
      // Kanan-bawah
      pdf.line(x + w + gap, y + h, x + w + gap + tick, y + h);
      pdf.line(x + w, y + h + gap, x + w, y + h + gap + tick);

      // Pita header biru sekolah (tinggi 13 mm)
      pdf.setFillColor(20, 73, 107);
      pdf.rect(x, y, w, 13, "F");

      // Lambang sekolah
      pdf.addImage(logoAsset.dataUrl, "PNG", x + 3.5, y + 2.2, 8.6, 8.6);

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6);
      pdf.setTextColor(219, 234, 254);
      pdf.text(`KARTU KEHADIRAN SISWA · TA ${school.academicYear}`, x + 14.2, y + 5.4);

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8.8);
      pdf.setTextColor(255, 255, 255);
      const fittedSchool = (pdf.splitTextToSize(school.schoolName, w - 18) as string[])[0] ?? "";
      pdf.text(fittedSchool, x + 14.2, y + 9.8);

      // Badan kartu: Nama, Kelas, NISN
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(10.5);
      pdf.setTextColor(16, 36, 50);
      const wrappedName = (pdf.splitTextToSize(student.name, 47) as string[]).slice(0, 2);
      pdf.text(wrappedName, x + 4, y + 20.5);

      const afterNameY = y + 20.5 + wrappedName.length * 4.5;

      // Pill kelas
      const classLabel = `Kelas ${student.className}`;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      const classBoxWidth = Math.min(44, Math.max(18, pdf.getTextWidth(classLabel) + 6));
      pdf.setFillColor(238, 243, 247);
      pdf.setDrawColor(206, 219, 228);
      pdf.setLineWidth(0.2);
      pdf.roundedRect(x + 4, afterNameY - 1.5, classBoxWidth, 5.8, 2, 2, "FD");
      pdf.setTextColor(20, 73, 107);
      pdf.text(classLabel, x + 7, afterNameY + 2.4);

      // Blok NISN
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6.5);
      pdf.setTextColor(70, 93, 110);
      pdf.text("NISN", x + 4, y + 42.2);

      pdf.setFont("courier", "bold");
      pdf.setFontSize(11.5);
      pdf.setTextColor(16, 36, 50);
      pdf.text(student.nisn, x + 4, y + 47.2);

      if (student.nis) {
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(6.5);
        pdf.setTextColor(70, 93, 110);
        pdf.text(`NIS: ${student.nis}`, x + 4, y + 51.2);
      }

      // Kotak QR di sisi kanan
      const qrBoxSize = 28.5;
      const qrBoxX = x + w - qrBoxSize - 3.8;
      const qrBoxY = y + 16.2;
      pdf.setDrawColor(206, 219, 228);
      pdf.setLineWidth(0.25);
      pdf.roundedRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 1.5, 1.5, "S");
      pdf.addImage(qrDataUrl, "PNG", qrBoxX + 1.4, qrBoxY + 1.4, qrBoxSize - 2.8, qrBoxSize - 2.8);

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(6);
      pdf.setTextColor(70, 93, 110);
      pdf.text("Pindai QR Kehadiran", qrBoxX + qrBoxSize / 2, qrBoxY + qrBoxSize + 3.6, {
        align: "center",
      });

      // Garis tepi kartu ukuran 85,6 x 54 mm
      pdf.setDrawColor(180, 196, 208);
      pdf.setLineWidth(0.25);
      pdf.roundedRect(x, y, w, h, 2.2, 2.2, "S");
    }
  }

  const labelSlug = slugifyFilenamePart(
    options.documentLabel ??
      (students.length === 1 && students[0] ? students[0].name : school.academicYear),
  );
  const fileName =
    students.length === 1 && students[0]
      ? buildStudentCardFilename(students[0], "pdf")
      : `lembar-kartu-qr-${labelSlug}.pdf`;

  const pdfBlob = pdf.output("blob");
  triggerBlobDownload(pdfBlob, fileName);

  return { count: students.length, pageCount: totalPages };
}
