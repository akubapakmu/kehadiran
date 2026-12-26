import {
  Analytics01Icon,
  CheckListIcon,
  FileSpreadsheetIcon,
  QrCodeIcon,
  Settings02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { STAFF_ROLE_LABELS, WEEKDAY_LABELS } from "@shared/domain";
import { Link } from "@tanstack/react-router";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { hasAnyRole, type MePayload } from "@/lib/auth";

interface HomePageProps {
  session: MePayload;
}

export function HomePage({ session }: HomePageProps) {
  const activeDaysText = session.school.effectiveDays.map((day) => WEEKDAY_LABELS[day]).join(", ");
  const isDutyTeacher = hasAnyRole(session.user.roles, ["duty_teacher"]);

  const quickActions = [
    {
      to: "/scan",
      label: "Pindai QR siswa",
      description: "Catat kedatangan dengan kamera, atau masukkan NISN jika kartu tertinggal.",
      icon: QrCodeIcon,
      roles: ["duty_teacher", "admin"] as const,
    },
    {
      to: "/attendance",
      label: "Absensi kelas",
      description: "Lihat catatan kelas, filter tanggal, dan koreksi status jika Anda wali kelas.",
      icon: CheckListIcon,
      roles: ["homeroom_teacher", "tu", "headmaster", "admin"] as const,
    },
    {
      to: "/students",
      label: "Data siswa",
      description: "Cari siswa, kelola kelas, impor berkas Excel, dan cetak kartu QR.",
      icon: FileSpreadsheetIcon,
      roles: ["tu", "admin"] as const,
    },
    {
      to: "/reports",
      label: "Rekap",
      description: "Lihat ringkasan Hadir, Terlambat, Izin, Sakit, Alfa, dan yang belum tercatat.",
      icon: Analytics01Icon,
      roles: ["headmaster", "tu", "homeroom_teacher", "admin"] as const,
    },
    {
      to: "/admin",
      label: "Administrasi sekolah",
      description: "Atur jam batas hadir, hari libur, akun staf, logo sekolah, dan cadangan data.",
      icon: Settings02Icon,
      roles: ["admin"] as const,
    },
  ].filter((action) => hasAnyRole(session.user.roles, action.roles));

  const primaryAction = isDutyTeacher
    ? quickActions.find((action) => action.to === "/scan")
    : quickActions[0];

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          Halo, {session.user.name}
        </h1>
        <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground">
          {session.school.schoolName}. Tahun ajaran {session.school.academicYear}. Batas datang
          tepat waktu pukul {session.school.lateThresholdTime.replace(":", ".")}.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {session.user.roles.map((role) => (
            <Badge key={role} variant="default">
              {STAFF_ROLE_LABELS[role]}
            </Badge>
          ))}
          {session.homeroomAssignments.map((assignment) => (
            <Badge key={assignment.id} variant="success">
              Wali kelas {assignment.className}
            </Badge>
          ))}
        </div>
      </section>

      {primaryAction && (
        <section className="rounded-2xl bg-primary px-6 py-6 text-primary-foreground">
          <p className="text-sm text-white/80">Yang perlu Anda kerjakan sekarang</p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight">{primaryAction.label}</h2>
          <p className="mt-2 max-w-[50ch] text-sm leading-relaxed text-white/85">
            {primaryAction.description}
          </p>
          <Button asChild className="mt-5 bg-surface text-primary hover:bg-surface-subtle">
            <Link to={primaryAction.to}>Buka {primaryAction.label.toLowerCase()}</Link>
          </Button>
        </section>
      )}

      <section className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">Tugas lain</h2>
          <ul className="m-0 divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface p-0 list-none">
            {quickActions
              .filter((action) => action.to !== primaryAction?.to)
              .map((action) => (
                <li key={action.to}>
                  <Link
                    to={action.to}
                    className="flex items-start justify-between gap-4 px-5 py-4 transition-colors hover:bg-surface-subtle focus-visible:bg-surface-subtle"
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
                  </Link>
                </li>
              ))}
          </ul>
        </div>

        <div className="space-y-4">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">Hari sekolah</h2>
          <dl className="m-0 divide-y divide-border rounded-xl border border-border bg-surface px-5 py-2 text-sm">
            <div className="flex items-start justify-between gap-4 py-3">
              <dt className="text-muted-foreground">Batas hadir</dt>
              <dd className="m-0 text-right font-medium tabular-nums text-foreground">
                {session.school.lateThresholdTime.replace(":", ".")}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-4 py-3">
              <dt className="text-muted-foreground">Hari efektif</dt>
              <dd className="m-0 max-w-[14rem] text-right font-medium text-foreground">
                {activeDaysText}
              </dd>
            </div>
          </dl>
        </div>
      </section>
    </div>
  );
}
