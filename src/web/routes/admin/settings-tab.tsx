import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircleIcon,
  Calendar03Icon,
  Delete02Icon,
  PlusSignIcon,
  Upload01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { WEEKDAY_LABELS, WEEKDAYS, type Weekday } from "@shared/domain";
import {
  type HolidayEntry,
  type SchoolSettings,
  type UpdateSchoolSettingsInput,
  UpdateSchoolSettingsSchema,
  type UpsertHolidayInput,
  UpsertHolidayInputSchema,
} from "@shared/schemas";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { apiClient, readApiErrorMessage, readCsrfToken } from "@/lib/api";
import { DEFAULT_LANDSCAPE_LOGO_SRC } from "@/lib/brand-assets";

const COMMON_TIMEZONES = ["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura"] as const;

export function SettingsTab() {
  const queryClient = useQueryClient();
  const baseId = useId();
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [holidayError, setHolidayError] = useState<string | null>(null);
  const [uploadingSlot, setUploadingSlot] = useState<"landscape" | "square" | null>(null);

  const settingsQuery = useQuery({
    queryKey: ["admin", "settings"],
    queryFn: async () => {
      const response = await apiClient.api.admin.settings.$get();
      if (!response.ok) {
        throw new Error(await readApiErrorMessage(response, "Gagal memuat pengaturan sekolah."));
      }
      const data = (await response.json()) as { settings: SchoolSettings };
      return data.settings;
    },
  });

  const holidaysQuery = useQuery({
    queryKey: ["admin", "holidays"],
    queryFn: async () => {
      const response = await apiClient.api.admin.holidays.$get();
      if (!response.ok) {
        throw new Error(await readApiErrorMessage(response, "Gagal memuat daftar hari libur."));
      }
      const data = (await response.json()) as { holidays: HolidayEntry[] };
      return data.holidays;
    },
  });

  const settingsForm = useForm<UpdateSchoolSettingsInput>({
    resolver: zodResolver(UpdateSchoolSettingsSchema),
    mode: "onTouched",
    defaultValues: {
      schoolName: "SMP Negeri 1 Dawe Kudus",
      timezone: "Asia/Jakarta",
      lateThresholdTime: "07:00",
      effectiveDays: ["mon", "tue", "wed", "thu", "fri", "sat"],
      academicYear: "2026/2027",
      logoLandscapeKey: null,
      logoSquareKey: null,
    },
  });

  useEffect(() => {
    if (settingsQuery.data) {
      settingsForm.reset({
        schoolName: settingsQuery.data.schoolName,
        timezone: settingsQuery.data.timezone,
        lateThresholdTime: settingsQuery.data.lateThresholdTime,
        effectiveDays: settingsQuery.data.effectiveDays,
        academicYear: settingsQuery.data.academicYear,
        logoLandscapeKey: settingsQuery.data.logoLandscapeKey,
        logoSquareKey: settingsQuery.data.logoSquareKey,
      });
    }
  }, [settingsQuery.data, settingsForm]);

  const holidayForm = useForm<UpsertHolidayInput>({
    resolver: zodResolver(UpsertHolidayInputSchema),
    mode: "onTouched",
    defaultValues: {
      date: "",
      name: "",
    },
  });

  const saveSettingsMutation = useMutation({
    mutationFn: async (values: UpdateSchoolSettingsInput) => {
      const response = await apiClient.api.admin.settings.$put({ json: values });
      if (!response.ok) {
        throw new Error(await readApiErrorMessage(response, "Gagal menyimpan pengaturan sekolah."));
      }
      return (await response.json()) as { settings: SchoolSettings };
    },
    onSuccess: async (data) => {
      setSettingsError(null);
      queryClient.setQueryData(["admin", "settings"], data.settings);
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      toast.success("Pengaturan sekolah berhasil disimpan.");
    },
    onError: (error) => {
      setSettingsError(error.message);
    },
  });

  const addHolidayMutation = useMutation({
    mutationFn: async (values: UpsertHolidayInput) => {
      const response = await apiClient.api.admin.holidays.$post({ json: values });
      if (!response.ok) {
        throw new Error(await readApiErrorMessage(response, "Gagal menyimpan hari libur."));
      }
      return response.json();
    },
    onSuccess: async () => {
      setHolidayError(null);
      holidayForm.reset({ date: "", name: "" });
      await queryClient.invalidateQueries({ queryKey: ["admin", "holidays"] });
      toast.success("Hari libur ditambahkan ke kalender sekolah.");
    },
    onError: (error) => {
      setHolidayError(error.message);
    },
  });

  const deleteHolidayMutation = useMutation({
    mutationFn: async (date: string) => {
      const response = await apiClient.api.admin.holidays[":date"].$delete({
        param: { date },
      });
      if (!response.ok) {
        throw new Error(await readApiErrorMessage(response, "Gagal menghapus hari libur."));
      }
      return response.json();
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin", "holidays"] });
      toast.success("Hari libur dihapus.");
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });

  async function handleLogoUpload(slot: "landscape" | "square", file: File | undefined) {
    if (!file || !settingsQuery.data) {
      return;
    }

    const extByType: Record<string, string> = {
      "image/png": "png",
      "image/jpeg": "jpg",
      "image/webp": "webp",
      "image/svg+xml": "svg",
    };
    const ext = extByType[file.type];
    if (!ext) {
      toast.error("Format logo harus PNG, JPEG, WebP, atau SVG.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Ukuran berkas logo maksimal 2 MB.");
      return;
    }

    const filename = slot === "landscape" ? `logo-prima-landscape.${ext}` : `logo-spensada.${ext}`;
    setUploadingSlot(slot);
    try {
      const csrf = readCsrfToken();

      const uploadResponse = await fetch(
        `/api/admin/assets/school/${encodeURIComponent(filename)}`,
        {
          method: "PUT",
          credentials: "include",
          headers: {
            "Content-Type": file.type,
            ...(csrf ? { "x-csrf-token": csrf } : {}),
          },
          body: file,
        },
      );

      if (!uploadResponse.ok) {
        throw new Error(
          await readApiErrorMessage(uploadResponse, "Logo gagal diunggah. Coba lagi."),
        );
      }

      const uploaded = (await uploadResponse.json()) as { key: string; url: string };
      const current = settingsQuery.data;
      const updatedPayload: UpdateSchoolSettingsInput = {
        ...current,
        logoLandscapeKey: slot === "landscape" ? uploaded.key : current.logoLandscapeKey,
        logoSquareKey: slot === "square" ? uploaded.key : current.logoSquareKey,
      };

      await saveSettingsMutation.mutateAsync(updatedPayload);
      toast.success("Logo sekolah sudah tersimpan.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal mengunggah logo sekolah.");
    } finally {
      setUploadingSlot(null);
    }
  }

  if (settingsQuery.isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-56 w-full" />
        <Skeleton className="h-44 w-full" />
      </div>
    );
  }

  if (settingsQuery.isError) {
    return (
      <div
        role="alert"
        className="flex items-start gap-2.5 rounded-xl border border-rose-700/25 bg-rose-50 px-5 py-4 text-sm text-rose-900"
      >
        <HugeiconsIcon icon={AlertCircleIcon} size={18} strokeWidth={2} aria-hidden="true" />
        <span>{settingsQuery.error.message}</span>
      </div>
    );
  }

  const landscapeKey = settingsQuery.data?.logoLandscapeKey;
  const squareKey = settingsQuery.data?.logoSquareKey;

  return (
    <div className="grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <div className="space-y-6">
        <section
          aria-labelledby={`${baseId}-school-heading`}
          className="rounded-xl border border-border bg-surface p-5 sm:p-6"
        >
          <div className="mb-5 space-y-1">
            <h2
              id={`${baseId}-school-heading`}
              className="text-lg font-semibold tracking-tight text-foreground"
            >
              Identitas, zona waktu, dan jam batas
            </h2>
            <p className="text-sm text-muted-foreground">
              Kedatangan tepat pada jam batas tetap berstatus <strong>Hadir</strong>; status{" "}
              <strong>Terlambat</strong> berlaku setelah melewati jam batas.
            </p>
          </div>

          {settingsError && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-lg border border-rose-700/25 bg-rose-50 px-4 py-3 text-sm text-rose-900"
            >
              <HugeiconsIcon icon={AlertCircleIcon} size={18} strokeWidth={2} aria-hidden="true" />
              <span>{settingsError}</span>
            </div>
          )}

          <form
            onSubmit={settingsForm.handleSubmit((values) => saveSettingsMutation.mutate(values))}
            className="space-y-4"
            noValidate
          >
            <div className="space-y-1.5">
              <Label htmlFor={`${baseId}-school-name`}>Nama sekolah</Label>
              <Input
                id={`${baseId}-school-name`}
                aria-invalid={Boolean(settingsForm.formState.errors.schoolName)}
                {...settingsForm.register("schoolName")}
              />
              {settingsForm.formState.errors.schoolName && (
                <p className="text-xs text-rose-800">
                  {settingsForm.formState.errors.schoolName.message}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor={`${baseId}-academic-year`}>Tahun ajaran aktif</Label>
                <Input
                  id={`${baseId}-academic-year`}
                  placeholder="2026/2027"
                  className="tabular-nums"
                  aria-invalid={Boolean(settingsForm.formState.errors.academicYear)}
                  {...settingsForm.register("academicYear")}
                />
                {settingsForm.formState.errors.academicYear && (
                  <p className="text-xs text-rose-800">
                    {settingsForm.formState.errors.academicYear.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor={`${baseId}-late-threshold`}>Jam batas terlambat (JJ:mm)</Label>
                <Input
                  id={`${baseId}-late-threshold`}
                  type="time"
                  className="tabular-nums"
                  aria-invalid={Boolean(settingsForm.formState.errors.lateThresholdTime)}
                  {...settingsForm.register("lateThresholdTime")}
                />
                {settingsForm.formState.errors.lateThresholdTime && (
                  <p className="text-xs text-rose-800">
                    {settingsForm.formState.errors.lateThresholdTime.message}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={`${baseId}-timezone`}>Zona waktu</Label>
              <Input
                id={`${baseId}-timezone`}
                list={`${baseId}-timezone-options`}
                placeholder="Asia/Jakarta"
                aria-invalid={Boolean(settingsForm.formState.errors.timezone)}
                {...settingsForm.register("timezone")}
              />
              <datalist id={`${baseId}-timezone-options`}>
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz} value={tz} />
                ))}
              </datalist>
              {settingsForm.formState.errors.timezone && (
                <p className="text-xs text-rose-800">
                  {settingsForm.formState.errors.timezone.message}
                </p>
              )}
            </div>

            <Controller
              control={settingsForm.control}
              name="effectiveDays"
              render={({ field }) => {
                const toggleDay = (day: Weekday, checked: boolean) => {
                  const next = checked
                    ? Array.from(new Set([...field.value, day]))
                    : field.value.filter((item) => item !== day);
                  field.onChange(next);
                };

                return (
                  <fieldset className="space-y-2.5 pt-1">
                    <legend className="text-sm font-medium text-foreground">
                      Hari efektif mingguan
                    </legend>
                    <div className="flex flex-wrap gap-x-5 gap-y-2.5">
                      {WEEKDAYS.map((day) => {
                        const checked = field.value.includes(day);
                        const id = `${baseId}-day-${day}`;
                        return (
                          <div key={day} className="flex items-center gap-2">
                            <Checkbox
                              id={id}
                              checked={checked}
                              onCheckedChange={(value) => toggleDay(day, value === true)}
                            />
                            <Label htmlFor={id} className="cursor-pointer font-normal">
                              {WEEKDAY_LABELS[day]}
                            </Label>
                          </div>
                        );
                      })}
                    </div>
                    {settingsForm.formState.errors.effectiveDays && (
                      <p className="text-xs text-rose-800">
                        {settingsForm.formState.errors.effectiveDays.message}
                      </p>
                    )}
                  </fieldset>
                );
              }}
            />

            <div className="pt-2">
              <Button type="submit" disabled={saveSettingsMutation.isPending}>
                {saveSettingsMutation.isPending ? "Menyimpan…" : "Simpan pengaturan sekolah"}
              </Button>
            </div>
          </form>
        </section>

        <section
          aria-labelledby={`${baseId}-assets-heading`}
          className="rounded-xl border border-border bg-surface p-5 sm:p-6"
        >
          <div className="mb-4 space-y-1">
            <h2
              id={`${baseId}-assets-heading`}
              className="text-lg font-semibold tracking-tight text-foreground"
            >
              Logo sekolah
            </h2>
            <p className="text-sm text-muted-foreground">
              Unggah logo persegi atau landscape. Maksimal 2 MB per berkas. Jika belum ada unggahan,
              aplikasi memakai berkas resmi yang sudah tersimpan.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2.5 rounded-lg border border-border bg-surface-subtle/50 p-4">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-foreground">Logo landscape PRIMA</p>
                <p className="text-xs text-muted-foreground">
                  Untuk halaman masuk, PDF, dan flyer.
                </p>
              </div>
              <img
                src={
                  landscapeKey
                    ? `/api/assets/school/${encodeURIComponent(landscapeKey.replace(/^school-assets\//, ""))}`
                    : DEFAULT_LANDSCAPE_LOGO_SRC
                }
                alt="Pratinjau logo PRIMA landscape"
                className="h-auto w-full max-w-[16rem] rounded border border-border bg-surface p-1 object-contain"
              />
              <Label
                htmlFor={`${baseId}-upload-landscape`}
                className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted/70"
              >
                <HugeiconsIcon icon={Upload01Icon} size={15} strokeWidth={2} aria-hidden="true" />
                {uploadingSlot === "landscape" ? "Mengunggah…" : "Pilih berkas logo"}
              </Label>
              <input
                id={`${baseId}-upload-landscape`}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="sr-only"
                disabled={uploadingSlot !== null}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  void handleLogoUpload("landscape", file);
                }}
              />
            </div>

            <div className="space-y-2.5 rounded-lg border border-border bg-surface-subtle/50 p-4">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-foreground">Lambang persegi</p>
                <p className="text-xs text-muted-foreground">Untuk navigasi ringkas dan ikon.</p>
              </div>
              {squareKey && (
                <img
                  src={`/api/assets/school/${encodeURIComponent(squareKey.replace(/^school-assets\//, ""))}`}
                  alt="Pratinjau lambang SMP 1 Dawe persegi"
                  className="size-12 rounded border border-border bg-surface p-1 object-contain"
                />
              )}
              <Label
                htmlFor={`${baseId}-upload-square`}
                className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted/70"
              >
                <HugeiconsIcon icon={Upload01Icon} size={15} strokeWidth={2} aria-hidden="true" />
                {uploadingSlot === "square" ? "Mengunggah…" : "Pilih berkas lambang"}
              </Label>
              <input
                id={`${baseId}-upload-square`}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="sr-only"
                disabled={uploadingSlot !== null}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  void handleLogoUpload("square", file);
                }}
              />
            </div>
          </div>
        </section>
      </div>

      <section
        aria-labelledby={`${baseId}-holiday-heading`}
        className="h-fit rounded-xl border border-border bg-surface p-5 sm:p-6"
      >
        <div className="mb-5 space-y-1">
          <h2
            id={`${baseId}-holiday-heading`}
            className="text-lg font-semibold tracking-tight text-foreground"
          >
            Kalender hari libur
          </h2>
          <p className="text-sm text-muted-foreground">
            Pemindaian QR dan pencatatan manual ditolak otomatis pada tanggal yang terdaftar sebagai
            hari libur sekolah.
          </p>
        </div>

        {holidayError && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2 rounded-lg border border-rose-700/25 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-900"
          >
            <HugeiconsIcon icon={AlertCircleIcon} size={16} strokeWidth={2} aria-hidden="true" />
            <span>{holidayError}</span>
          </div>
        )}

        <form
          onSubmit={holidayForm.handleSubmit((values) => addHolidayMutation.mutate(values))}
          className="space-y-3 border-b border-border pb-5"
          noValidate
        >
          <div className="space-y-1.5">
            <Label htmlFor={`${baseId}-holiday-date`}>Tanggal libur</Label>
            <Input
              id={`${baseId}-holiday-date`}
              type="date"
              className="tabular-nums"
              aria-invalid={Boolean(holidayForm.formState.errors.date)}
              {...holidayForm.register("date")}
            />
            {holidayForm.formState.errors.date && (
              <p className="text-xs text-rose-800">{holidayForm.formState.errors.date.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`${baseId}-holiday-name`}>Keterangan</Label>
            <Input
              id={`${baseId}-holiday-name`}
              placeholder="Contoh: Libur Semester Ganjil"
              aria-invalid={Boolean(holidayForm.formState.errors.name)}
              {...holidayForm.register("name")}
            />
            {holidayForm.formState.errors.name && (
              <p className="text-xs text-rose-800">{holidayForm.formState.errors.name.message}</p>
            )}
          </div>

          <Button type="submit" size="sm" disabled={addHolidayMutation.isPending}>
            <HugeiconsIcon icon={PlusSignIcon} size={15} strokeWidth={2} aria-hidden="true" />
            {addHolidayMutation.isPending ? "Menambahkan…" : "Tambah hari libur"}
          </Button>
        </form>

        <div className="pt-4">
          {holidaysQuery.isPending && <Skeleton className="h-24 w-full" />}
          {holidaysQuery.isSuccess && holidaysQuery.data.length === 0 && (
            <p className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
              <HugeiconsIcon icon={Calendar03Icon} size={18} strokeWidth={1.8} aria-hidden="true" />
              Belum ada hari libur. Tambah tanggal di atas jika sekolah libur.
            </p>
          )}
          {holidaysQuery.isSuccess && holidaysQuery.data.length > 0 && (
            <ul className="m-0 divide-y divide-border p-0 list-none">
              {holidaysQuery.data.map((holiday) => (
                <li
                  key={holiday.date}
                  className="flex items-center justify-between gap-3 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">{holiday.name}</p>
                    <div className="mt-0.5 flex items-center gap-2">
                      <Badge variant="default" className="tabular-nums text-[11px]">
                        {holiday.date}
                      </Badge>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Hapus hari libur ${holiday.name}`}
                    disabled={deleteHolidayMutation.isPending}
                    onClick={() => deleteHolidayMutation.mutate(holiday.date)}
                  >
                    <HugeiconsIcon
                      icon={Delete02Icon}
                      size={16}
                      strokeWidth={1.9}
                      aria-hidden="true"
                    />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
