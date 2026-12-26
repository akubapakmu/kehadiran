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

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isDateKey(value: string): boolean {
  if (!DATE_KEY_PATTERN.test(value)) {
    return false;
  }
  const [yearRaw, monthRaw, dayRaw] = value.split("-");
  const year = Number(yearRaw);
  const month = Number(monthRaw);
  const day = Number(dayRaw);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/**
 * Menyusun label tanggal dari `dateKey` (`YYYY-MM-DD`) tanpa menggeser hari
 * mengikuti zona waktu perangkat. Contoh: 17 Agustus 2026.
 */
export function formatReportDate(dateKey: string): string {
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

export function formatReportPeriod(fromDate: string, toDate: string): string {
  if (fromDate === toDate) {
    return formatReportDate(fromDate);
  }
  return `${formatReportDate(fromDate)} sampai ${formatReportDate(toDate)}`;
}

export function formatCount(value: number): string {
  return value.toLocaleString("id-ID");
}

export function inclusiveDayCount(fromDate: string, toDate: string): number {
  const fromMs = Date.parse(`${fromDate}T00:00:00Z`);
  const toMs = Date.parse(`${toDate}T00:00:00Z`);
  return Math.round((toMs - fromMs) / 86_400_000) + 1;
}

export function todayDateKey(timezone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** Label waktu pembuatan berkas, misalnya 17 Agustus 2026, 10.00. */
export function formatGeneratedAtLabel(timezone: string): string {
  const dateKey = todayDateKey(timezone);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(new Date())
    .replace(":", ".");
  return `${formatReportDate(dateKey)}, ${time}`;
}
