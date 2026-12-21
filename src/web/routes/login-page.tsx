import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircleIcon,
  InformationCircleIcon,
  LockPasswordIcon,
  Shield01Icon,
  ViewIcon,
  ViewOffIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  type BootstrapAdminInput,
  BootstrapAdminInputSchema,
  type UsernameLoginInput,
  UsernameLoginInputSchema,
} from "@shared/schemas";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useId, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { BrandMark } from "@/components/ui/brand-mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { apiClient, readApiErrorMessage, setCsrfToken } from "@/lib/api";
import {
  fetchMe,
  getDefaultRouteForRoles,
  meQueryOptions,
  setupStatusQueryOptions,
} from "@/lib/auth";
import { isGoogleAuthConfigured } from "@/lib/env";
import { signInWithGoogleForIdToken, signOutFirebaseClient } from "@/lib/firebase-auth";

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.39 3.62v3.01h3.87c2.26-2.08 3.58-5.15 3.58-8.84Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.87-3.01c-1.07.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.28v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.28A7.2 7.2 0 0 1 4.89 12c0-.79.14-1.56.38-2.28v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.38l3.99-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l3.99 3.1c.95-2.85 3.6-4.96 6.73-4.96Z"
      />
    </svg>
  );
}

function BootstrapAdminForm({ onSuccess }: { onSuccess: () => Promise<void> }) {
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [verifyingGoogle, setVerifyingGoogle] = useState(false);
  const [verifiedGoogleToken, setVerifiedGoogleToken] = useState<string>("");
  const baseId = useId();

  const form = useForm<BootstrapAdminInput>({
    resolver: zodResolver(BootstrapAdminInputSchema),
    mode: "onTouched",
    defaultValues: {
      schoolName: "SMP Negeri 1 Dawe Kudus",
      adminName: "",
      username: "",
      password: "",
      allowedGoogleEmail: "",
      googleIdToken: "",
    },
  });

  async function handlePickGoogleEmail() {
    setFormError(null);
    setVerifyingGoogle(true);
    try {
      const result = await signInWithGoogleForIdToken();
      if (result.email) {
        form.setValue("allowedGoogleEmail", result.email, { shouldValidate: true });
      }
      setVerifiedGoogleToken(result.idToken);
      form.setValue("googleIdToken", result.idToken);
      toast.success("Email Google Admin pertama berhasil diverifikasi.");
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Gagal memverifikasi akun Google.");
    } finally {
      setVerifyingGoogle(false);
    }
  }

  async function onSubmit(values: BootstrapAdminInput) {
    setFormError(null);
    const response = await apiClient.api.auth.setup.$post({
      json: {
        ...values,
        googleIdToken: verifiedGoogleToken || undefined,
      },
    });

    if (!response.ok) {
      setFormError(
        await readApiErrorMessage(response, "Gagal membuat akun Admin pertama. Periksa data Anda."),
      );
      return;
    }

    const data = await response.json();
    setCsrfToken(data.csrfToken);
    toast.success("Akun Admin pertama berhasil dibuat dan setup awal dikunci.");
    await onSuccess();
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="rounded-lg border border-sky-700/20 bg-sky-50 px-4 py-3 text-sm text-sky-950">
        <div className="flex items-start gap-2.5">
          <HugeiconsIcon
            icon={Shield01Icon}
            size={18}
            strokeWidth={2}
            aria-hidden="true"
            className="mt-0.5 shrink-0 text-sky-800"
          />
          <p className="leading-relaxed">
            Belum ada akun staf terdaftar. Lengkapi formulir ini untuk membuat akun Admin pertama.
            Setelah tersimpan, halaman setup ini terkunci otomatis.
          </p>
        </div>
      </div>

      {formError && (
        <div
          role="alert"
          aria-live="assertive"
          className="flex items-start gap-2.5 rounded-lg border border-rose-700/25 bg-rose-50 px-4 py-3 text-sm text-rose-900"
        >
          <HugeiconsIcon
            icon={AlertCircleIcon}
            size={18}
            strokeWidth={2}
            aria-hidden="true"
            className="mt-0.5 shrink-0"
          />
          <span>{formError}</span>
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor={`${baseId}-school`}>Nama sekolah</Label>
        <Input
          id={`${baseId}-school`}
          autoComplete="organization"
          aria-invalid={Boolean(form.formState.errors.schoolName)}
          aria-describedby={form.formState.errors.schoolName ? `${baseId}-school-err` : undefined}
          {...form.register("schoolName")}
        />
        {form.formState.errors.schoolName && (
          <p id={`${baseId}-school-err`} className="text-xs text-rose-800">
            {form.formState.errors.schoolName.message}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${baseId}-name`}>Nama lengkap Admin</Label>
        <Input
          id={`${baseId}-name`}
          autoComplete="name"
          placeholder="Contoh: Rina Kusuma, S.Pd."
          aria-invalid={Boolean(form.formState.errors.adminName)}
          aria-describedby={form.formState.errors.adminName ? `${baseId}-name-err` : undefined}
          {...form.register("adminName")}
        />
        {form.formState.errors.adminName && (
          <p id={`${baseId}-name-err`} className="text-xs text-rose-800">
            {form.formState.errors.adminName.message}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${baseId}-username`}>Username Admin</Label>
        <Input
          id={`${baseId}-username`}
          autoComplete="username"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="admin.spensada"
          aria-invalid={Boolean(form.formState.errors.username)}
          aria-describedby={`${baseId}-username-help`}
          {...form.register("username")}
        />
        <p id={`${baseId}-username-help`} className="text-xs text-muted-foreground">
          Huruf kecil, angka, titik, garis bawah, atau tanda hubung (3–32 karakter).
        </p>
        {form.formState.errors.username && (
          <p className="text-xs text-rose-800">{form.formState.errors.username.message}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${baseId}-password`}>Kata sandi</Label>
        <div className="relative">
          <Input
            id={`${baseId}-password`}
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            className="pr-12"
            aria-invalid={Boolean(form.formState.errors.password)}
            aria-describedby={`${baseId}-password-help`}
            {...form.register("password")}
          />
          <button
            type="button"
            aria-pressed={showPassword}
            aria-label={showPassword ? "Sembunyikan sandi" : "Tampilkan sandi"}
            onClick={() => setShowPassword((value) => !value)}
            className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-r-lg text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <HugeiconsIcon
              icon={showPassword ? ViewOffIcon : ViewIcon}
              size={18}
              strokeWidth={1.9}
              aria-hidden="true"
            />
          </button>
        </div>
        <p id={`${baseId}-password-help`} className="text-xs text-muted-foreground">
          Minimal 8 karakter.
        </p>
        {form.formState.errors.password && (
          <p className="text-xs text-rose-800">{form.formState.errors.password.message}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${baseId}-google`}>Email Google yang diizinkan (opsional)</Label>
        <Input
          id={`${baseId}-google`}
          type="email"
          autoComplete="email"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="admin@contoh-sekolah.sch.id"
          aria-invalid={Boolean(form.formState.errors.allowedGoogleEmail)}
          {...form.register("allowedGoogleEmail")}
        />
        {form.formState.errors.allowedGoogleEmail && (
          <p className="text-xs text-rose-800">
            {form.formState.errors.allowedGoogleEmail.message}
          </p>
        )}
        {isGoogleAuthConfigured && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-1"
            onClick={() => void handlePickGoogleEmail()}
            disabled={verifyingGoogle}
          >
            <GoogleIcon />
            {verifyingGoogle ? "Memverifikasi Google…" : "Ambil & verifikasi dari Google"}
          </Button>
        )}
      </div>

      <Button type="submit" className="w-full min-h-11" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting ? "Menyimpan akun Admin…" : "Simpan akun Admin pertama"}
      </Button>
    </form>
  );
}

export function LoginPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const baseId = useId();
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);

  const meQuery = useQuery(meQueryOptions);
  const setupQuery = useQuery(setupStatusQueryOptions);

  const loginForm = useForm<UsernameLoginInput>({
    resolver: zodResolver(UsernameLoginInputSchema),
    mode: "onTouched",
    defaultValues: {
      username: "",
      password: "",
    },
  });

  async function completeSignIn() {
    const me = await fetchMe();
    queryClient.setQueryData(["me"], me);
    await queryClient.invalidateQueries({ queryKey: ["setup-status"] });
    const destination = me ? getDefaultRouteForRoles(me.user.roles) : "/";
    await navigate({ to: destination, replace: true });
  }

  async function onSubmitUsername(values: UsernameLoginInput) {
    setAuthError(null);
    const response = await apiClient.api.auth.username.$post({
      json: values,
    });

    if (!response.ok) {
      setAuthError(
        await readApiErrorMessage(response, "Gagal masuk. Periksa kembali username dan sandi."),
      );
      return;
    }

    const data = await response.json();
    setCsrfToken(data.csrfToken);
    toast.success(`Selamat datang, ${data.user.name.replace(/\.+$/, "")}.`);
    await completeSignIn();
  }

  async function handleGoogleLogin() {
    setAuthError(null);
    setGoogleLoading(true);
    try {
      const { idToken } = await signInWithGoogleForIdToken();
      const response = await apiClient.api.auth.google.$post({
        json: { idToken },
      });

      if (!response.ok) {
        await signOutFirebaseClient();
        setAuthError(
          await readApiErrorMessage(
            response,
            "Email Google Anda belum diizinkan oleh Admin sekolah.",
          ),
        );
        return;
      }

      const data = await response.json();
      setCsrfToken(data.csrfToken);
      toast.success(`Berhasil masuk sebagai ${data.user.name.replace(/\.+$/, "")}.`);
      await completeSignIn();
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Gagal masuk menggunakan akun Google.");
    } finally {
      setGoogleLoading(false);
    }
  }

  useEffect(() => {
    if (meQuery.isSuccess && meQuery.data) {
      void navigate({ to: getDefaultRouteForRoles(meQuery.data.user.roles), replace: true });
    }
  }, [meQuery.isSuccess, meQuery.data, navigate]);

  if (meQuery.isSuccess && meQuery.data) {
    return null;
  }

  const needsBootstrap = setupQuery.data?.needsBootstrap === true;
  const serverConfigured = setupQuery.data ? setupQuery.data.configured : true;

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <div className="mx-auto grid min-h-dvh max-w-5xl grid-cols-1 items-center gap-8 px-5 py-10 lg:grid-cols-[1.05fr_minmax(0,26rem)] lg:gap-14">
        <section className="space-y-6">
          <BrandMark variant="compact" schoolName="SMP Negeri 1 Dawe Kudus" />
          <div className="space-y-3">
            <h1 className="max-w-[18ch] text-3xl font-semibold leading-tight tracking-[-0.025em] text-foreground sm:text-4xl">
              {needsBootstrap
                ? "Siapkan akun Admin sekolah pertama"
                : "Absensi kedatangan siswa berbasis QR NISN"}
            </h1>
            <p className="max-w-[54ch] text-sm leading-relaxed text-muted-foreground sm:text-base">
              {needsBootstrap
                ? "Satu sekolah, satu pintu data melalui Cloudflare Worker. Buat kredensial Admin pertama untuk mulai mengatur jam batas hadir dan akun staf."
                : "Masuk menggunakan username yang diberikan Admin atau akun Google sekolah yang sudah terdaftar untuk memindai QR, memantau absensi kelas, dan mengelola rekap."}
            </p>
          </div>
          <dl className="m-0 grid max-w-md grid-cols-2 gap-x-6 gap-y-4 border-t border-border pt-5 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">Pencatatan harian</dt>
              <dd className="m-0 mt-0.5 font-medium text-foreground">1 catatan per siswa</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Akses siswa</dt>
              <dd className="m-0 mt-0.5 font-medium text-foreground">Kartu QR tanpa akun</dd>
            </div>
          </dl>
        </section>

        <section
          aria-labelledby={`${baseId}-card-title`}
          className="w-full rounded-2xl border border-border bg-surface p-6 sm:p-7"
        >
          <div className="mb-5 space-y-1">
            <h2
              id={`${baseId}-card-title`}
              className="text-xl font-semibold tracking-tight text-foreground"
            >
              {needsBootstrap ? "Setup Awal Admin" : "Masuk Staf"}
            </h2>
            <p className="text-sm text-muted-foreground">
              {needsBootstrap
                ? "Hanya muncul saat daftar staf masih kosong."
                : "Gunakan akun staf aktif milik Anda."}
            </p>
          </div>

          {setupQuery.isPending && (
            <div className="space-y-4">
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
            </div>
          )}

          {setupQuery.isSuccess && !serverConfigured && (
            <div className="mb-5 rounded-lg border border-amber-700/25 bg-amber-50 px-4 py-3 text-sm text-amber-950">
              <div className="flex items-start gap-2.5">
                <HugeiconsIcon
                  icon={InformationCircleIcon}
                  size={18}
                  strokeWidth={2}
                  aria-hidden="true"
                  className="mt-0.5 shrink-0 text-amber-800"
                />
                <div className="space-y-1">
                  <p className="font-medium">Konfigurasi server belum lengkap</p>
                  <p className="text-xs leading-relaxed text-amber-900">
                    Lengkapi <code className="font-mono">FIREBASE_SERVICE_ACCOUNT_JSON</code>,{" "}
                    <code className="font-mono">FIREBASE_WEB_API_KEY</code>, dan{" "}
                    <code className="font-mono">SESSION_SECRET</code> pada Worker agar proses masuk
                    dan setup awal dapat dijalankan.
                  </p>
                </div>
              </div>
            </div>
          )}

          {(setupQuery.isError || setupQuery.data?.backendError) && (
            <div
              role="alert"
              className="mb-5 space-y-2.5 rounded-lg border border-rose-700/25 bg-rose-50 px-4 py-3 text-sm text-rose-900"
            >
              <div className="flex items-start gap-2.5">
                <HugeiconsIcon
                  icon={AlertCircleIcon}
                  size={18}
                  strokeWidth={2}
                  aria-hidden="true"
                  className="mt-0.5 shrink-0"
                />
                <div className="space-y-1">
                  <p className="font-medium">Gagal terhubung ke layanan Firestore</p>
                  <p className="text-xs leading-relaxed">
                    {setupQuery.data?.backendError?.message ||
                      setupQuery.error?.message ||
                      "Periksa konfigurasi Firebase Service Account dan database Firestore."}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void setupQuery.refetch()}
                disabled={setupQuery.isFetching}
              >
                {setupQuery.isFetching ? "Memeriksa…" : "Coba periksa ulang"}
              </Button>
            </div>
          )}

          {!setupQuery.isPending && needsBootstrap && (
            <BootstrapAdminForm onSuccess={completeSignIn} />
          )}

          {!setupQuery.isPending && !needsBootstrap && (
            <div className="space-y-5">
              {authError && (
                <div
                  role="alert"
                  aria-live="assertive"
                  className="flex items-start gap-2.5 rounded-lg border border-rose-700/25 bg-rose-50 px-4 py-3 text-sm text-rose-900"
                >
                  <HugeiconsIcon
                    icon={AlertCircleIcon}
                    size={18}
                    strokeWidth={2}
                    aria-hidden="true"
                    className="mt-0.5 shrink-0"
                  />
                  <span>{authError}</span>
                </div>
              )}

              <form
                onSubmit={loginForm.handleSubmit(onSubmitUsername)}
                className="space-y-4"
                noValidate
              >
                <div className="space-y-1.5">
                  <Label htmlFor={`${baseId}-username`}>Username</Label>
                  <Input
                    id={`${baseId}-username`}
                    autoComplete="username"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    enterKeyHint="next"
                    placeholder="Masukkan username staf"
                    aria-invalid={Boolean(loginForm.formState.errors.username)}
                    aria-describedby={
                      loginForm.formState.errors.username ? `${baseId}-username-err` : undefined
                    }
                    {...loginForm.register("username")}
                  />
                  {loginForm.formState.errors.username && (
                    <p id={`${baseId}-username-err`} className="text-xs text-rose-800">
                      {loginForm.formState.errors.username.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor={`${baseId}-password`}>Kata sandi</Label>
                  <div className="relative">
                    <Input
                      id={`${baseId}-password`}
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      enterKeyHint="done"
                      placeholder="Masukkan kata sandi"
                      className="pr-12"
                      aria-invalid={Boolean(loginForm.formState.errors.password)}
                      aria-describedby={
                        loginForm.formState.errors.password ? `${baseId}-password-err` : undefined
                      }
                      {...loginForm.register("password")}
                    />
                    <button
                      type="button"
                      aria-pressed={showPassword}
                      aria-label={showPassword ? "Sembunyikan sandi" : "Tampilkan sandi"}
                      onClick={() => setShowPassword((value) => !value)}
                      className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-r-lg text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <HugeiconsIcon
                        icon={showPassword ? ViewOffIcon : ViewIcon}
                        size={18}
                        strokeWidth={1.9}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                  {loginForm.formState.errors.password && (
                    <p id={`${baseId}-password-err`} className="text-xs text-rose-800">
                      {loginForm.formState.errors.password.message}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  className="w-full min-h-11"
                  disabled={loginForm.formState.isSubmitting || googleLoading}
                >
                  <HugeiconsIcon
                    icon={LockPasswordIcon}
                    size={16}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  {loginForm.formState.isSubmitting ? "Memverifikasi…" : "Masuk"}
                </Button>
              </form>

              <div className="relative flex items-center gap-3">
                <div className="h-px flex-1 bg-border" />
                <span className="text-xs text-muted-foreground">atau</span>
                <div className="h-px flex-1 bg-border" />
              </div>

              <div className="space-y-2">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full min-h-11"
                  disabled={googleLoading || !isGoogleAuthConfigured}
                  onClick={() => void handleGoogleLogin()}
                >
                  <GoogleIcon />
                  {googleLoading ? "Menghubungkan Google…" : "Masuk dengan Google"}
                </Button>
                {!isGoogleAuthConfigured && (
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Tombol Masuk dengan Google akan aktif setelah variabel{" "}
                    <code className="font-mono">VITE_FIREBASE_*</code> terisi saat build.
                  </p>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
