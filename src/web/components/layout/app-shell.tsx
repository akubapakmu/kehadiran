import {
  Analytics01Icon,
  CheckListIcon,
  FileSpreadsheetIcon,
  Home03Icon,
  Logout03Icon,
  Menu01Icon,
  QrCodeIcon,
  Settings02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { STAFF_ROLE_LABELS, type StaffRole } from "@shared/domain";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { BrandMark } from "@/components/ui/brand-mark";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { hasAnyRole, logoutStaff, type MePayload } from "@/lib/auth";
import { signOutFirebaseClient } from "@/lib/firebase-auth";
import { cn } from "@/lib/utils";

interface NavItem {
  to: string;
  label: string;
  icon: IconSvgElement;
  roles?: readonly StaffRole[];
}

const NAV_ITEMS: readonly NavItem[] = [
  { to: "/", label: "Beranda", icon: Home03Icon },
  { to: "/scan", label: "Pindai QR", icon: QrCodeIcon, roles: ["duty_teacher", "admin"] },
  {
    to: "/attendance",
    label: "Absensi kelas",
    icon: CheckListIcon,
    roles: ["homeroom_teacher", "tu", "headmaster", "admin"],
  },
  { to: "/students", label: "Data siswa", icon: FileSpreadsheetIcon, roles: ["tu", "admin"] },
  {
    to: "/reports",
    label: "Rekap",
    icon: Analytics01Icon,
    roles: ["headmaster", "tu", "homeroom_teacher", "admin"],
  },
  { to: "/admin", label: "Administrasi", icon: Settings02Icon, roles: ["admin"] },
];

interface AppShellProps {
  session: MePayload;
  children: ReactNode;
}

function SidebarContent({
  session,
  visibleNav,
  pathname,
  loggingOut,
  onLogout,
  onNavigate,
}: {
  session: MePayload;
  visibleNav: readonly NavItem[];
  pathname: string;
  loggingOut: boolean;
  onLogout: () => void;
  onNavigate?: () => void;
}) {
  return (
    <div className="flex h-full flex-col bg-primary text-primary-foreground">
      <div className="border-b border-white/15 px-4 py-4">
        <BrandMark
          schoolName={session.school.schoolName}
          logoSquareKey={session.school.logoSquareKey}
          logoLandscapeKey={session.school.logoLandscapeKey}
          tone="on-primary"
        />
      </div>

      <nav aria-label="Navigasi utama" className="flex-1 overflow-y-auto px-3 py-4">
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {visibleNav.map((item) => {
            const isActive = item.to === "/" ? pathname === "/" : pathname.startsWith(item.to);
            return (
              <li key={item.to}>
                <Link
                  to={item.to}
                  aria-current={isActive ? "page" : undefined}
                  onClick={onNavigate}
                  className={cn(
                    "flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white",
                    isActive
                      ? "bg-surface text-primary"
                      : "text-white/90 hover:bg-white/10 hover:text-white",
                  )}
                >
                  <HugeiconsIcon
                    icon={item.icon}
                    size={18}
                    strokeWidth={1.9}
                    aria-hidden="true"
                    className="shrink-0"
                  />
                  <span className="truncate">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="border-t border-white/15 p-4">
        <div className="space-y-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{session.user.name}</p>
            <p className="truncate text-xs text-white/75">@{session.user.username}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {session.user.roles.map((role) => (
              <Badge
                key={role}
                variant="default"
                className="border-white/20 bg-white/10 text-white"
              >
                {STAFF_ROLE_LABELS[role]}
              </Badge>
            ))}
          </div>
          {session.user.homeroomClassName && (
            <p className="text-xs text-white/80">
              Wali kelas aktif:{" "}
              <span className="font-medium text-white">{session.user.homeroomClassName}</span>
            </p>
          )}
          <Button
            variant="outline"
            size="sm"
            className="mt-1 w-full justify-center border-white/30 bg-transparent text-white hover:bg-white/10"
            onClick={onLogout}
            disabled={loggingOut}
          >
            <HugeiconsIcon icon={Logout03Icon} size={15} strokeWidth={2} aria-hidden="true" />
            {loggingOut ? "Keluar…" : "Keluar"}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function AppShell({ session, children }: AppShellProps) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const visibleNav = NAV_ITEMS.filter(
    (item) => !item.roles || hasAnyRole(session.user.roles, item.roles),
  );

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await Promise.all([logoutStaff(), signOutFirebaseClient()]);
      queryClient.setQueryData(["me"], null);
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== "setup-status" });
      toast.success("Anda sudah keluar.");
      await navigate({ to: "/login", replace: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal keluar. Coba lagi.");
    } finally {
      setLoggingOut(false);
      setDrawerOpen(false);
    }
  }

  return (
    <div className="min-h-dvh bg-background text-foreground lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col">
        <SidebarContent
          session={session}
          visibleNav={visibleNav}
          pathname={pathname}
          loggingOut={loggingOut}
          onLogout={() => void handleLogout()}
        />
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-border bg-surface px-4 py-3 lg:hidden">
          <BrandMark
            schoolName={session.school.schoolName}
            logoSquareKey={session.school.logoSquareKey}
            logoLandscapeKey={session.school.logoLandscapeKey}
          />
          <Dialog open={drawerOpen} onOpenChange={setDrawerOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="icon" aria-label="Buka menu navigasi">
                <HugeiconsIcon icon={Menu01Icon} size={20} strokeWidth={2} aria-hidden="true" />
              </Button>
            </DialogTrigger>
            <DialogContent side="left" className="bg-primary p-0 text-white" hideCloseButton>
              <DialogTitle className="sr-only">Menu navigasi aplikasi</DialogTitle>
              <DialogDescription className="sr-only">
                Daftar menu berdasarkan peran staf aktif.
              </DialogDescription>
              <div className="flex justify-end border-b border-white/15 px-3 py-2">
                <DialogClose asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-white hover:bg-white/10 hover:text-white"
                  >
                    Tutup menu
                  </Button>
                </DialogClose>
              </div>
              <div className="min-h-0 flex-1">
                <SidebarContent
                  session={session}
                  visibleNav={visibleNav}
                  pathname={pathname}
                  loggingOut={loggingOut}
                  onLogout={() => void handleLogout()}
                  onNavigate={() => setDrawerOpen(false)}
                />
              </div>
            </DialogContent>
          </Dialog>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
