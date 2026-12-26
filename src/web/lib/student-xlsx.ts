import {
  type RawStudentImportRow,
  STUDENT_IMPORT_COLUMNS,
  type StudentImportColumnKey,
} from "@shared/students";

export const STUDENT_IMPORT_SAMPLE_ROWS = [
  {
    nisn: "0091234561",
    nis: "2607001",
    name: "Aisyah Putri Ramadhani",
    className: "7A",
    gender: "P",
    birthDate: "2013-05-14",
    status: "Aktif",
  },
  {
    nisn: "0091234562",
    nis: "2607002",
    name: "Bima Prasetyo",
    className: "7A",
    gender: "L",
    birthDate: "2013-08-21",
    status: "Aktif",
  },
] as const;

const COLUMN_WIDTHS: Record<StudentImportColumnKey, number> = {
  nisn: 16,
  nis: 14,
  name: 30,
  className: 12,
  gender: 16,
  birthDate: 16,
  status: 16,
};

const HEADER_ALIASES: Record<string, StudentImportColumnKey> = {
  nisn: "nisn",
  nis: "nis",
  "nis lokal": "nis",
  "nomor induk": "nis",
  "nama lengkap": "name",
  nama: "name",
  "nama siswa": "name",
  kelas: "className",
  rombel: "className",
  "jenis kelamin": "gender",
  jk: "gender",
  "l/p": "gender",
  gender: "gender",
  "tanggal lahir": "birthDate",
  "tgl lahir": "birthDate",
  "status aktif": "status",
  status: "status",
};

async function loadExcelJs() {
  const mod = await import("exceljs");
  return mod.default ?? mod;
}

function normalizeHeaderLabel(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/\s*\*\s*$/g, "");
}

function formatUtcDateKey(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function extractExcelValueString(rawValue: unknown, formattedText: string): string {
  if (rawValue === null || rawValue === undefined) {
    return "";
  }

  if (typeof rawValue === "string") {
    return rawValue.trim();
  }

  if (rawValue instanceof Date) {
    return Number.isNaN(rawValue.getTime()) ? "" : formatUtcDateKey(rawValue);
  }

  if (typeof rawValue === "number") {
    if (!Number.isFinite(rawValue)) {
      return "";
    }
    const cleanFormatted = formattedText.trim();
    // Pulihkan nol di depan jika sel angka diformat khusus di Excel (mis. 0000000000)
    if (/^\d+$/.test(cleanFormatted) && Number(cleanFormatted) === rawValue) {
      return cleanFormatted;
    }
    // Pulihkan tanggal jika sel angka diformat YYYY-MM-DD di Excel
    if (/^\d{4}-\d{2}-\d{2}$/.test(cleanFormatted)) {
      return cleanFormatted;
    }
    return String(rawValue);
  }

  if (typeof rawValue === "boolean") {
    return rawValue ? "Aktif" : "Nonaktif";
  }

  if (typeof rawValue === "object") {
    const obj = rawValue as Record<string, unknown>;

    if (Array.isArray(obj.richText)) {
      return obj.richText
        .map((segment) => {
          if (segment && typeof segment === "object" && "text" in segment) {
            return String((segment as { text?: unknown }).text ?? "");
          }
          return "";
        })
        .join("")
        .trim();
    }

    if ("result" in obj && obj.result !== undefined) {
      return extractExcelValueString(obj.result, formattedText);
    }

    if ("text" in obj && typeof obj.text === "string") {
      return obj.text.trim();
    }

    if ("error" in obj) {
      return "";
    }
  }

  return formattedText.trim();
}

function toExactArrayBuffer(input: ArrayBuffer | Uint8Array): ArrayBuffer {
  if (input instanceof Uint8Array) {
    const copy = new Uint8Array(input.byteLength);
    copy.set(input);
    return copy.buffer;
  }
  return input.slice(0);
}

/**
 * D-30: Membuat workbook templat impor siswa dengan kolom NISN & NIS berformat teks (`@`)
 * agar aplikasi spreadsheet tidak memotong angka nol di depan.
 */
export async function buildStudentImportTemplateBuffer(): Promise<ArrayBuffer> {
  const ExcelJS = await loadExcelJs();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "PRIMA Absensi";
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet("Data Siswa", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  worksheet.columns = STUDENT_IMPORT_COLUMNS.map((col) => ({
    header: col.header,
    key: col.key,
    width: COLUMN_WIDTHS[col.key],
    style: col.textFormat || col.key === "birthDate" ? { numFmt: "@" } : {},
  }));

  for (const col of STUDENT_IMPORT_COLUMNS) {
    if (col.textFormat || col.key === "birthDate") {
      worksheet.getColumn(col.key).numFmt = "@";
    }
  }

  const headerRow = worksheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FF102432" } };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFEEF3F7" },
  };
  headerRow.commit();

  for (const sample of STUDENT_IMPORT_SAMPLE_ROWS) {
    const added = worksheet.addRow(sample);
    added.getCell("nisn").value = String(sample.nisn);
    added.getCell("nisn").numFmt = "@";
    added.getCell("nis").value = String(sample.nis);
    added.getCell("nis").numFmt = "@";
    added.getCell("birthDate").value = String(sample.birthDate);
    added.getCell("birthDate").numFmt = "@";
    added.commit();
  }

  const rawBuffer = await workbook.xlsx.writeBuffer();
  return toExactArrayBuffer(new Uint8Array(rawBuffer));
}

