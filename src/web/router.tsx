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
import { ChangelogCoverPage } from "@/routes/changelog-cover-page";
import { HomePage } from "@/routes/home-page";
import { LoginPage } from "@/routes/login-page";
import { OgLoginPage } from "@/routes/og-login-page";
import { PlaceholderPage } from "@/routes/placeholder-page";
import { ScanPage } from "@/routes/scan-page";
import { StudentsPage } from "@/routes/students-page";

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
          <h1 className="text-xl font-semibold text-foreground">Halaman ini tidak bisa dibuka</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Peran akun Anda belum mencakup halaman ini. Minta Admin sekolah menambah hak akses jika
            Anda memang membutuhkannya.
          </p>
          <Button variant="outline" size="sm" asChild>
            <Link to="/">Kembali ke beranda</Link>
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

const ogLoginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/og/login",
  component: OgLoginPage,
});

const changelogCoverRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/cover/gerbang-pagi",
  component: ChangelogCoverPage,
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
      {(session) => <ScanPage session={session} />}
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
          title="Absensi kelas"
          summary="Di sini wali kelas akan melihat catatan kehadiran kelasnya."
          nextStep="Koreksi Izin, Sakit, dan Alfa belum bisa dilakukan. Kembali ke beranda, lalu buka tugas yang sudah tersedia."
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
      {(session) => <StudentsPage session={session} />}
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
          title="Rekap"
          summary="Di sini kepala sekolah dan TU akan melihat ringkasan kehadiran."
          nextStep="Rekap dan unduhan laporan belum tersedia. Jangan memakai angka dari layar ini, karena datanya belum ditampilkan."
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
  ogLoginRoute,
  changelogCoverRoute,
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
