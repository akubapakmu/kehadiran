import { useEffect } from "react";
import { BrandMark } from "@/components/ui/brand-mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function OgLoginPage() {
  useEffect(() => {
    document.title = "Kartu bagikan PRIMA Absensi";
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
        className="relative h-[630px] w-[1200px] overflow-hidden bg-background text-foreground"
      >
        <div className="flex flex-col items-center px-12 pt-7">
          <BrandMark
            variant="landscape"
            schoolName="SMP Negeri 1 Dawe Kudus"
            className="max-w-[16rem] sm:max-w-[16rem]"
          />
          <h1 className="mt-3 whitespace-nowrap text-center text-[44px] font-bold leading-[1.05] tracking-[-0.03em] text-foreground">
            Masuk untuk mencatat kedatangan siswa
          </h1>
        </div>

        <div className="absolute left-[48px] top-[196px] w-[1104px] overflow-hidden rounded-t-2xl border border-border bg-surface shadow-[0_16px_40px_rgba(16,36,50,0.16)]">
          <div className="grid grid-cols-[1fr_22rem] items-start gap-8 px-8 py-7">
            <section className="space-y-4">
              <img
                src="/illustrations/login-scene.png"
                alt=""
                className="h-44 w-full rounded-2xl border border-border object-cover"
              />
              <p className="max-w-[46ch] text-sm leading-relaxed text-muted-foreground">
                Pakai username dari admin, atau akun Google sekolah yang sudah diizinkan. Siswa
                tidak masuk ke aplikasi ini.
              </p>
            </section>

            <section className="w-full rounded-2xl border border-border bg-surface p-5">
              <div className="mb-4 space-y-1">
                <p className="text-xl font-semibold tracking-tight">Masuk staf</p>
                <p className="text-sm text-muted-foreground">Pakai akun staf aktif milik Anda.</p>
              </div>
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="og-username">Username</Label>
                  <Input id="og-username" readOnly value="rina.piket" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="og-password">Kata sandi</Label>
                  <Input id="og-password" readOnly type="password" value="contoh-sandi" />
                </div>
                <Button className="w-full min-h-11" type="button">
                  Masuk
                </Button>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