export async function downloadStudentImportTemplate(academicYear?: string): Promise<void> {
  const buffer = await buildStudentImportTemplateBuffer();
  const yearSlug = (academicYear ?? "aktif").replace(/[^a-zA-Z0-9-]+/g, "-");
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `templat-impor-siswa-${yearSlug}.xlsx`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Mem-parse berkas `.xlsx` menjadi baris mentah siap pratinjau tanpa menghilangkan nol di depan NISN.
 */
export async function parseStudentImportWorkbook(
  input: ArrayBuffer | Uint8Array,
): Promise<RawStudentImportRow[]> {
  const ExcelJS = await loadExcelJs();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(toExactArrayBuffer(input));

  const worksheet = workbook.worksheets.find((sheet) => sheet.rowCount > 0);
  if (!worksheet) {
    throw new Error("Berkas XLSX kosong atau tidak memiliki lembar kerja (worksheet).");
  }

  let headerRowNumber = 0;
  const columnIndexByKey = new Map<StudentImportColumnKey, number>();

  for (let rowIndex = 1; rowIndex <= Math.min(worksheet.rowCount, 10); rowIndex += 1) {
    const candidateRow = worksheet.getRow(rowIndex);
    const candidateMap = new Map<StudentImportColumnKey, number>();

    candidateRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const label = normalizeHeaderLabel(extractExcelValueString(cell.value, cell.text ?? ""));
      const matchedKey = HEADER_ALIASES[label];
      if (matchedKey && !candidateMap.has(matchedKey)) {
        candidateMap.set(matchedKey, colNumber);
      }
    });

    if (candidateMap.size > 0) {
      headerRowNumber = rowIndex;
      for (const [key, colIdx] of candidateMap.entries()) {
        columnIndexByKey.set(key, colIdx);
      }
      break;
    }
  }

  if (headerRowNumber === 0) {
    throw new Error(
      "Baris judul kolom tidak ditemukan. Gunakan templat XLSX resmi yang memuat kolom NISN, Nama Lengkap, Kelas, dan Jenis Kelamin.",
    );
  }

  const missingRequiredHeaders = STUDENT_IMPORT_COLUMNS.filter(
    (col) => col.required && !columnIndexByKey.has(col.key),
  ).map((col) => col.header);

  if (missingRequiredHeaders.length > 0) {
    throw new Error(
      `Kolom wajib belum ditemukan pada berkas XLSX: ${missingRequiredHeaders.join(", ")}.`,
    );
  }

  const readCol = (rowNumber: number, key: StudentImportColumnKey): string => {
    const colNumber = columnIndexByKey.get(key);
    if (!colNumber) {
      return "";
    }
    const cell = worksheet.getRow(rowNumber).getCell(colNumber);
    let safeText = "";
    try {
      safeText = cell.text ?? "";
    } catch {
      safeText = "";
    }
    return extractExcelValueString(cell.value, safeText);
  };

  const rows: RawStudentImportRow[] = [];
  for (let rowNumber = headerRowNumber + 1; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const nisn = readCol(rowNumber, "nisn");
    const nis = readCol(rowNumber, "nis");
    const name = readCol(rowNumber, "name");
    const className = readCol(rowNumber, "className");
    const gender = readCol(rowNumber, "gender");
    const birthDate = readCol(rowNumber, "birthDate");
    const status = readCol(rowNumber, "status");

    const isCompletelyBlank =
      !nisn && !nis && !name && !className && !gender && !birthDate && !status;
    if (isCompletelyBlank) {
      continue;
    }

    rows.push({
      rowNumber,
      nisn,
      nis: nis || undefined,
      name,
      className,
      gender,
      birthDate: birthDate || undefined,
      status: status || undefined,
    });
  }

  if (rows.length === 0) {
    throw new Error("Berkas XLSX belum memuat baris data siswa di bawah baris judul kolom.");
  }

  return rows;
}
