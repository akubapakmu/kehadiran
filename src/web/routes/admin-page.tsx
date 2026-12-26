import { Archive02Icon, Settings02Icon, UserGroupIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { MePayload } from "@/lib/auth";
import { BackupsTab } from "./admin/backups-tab";
import { SettingsTab } from "./admin/settings-tab";
import { StaffTab } from "./admin/staff-tab";

interface AdminPageProps {
  session: MePayload;
}

export function AdminPage({ session }: AdminPageProps) {
  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Administrasi sekolah
        </h1>
        <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground">
          Atur identitas sekolah, jam batas hadir, hari libur, logo, akun staf, dan cadangan data.
        </p>
      </div>

      <Tabs defaultValue="settings">
        <TabsList aria-label="Bagian administrasi" className="flex-wrap overflow-x-visible">
          <TabsTrigger value="settings">
            <HugeiconsIcon icon={Settings02Icon} size={16} strokeWidth={2} aria-hidden="true" />
            Pengaturan sekolah
          </TabsTrigger>
          <TabsTrigger value="staff">
            <HugeiconsIcon icon={UserGroupIcon} size={16} strokeWidth={2} aria-hidden="true" />
            Akun staf
          </TabsTrigger>
          <TabsTrigger value="backups">
            <HugeiconsIcon icon={Archive02Icon} size={16} strokeWidth={2} aria-hidden="true" />
            Cadangan data
          </TabsTrigger>
        </TabsList>

        <TabsContent value="settings">
          <SettingsTab />
        </TabsContent>

        <TabsContent value="staff">
          <StaffTab currentAdminUid={session.user.uid} />
        </TabsContent>

        <TabsContent value="backups">
          <BackupsTab timeZone={session.school.timezone} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
