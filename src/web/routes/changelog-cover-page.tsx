import { Download01Icon, FileSpreadsheetIcon, PrinterIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { AttendanceEntryRecord } from "@shared/attendance";
import { useEffect } from "react";
import { BrandMark } from "@/components/ui/brand-mark";
import { Button } from "@/components/ui/button";
import { ScanResultCard } from "@/routes/scan/scan-result-card";

const DEMO_ENTRY: AttendanceEntryRecord = {
  id: "demo-entry-1",
  dateKey: "2026-06-04",
  studentId: "demo-student-1",
  nisn: "0091234561",
  studentName: "Aisyah Putri Ramadhani",
  classId: "2026-2027_7a",
  className: "7A",
  academicYear: "2026-2027",
  status: "present",
  arrivalTime: "06:52",
  lateThresholdTime: "07:00",
  source: "qr_scan",
  reason: null,
  recordedAt: "2026-06-04T06:52:00+07:00",
  recordedBy: "demo-staff-1",
  recordedByName: "Rina Kusuma, S.Pd.",
  updatedAt: "2026-06-04T06:52:00+07:00",
  updatedBy: "demo-staff-1",
};

const RECAP_ROWS = [
  { className: "7A", present: 18, late: 3 },
  { className: "7B", present: 16, late: 2 },
] as const;

const RECAP_TOTALS = {
  present: 34,
  late: 5,
} as const;

function useCoverDocument(title: string) {
  useEffect(() => {
    document.title = title;
    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex";
    document.head.appendChild(robots);
    return () => {
      robots.remove();
    };
  }, [title]);
}

export function ChangelogCoverPage() {
  useCoverDocument("Sampul catatan rilis PRIMA Absensi");

  return (
    <div className="flex min-h-dvh items-start justify-start bg-background">
      <div
        data-og-frame
        className="relative h-[630px] w-[1200px] overflow-hidden bg-[#e4edf2] text-foreground"
      >
        <div className="absolute left-[80px] top-[80px] h-[620px] w-[980px] overflow-hidden rounded-t-2xl border border-border bg-surface shadow-[0_16px_40px_rgba(16,36,50,0.12)]">
          <div className="grid h-full grid-cols-[15.5rem_minmax(0,1fr)]">
            <aside className="flex flex-col bg-primary text-primary-foreground">
              <div className="border-b border-white/15 px-4 py-4">
                <BrandMark schoolName="SMP Negeri 1 Dawe Kudus" tone="on-primary" />
              </div>
              <nav className="flex-1 px-3 py-4">
                <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm font-medium">
                  <li className="rounded-lg px-3 py-2 text-white/90">Beranda</li>
                  <li className="rounded-lg bg-surface px-3 py-2 text-primary">Pindai QR</li>
                  <li className="rounded-lg px-3 py-2 text-white/90">Absensi kelas</li>
                </ul>
              </nav>
            </aside>
            <div className="space-y-4 bg-background p-6">
              <div>
                <p className="text-2xl font-semibold">Pindai QR</p>
                <p className="text-sm text-muted-foreground">
                  Kamis, 4 Juni 2026 · Batas tepat waktu 07.00
                </p>
              </div>
              <div className="overflow-hidden rounded-xl border border-border bg-surface">
                <div className="px-5 py-4">
                  <p className="text-lg font-semibold">Kamera pemindai QR</p>
                  <p className="text-sm text-muted-foreground">
                    Arahkan kartu QR siswa ke tengah bingkai kamera.
                  </p>
                </div>
                <div className="flex aspect-[4/3] items-center justify-center bg-foreground text-sm text-primary-foreground">
                  Kamera belum dijalankan
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="absolute right-[56px] top-[210px] w-[400px]">
          <ScanResultCard
            feedback={{ kind: "recorded", entry: DEMO_ENTRY }}
            isRetrying={false}
            onRetry={() => undefined}
          />
        </div>
      </div>
    </div>
  );
}

export function AbsensiRekapCoverPage() {
  useCoverDocument("Sampul catatan rilis absensi dan rekap");

  return (
    <div className="flex min-h-dvh items-start justify-start bg-background">
      <div
        data-og-frame
        className="relative h-[630px] w-[1200px] overflow-hidden bg-[#e4edf2] text-foreground"
      >
        <div className="absolute left-[80px] top-[80px] h-[620px] w-[980px] overflow-hidden rounded-t-2xl border border-border bg-surface shadow-[0_16px_40px_rgba(16,36,50,0.12)]">
          <div className="grid h-full grid-cols-[15.5rem_minmax(0,1fr)]">
            <aside className="flex flex-col bg-primary text-primary-foreground">
              <div className="border-b border-white/15 px-4 py-4">
                <BrandMark schoolName="SMP Negeri 1 Dawe Kudus" tone="on-primary" />
              </div>
              <nav className="flex-1 px-3 py-4">
                <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm font-medium">
                  <li className="rounded-lg px-3 py-2 text-white/90">Beranda</li>
                  <li className="rounded-lg px-3 py-2 text-white/90">Absensi kelas</li>
                  <li className="rounded-lg bg-surface px-3 py-2 text-primary">Rekap</li>
                </ul>
              </nav>
            </aside>
            <div className="space-y-4 bg-background p-6">
              <div>
                <p className="text-2xl font-semibold">Rekap kehadiran</p>
                <p className="text-sm text-muted-foreground">
                  Kamis, 4 Juni 2026 · Tahun ajaran 2026-2027
                </p>
              </div>
              <div className="w-[360px] overflow-hidden rounded-xl border border-border bg-surface">
                <p className="border-b border-border px-3.5 py-3 text-xs font-medium text-muted-foreground">
                  Menampilkan 2 dari 2 baris rekap.
                </p>
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="bg-surface-subtle">
                    <tr className="border-b border-border">
                      <th className="px-3 py-3 text-xs font-semibold text-foreground">Tanggal</th>
                      <th className="px-3 py-3 text-xs font-semibold text-foreground">Kelas</th>
                      <th className="px-3 py-3 text-xs font-semibold text-foreground">Hadir</th>
                      <th className="px-3 py-3 text-xs font-semibold text-foreground">Terlambat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {RECAP_ROWS.map((row) => (
                      <tr key={row.className}>
                        <td className="whitespace-nowrap px-3 py-3 tabular-nums">4 Juni 2026</td>
                        <td className="px-3 py-3 font-medium">Kelas {row.className}</td>
                        <td className="px-3 py-3 tabular-nums text-status-present">
                          {row.present}
                        </td>
                        <td className="px-3 py-3 tabular-nums text-status-late">{row.late}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-border bg-surface-subtle/60">
                      <th className="px-3 py-3 text-left text-xs font-semibold">
                        Jumlah filter ini
                      </th>
                      <td className="px-3 py-3 text-xs text-muted-foreground">Sesuai filter</td>
                      <td className="px-3 py-3 tabular-nums text-status-present">
                        {RECAP_TOTALS.present}
                      </td>
                      <td className="px-3 py-3 tabular-nums text-status-late">
                        {RECAP_TOTALS.late}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>
        </div>

        <div className="absolute right-[80px] top-[188px] w-[392px] rounded-2xl border border-border bg-surface p-5 shadow-[0_20px_48px_rgba(16,36,50,0.18)]">
          <p className="text-base font-semibold text-foreground">Unduh rekap</p>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Berkas memakai tanggal, kelas, dan urutan yang sedang dipilih.
          </p>
          <dl className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-surface-subtle px-3 py-2">
              <dt className="text-xs text-muted-foreground">Hadir</dt>
              <dd className="m-0 text-xl font-semibold tabular-nums text-status-present">34</dd>
            </div>
            <div className="rounded-xl bg-surface-subtle px-3 py-2">
              <dt className="text-xs text-muted-foreground">Terlambat</dt>
              <dd className="m-0 text-xl font-semibold tabular-nums text-status-late">5</dd>
            </div>
            <div className="rounded-xl bg-surface-subtle px-3 py-2">
              <dt className="text-xs text-muted-foreground">Total kedatangan</dt>
              <dd className="m-0 text-xl font-semibold tabular-nums text-foreground">39</dd>
            </div>
            <div className="rounded-xl bg-surface-subtle px-3 py-2">
              <dt className="text-xs text-muted-foreground">Belum ada catatan</dt>
              <dd className="m-0 text-xl font-semibold tabular-nums text-foreground">3</dd>
            </div>
          </dl>
          <div className="mt-4 flex flex-col gap-2">
            <Button type="button" variant="outline" className="min-h-11 w-full justify-start">
              <HugeiconsIcon
                icon={FileSpreadsheetIcon}
                size={16}
                strokeWidth={2}
                aria-hidden="true"
              />
              Unduh Excel rekap
            </Button>
            <Button type="button" variant="outline" className="min-h-11 w-full justify-start">
              <HugeiconsIcon icon={PrinterIcon} size={16} strokeWidth={2} aria-hidden="true" />
              Unduh PDF rekap
            </Button>
            <Button type="button" variant="outline" className="min-h-11 w-full justify-start">
              <HugeiconsIcon icon={Download01Icon} size={16} strokeWidth={2} aria-hidden="true" />
              Unduh flyer JPG
            </Button>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            Flyer memuat logo, tanggal, dan jumlah per status.
          </p>
        </div>
      </div>
    </div>
  );
}
