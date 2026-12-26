import type { AttendanceEntryRecord } from "@shared/attendance";
import { useEffect } from "react";
import { BrandMark } from "@/components/ui/brand-mark";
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

export function ChangelogCoverPage() {
  useEffect(() => {
    document.title = "Sampul catatan rilis PRIMA Absensi";
    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex";
    document.head.appendChild(robots);
    return () => {
      robots.remove();
    };
  }, []);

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
