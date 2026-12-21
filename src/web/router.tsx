import { AlertCircleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { StaffRole } from "@shared/domain";
import { useQuery } from "@tanstack/react-query";
import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  useNavigate,
} from "@tanstack/react-router";
import { type ReactNode, useEffect } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { hasAnyRole, type MePayload, meQueryOptions } from "@/lib/auth";
import { AdminPage } from "@/routes/admin-page";
import { HomePage } from "@/routes/home-page";
import { LoginPage } from "@/routes/login-page";
import { PlaceholderPage } from "@/routes/placeholder-page";

function ProtectedLayout({
  allowedRoles,
  children,
}: {
  allowedRoles?: readonly StaffRole[];
  children: (session: MePayload) => ReactNode;
}) {
  const navigate = useNavigate();
  const meQuery = useQuery(meQueryOptions);

  const isUnauthenticated = meQuery.isSuccess && !meQuery.data;

  useEffect(() => {
    if (isUnauthenticated) {
      void navigate({ to: "/login", replace: true });
    }
  }, [isUnauthenticated, navigate]);

  if (meQuery.isPending) {
    return (
      <div className="min-h-dvh bg-background px-6 py-10">
        <div className="mx-auto max-w-5xl space-y-6">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-44 w-full" />
        </div>
      </div>
    );
  }

  if (meQuery.isError) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background px-5">
        <div className="max-w-md space-y-4 rounded-2xl border border-border bg-surface p-6 text-center">
          <HugeiconsIcon
            icon={AlertCircleIcon}
            size={28}
            strokeWidth={2}
            aria-hidden="true"
            className="mx-auto text-rose-700"
          />
          <div className="space-y-1">
            <h1 className="text-lg font-semibold text-foreground">Gagal memeriksa sesi masuk</h1>
            <p className="text-sm text-muted-foreground">{meQuery.error.message}</p>
          </div>
          <Button onClick={() => void meQuery.refetch()}>Coba lagi</Button>
        </div>
      </div>
    );
  }

  if (!meQuery.data) {
    return null;
  }

  const session = meQuery.data;
  if (allowedRoles && !hasAnyRole(session.user.roles, allowedRoles)) {
    return (
      <AppShell session={session}>
        <section className="max-w-lg space-y-4 rounded-xl border border-border bg-surface p-6">
          <h1 className="text-xl font-semibold text-foreground">Akses tidak diizinkan</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Peran akun Anda saat ini tidak memiliki izin untuk membuka halaman ini. Hubungi Admin
            sekolah bila Anda memerlukan hak akses tambahan.
          </p>
          <Button variant="outline" size="sm" asChild>
            <Link to="/">Kembali ke Beranda</Link>
          </Button>
        </section>
      </AppShell>
    );
  }

  return <AppShell session={session}>{children(session)}</AppShell>;
}

const rootRoute = createRootRoute({
  component: () => <Outlet />,
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/login",
  component: LoginPage,
});

const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: () => <ProtectedLayout>{(session) => <HomePage session={session} />}</ProtectedLayout>,
});

const scanRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/scan",
  component: () => (
    <ProtectedLayout allowedRoles={["duty_teacher", "admin"]}>
      {() => (
        <PlaceholderPage
          title="Pindai QR"
          taskId="ABS-07"
          summary="Pemindaian kartu QR NISN dengan webcam laptop atau kamera HP serta formulir catat manual ber-alasan bagi guru piket."
          nextCriteria="Akan menerapkan barcode-detector (zxing-wasm), deteksi tepat jam batas = Hadir, penolakan hari libur otomatis (D-23), dan transaksi Firestore satu catatan per siswa per hari."
        />
      )}
    </ProtectedLayout>
  ),
});

const attendanceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/attendance",
  component: () => (
    <ProtectedLayout allowedRoles={["homeroom_teacher", "tu", "headmaster", "admin"]}>
      {() => (
        <PlaceholderPage
          title="Absensi Kelas"
          taskId="ABS-08"
          summary="Daftar catatan kehadiran harian dengan filter tanggal, kelas, status, dan formulir koreksi wali kelas."
          nextCriteria="Akan menerapkan D-22 (Izin/Sakit/Alfa wajib alasan tanpa kunci otomatis dan audit lengkap) serta D-24 (cakupan riwayat wali kelas sesuai periode penugasan)."
        />
      )}
    </ProtectedLayout>
  ),
});

const studentsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/students",
  component: () => (
    <ProtectedLayout allowedRoles={["tu", "admin"]}>
      {() => (
        <PlaceholderPage
          title="Data Siswa"
          taskId="ABS-06"
          summary="Pengelolaan data siswa, daftar kelas, impor XLSX dengan pratinjau diff duplikat NISN, dan pembuatan kartu QR."
          nextCriteria="Akan menerapkan D-21 (XLSX + pratinjau perubahan NISN duplikat) serta indeks unik studentNisns secara transaksional."
        />
      )}
    </ProtectedLayout>
  ),
});

const reportsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/reports",
  component: () => (
    <ProtectedLayout allowedRoles={["headmaster", "tu", "homeroom_teacher", "admin"]}>
      {() => (
        <PlaceholderPage
          title="Rekap & Ekspor"
          taskId="ABS-09"
          summary="Ringkasan kehadiran per tanggal/kelas serta ekspor XLSX, PDF laporan, dan flyer JPG harian tanpa nama atau NISN."
          nextCriteria="Akan menerapkan D-10 dan D-11 dengan arsip keluaran otomatis ke bucket Cloudflare R2 (exports/)."
        />
      )}
    </ProtectedLayout>
  ),
});

const adminRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/admin",
  component: () => (
    <ProtectedLayout allowedRoles={["admin"]}>
      {(session) => <AdminPage session={session} />}
    </ProtectedLayout>
  ),
});

const routeTree = rootRoute.addChildren([
  loginRoute,
  homeRoute,
  scanRoute,
  attendanceRoute,
  studentsRoute,
  reportsRoute,
  adminRoute,
]);

export const router = createRouter({
  routeTree,
  defaultPreload: "intent",
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
