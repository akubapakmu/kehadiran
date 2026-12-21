import {
  AlertCircleIcon,
  Analytics01Icon,
  CheckListIcon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  FileSpreadsheetIcon,
  QrCodeIcon,
  Settings02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { STAFF_ROLE_LABELS, WEEKDAY_LABELS } from "@shared/domain";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api";
import { hasAnyRole, type MePayload } from "@/lib/auth";
import { isGoogleAuthConfigured } from "@/lib/env";

interface HomePageProps {
  session: MePayload;
}

export function HomePage({ session }: HomePageProps) {
  const healthQuery = useQuery({
    queryKey: ["health"],
    queryFn: async () => {
      const response = await apiClient.api.health.$get();
      if (!response.ok) {
        throw new Error("Status layanan gagal dimuat.");
      }
      return response.json();
    },
    staleTime: 60_000,
    retry: 1,
  });

  const activeDaysText = session.school.effectiveDays.map((day) => WEEKDAY_LABELS[day]).join(", ");

  const quickActions = [
    {
      to: "/scan",
      label: "Pindai QR siswa",
      description: "Pemindaian kamera laptop/HP dan pencatatan manual NISN (ABS-07).",
      icon: QrCodeIcon,
      roles: ["duty_teacher", "admin"] as const,
    },
    {
      to: "/attendance",
      label: "Absensi kelas",
      description: "Lihat dan koreksi status kehadiran dengan alasan wajib & audit (ABS-08).",
      icon: CheckListIcon,
      roles: ["homeroom_teacher", "tu", "headmaster", "admin"] as const,
    },
    {
      to: "/students",
      label: "Data siswa & impor XLSX",
      description: "Kelola daftar siswa, kelas, dan pratinjau duplikat NISN (ABS-06).",
      icon: FileSpreadsheetIcon,
      roles: ["tu", "admin"] as const,
    },
    {
      to: "/reports",
      label: "Rekap & ekspor",
      description: "Ringkasan harian, PDF laporan, dan flyer JPG tanpa data pribadi (ABS-09).",
      icon: Analytics01Icon,
      roles: ["headmaster", "tu", "homeroom_teacher", "admin"] as const,
    },
    {
      to: "/admin",
      label: "Administrasi sekolah",
      description: "Atur jam batas hadir, hari libur, akun staf multi-peran, dan logo sekolah.",
      icon: Settings02Icon,
      roles: ["admin"] as const,
    },
  ].filter((action) => hasAnyRole(session.user.roles, action.roles));

  return (
    <div className="space-y-8">
      <section className="space-y-2 border-b border-border pb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Halo, {session.user.name}
        </h1>
        <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground">
          {session.school.schoolName} · Tahun ajaran{" "}
          <span className="tabular-nums font-medium text-foreground">
            {session.school.academicYear}
          </span>
          . Batas datang tepat waktu pukul{" "}
          <span className="tabular-nums font-medium text-foreground">
            {session.school.lateThresholdTime}
          </span>{" "}
          ({session.school.timezone}).
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-2">
          {session.user.roles.map((role) => (
            <Badge key={role} variant="default">
              {STAFF_ROLE_LABELS[role]}
            </Badge>
          ))}
          {session.homeroomAssignments.map((assignment) => (
            <Badge key={assignment.id} variant="success">
              Wali Kelas {assignment.className}
            </Badge>
          ))}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">
            Akses kerja sesuai peran
          </h2>
          <ul className="m-0 divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface p-0 list-none">
            {quickActions.map((action) => (
              <li key={action.to}>
                <Link
                  to={action.to}
                  className="flex items-start justify-between gap-4 px-5 py-4 transition-colors hover:bg-surface-subtle focus-visible:bg-surface-subtle focus-visible:outline-none"
                >
                  <div className="flex items-start gap-3.5">
                    <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-subtle text-primary">
                      <HugeiconsIcon
                        icon={action.icon}
                        size={18}
                        strokeWidth={1.9}
                        aria-hidden="true"
                      />
                    </span>
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold text-foreground">{action.label}</p>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {action.description}
                      </p>
                    </div>
                  </div>
                  <Button variant="ghost" size="sm" asChild className="shrink-0">
                    <span>Buka</span>
                  </Button>
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-4">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">
            Konfigurasi aktif & status layanan
          </h2>
          <div className="rounded-xl border border-border bg-surface px-5 py-4">
            <dl className="m-0 divide-y divide-border text-sm">
              <div className="flex items-start justify-between gap-4 py-3 first:pt-1">
                <dt className="flex items-center gap-2 text-muted-foreground">
                  <HugeiconsIcon
                    icon={Clock01Icon}
                    size={16}
                    strokeWidth={1.9}
                    aria-hidden="true"
                  />
                  Batas hadir
                </dt>
                <dd className="m-0 text-right font-medium tabular-nums text-foreground">
                  ≤ {session.school.lateThresholdTime}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4 py-3">
                <dt className="text-muted-foreground">Zona waktu</dt>
                <dd className="m-0 text-right font-medium text-foreground">
                  {session.school.timezone}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4 py-3">
                <dt className="text-muted-foreground">Hari efektif</dt>
                <dd className="m-0 max-w-[14rem] text-right font-medium text-foreground">
                  {activeDaysText}
                </dd>
              </div>
              {healthQuery.isSuccess && (
                <>
                  <div className="flex items-center justify-between gap-4 py-3">
                    <dt className="text-muted-foreground">Binding R2 (STORAGE)</dt>
                    <dd className="m-0">
                      <Badge variant={healthQuery.data.checks.r2Bound ? "success" : "warning"}>
                        <HugeiconsIcon
                          icon={
                            healthQuery.data.checks.r2Bound
                              ? CheckmarkCircle02Icon
                              : AlertCircleIcon
                          }
                          size={13}
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                        {healthQuery.data.checks.r2Bound ? "Terikat" : "Belum"}
                      </Badge>
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-3 last:pb-1">
                    <dt className="text-muted-foreground">Google Sign-In</dt>
                    <dd className="m-0">
                      <Badge variant={isGoogleAuthConfigured ? "success" : "warning"}>
                        <HugeiconsIcon
                          icon={isGoogleAuthConfigured ? CheckmarkCircle02Icon : AlertCircleIcon}
                          size={13}
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                        {isGoogleAuthConfigured ? "Siap" : "Menunggu env"}
                      </Badge>
                    </dd>
                  </div>
                </>
              )}
            </dl>
          </div>
        </div>
      </section>
    </div>
  );
}
