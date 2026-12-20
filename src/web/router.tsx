import { AlertCircleIcon, CheckmarkCircle02Icon, RefreshIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useQuery } from "@tanstack/react-query";
import { createRootRoute, createRoute, createRouter, Outlet } from "@tanstack/react-router";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api";
import { isGoogleAuthConfigured } from "@/lib/env";

async function fetchHealth() {
  const response = await apiClient.api.health.$get();
  if (!response.ok) {
    throw new Error("API Worker tidak mengembalikan status sehat.");
  }
  return response.json();
}

function RootLayout() {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-3">
            <span
              className="inline-flex size-9 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground"
              aria-hidden="true"
            >
              PR
            </span>
            <div>
              <p className="text-sm font-semibold tracking-tight text-foreground">PRIMA Absensi</p>
              <p className="text-xs text-muted-foreground">SMP 1 Dawe Kudus</p>
            </div>
          </div>
          <Badge variant="default">Fondasi Stack</Badge>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-10">
        <Outlet />
      </main>
    </div>
  );
}

interface StatusRowProps {
  label: string;
  ok: boolean;
  okText: string;
  pendingText: string;
}

function StatusRow({ label, ok, okText, pendingText }: StatusRowProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-3.5 last:border-b-0">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="m-0">
        <Badge variant={ok ? "success" : "warning"}>
          <HugeiconsIcon
            icon={ok ? CheckmarkCircle02Icon : AlertCircleIcon}
            size={14}
            strokeWidth={2}
            aria-hidden="true"
          />
          {ok ? okText : pendingText}
        </Badge>
      </dd>
    </div>
  );
}

function StatusPage() {
  const healthQuery = useQuery({
    queryKey: ["health"],
    queryFn: fetchHealth,
    retry: 1,
  });

  async function handleRefresh() {
    const result = await healthQuery.refetch();
    if (result.isSuccess) {
      toast.success("Status layanan diperbarui.");
    } else {
      toast.error("Gagal menghubungi API Worker.");
    }
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Kesiapan Infrastruktur Aplikasi
          </h1>
          <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground">
            Pemeriksaan awal jalur API Hono RPC, binding Cloudflare R2, serta kelengkapan
            konfigurasi Firebase dan sesi tanpa menampilkan nilai secret.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void handleRefresh()}
          disabled={healthQuery.isFetching}
        >
          <HugeiconsIcon
            icon={RefreshIcon}
            size={15}
            strokeWidth={2}
            aria-hidden="true"
            className={healthQuery.isFetching ? "animate-spin" : undefined}
          />
          Periksa ulang
        </Button>
      </div>

      <div
        role="status"
        aria-live="polite"
        className="rounded-xl border border-border bg-surface px-5 py-2"
      >
        {healthQuery.isPending && (
          <p className="py-6 text-sm text-muted-foreground">
            Memeriksa koneksi ke API Cloudflare Worker…
          </p>
        )}

        {healthQuery.isError && (
          <div className="space-y-2 py-5">
            <p className="text-sm font-medium text-rose-900">API Worker belum dapat dihubungi.</p>
            <p className="text-xs text-muted-foreground">
              Pastikan server pengembangan berjalan melalui perintah{" "}
              <code className="font-mono">pnpm dev</code>.
            </p>
          </div>
        )}

        {healthQuery.isSuccess && (
          <dl className="m-0">
            <StatusRow
              label="API Hono RPC (Cloudflare Workers)"
              ok={healthQuery.data.status === "ok"}
              okText="Terhubung"
              pendingText="Bermasalah"
            />
            <StatusRow
              label="Binding Cloudflare R2 (STORAGE)"
              ok={healthQuery.data.checks.r2Bound}
              okText="Terikat"
              pendingText="Belum terikat"
            />
            <StatusRow
              label="Firebase Service Account JSON"
              ok={healthQuery.data.checks.firebaseServiceAccountValid}
              okText="Valid"
              pendingText="Belum diisi"
            />
            <StatusRow
              label="Firebase Project ID"
              ok={healthQuery.data.checks.firebaseProjectConfigured}
              okText="Terisi"
              pendingText="Belum diisi"
            />
            <StatusRow
              label="Firebase Web API Key (Login Username)"
              ok={healthQuery.data.checks.firebaseWebAuthConfigured}
              okText="Terisi"
              pendingText="Belum diisi"
            />
            <StatusRow
              label="Session Secret (Minimal 32 Karakter)"
              ok={healthQuery.data.checks.sessionSecretConfigured}
              okText="Siap"
              pendingText="Belum diisi"
            />
            <StatusRow
              label="Konfigurasi Browser Google Sign-In (VITE_FIREBASE_*)"
              ok={isGoogleAuthConfigured}
              okText="Siap"
              pendingText="Belum diisi"
            />
          </dl>
        )}
      </div>
    </section>
  );
}

const rootRoute = createRootRoute({
  component: RootLayout,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: StatusPage,
});

const routeTree = rootRoute.addChildren([indexRoute]);

export const router = createRouter({
  routeTree,
  defaultPreload: "intent",
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
