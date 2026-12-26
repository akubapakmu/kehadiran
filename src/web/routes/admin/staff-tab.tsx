import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircleIcon,
  ArrowDown01Icon,
  ArrowUp01Icon,
  ArrowUpDownIcon,
  Edit02Icon,
  PlusSignIcon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { STAFF_ROLE_LABELS, STAFF_ROLES, type StaffRole } from "@shared/domain";
import {
  type CreateStaffInput,
  CreateStaffInputSchema,
  type StaffProfile,
  type UpdateStaffInput,
  UpdateStaffInputSchema,
} from "@shared/schemas";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  type SortingState,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { useId, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { apiClient, readApiErrorMessage } from "@/lib/api";

const idCollator = new Intl.Collator("id", { numeric: true, sensitivity: "base" });

const staffTableFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
});

const columnHelper = createColumnHelper<typeof staffTableFeatures, StaffProfile>();

function StaffFormDialog({
  open,
  onOpenChange,
  editingStaff,
  currentAdminUid,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingStaff: StaffProfile | null;
  currentAdminUid: string;
}) {
  const queryClient = useQueryClient();
  const baseId = useId();
  const [formError, setFormError] = useState<string | null>(null);
  const isEditing = Boolean(editingStaff);
  const isSelf = editingStaff?.uid === currentAdminUid;

  const createForm = useForm<CreateStaffInput>({
    resolver: zodResolver(CreateStaffInputSchema),
    mode: "onTouched",
    defaultValues: {
      name: "",
      username: "",
      password: "",
      allowedGoogleEmail: "",
      roles: ["duty_teacher"],
      active: true,
      homeroomClassName: "",
    },
  });

  const editForm = useForm<UpdateStaffInput>({
    resolver: zodResolver(UpdateStaffInputSchema),
    mode: "onTouched",
    values: editingStaff
      ? {
          name: editingStaff.name,
          username: editingStaff.username,
          password: "",
          allowedGoogleEmail: editingStaff.allowedGoogleEmail ?? "",
          roles: editingStaff.roles,
          active: editingStaff.active,
          homeroomClassName: editingStaff.homeroomClassName ?? "",
        }
      : undefined,
  });

  const createMutation = useMutation({
    mutationFn: async (values: CreateStaffInput) => {
      const response = await apiClient.api.admin.staff.$post({ json: values });
      if (!response.ok) {
        throw new Error(await readApiErrorMessage(response, "Gagal menambahkan akun staf."));
      }
      return response.json();
    },
    onSuccess: async () => {
      setFormError(null);
      createForm.reset();
      await queryClient.invalidateQueries({ queryKey: ["admin", "staff"] });
      toast.success("Akun staf berhasil ditambahkan.");
      onOpenChange(false);
    },
    onError: (error) => {
      setFormError(error.message);
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ uid, values }: { uid: string; values: UpdateStaffInput }) => {
      const response = await apiClient.api.admin.staff[":uid"].$patch({
        param: { uid },
        json: values,
      });
      if (!response.ok) {
        throw new Error(await readApiErrorMessage(response, "Gagal memperbarui akun staf."));
      }
      return response.json();
    },
    onSuccess: async () => {
      setFormError(null);
      await queryClient.invalidateQueries({ queryKey: ["admin", "staff"] });
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      toast.success("Perubahan akun staf berhasil disimpan.");
      onOpenChange(false);
    },
    onError: (error) => {
      setFormError(error.message);
    },
  });

  const watchedRoles = isEditing
    ? (editForm.watch("roles") ?? [])
    : (createForm.watch("roles") ?? []);
  const showHomeroomField = watchedRoles.includes("homeroom_teacher");
  const isSubmitting = createMutation.isPending || updateMutation.isPending;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setFormError(null);
        }
        onOpenChange(next);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEditing ? "Ubah akun staf" : "Tambah akun staf"}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Kosongkan kolom kata sandi bila tidak ingin mengganti sandi staf saat ini."
              : "Satu staf dapat memiliki beberapa peran sekaligus dan masuk dengan username atau email Google yang diizinkan."}
          </DialogDescription>
        </DialogHeader>

        {formError && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2 rounded-lg border border-rose-700/25 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-900"
          >
            <HugeiconsIcon icon={AlertCircleIcon} size={16} strokeWidth={2} aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        {!isEditing ? (
          <form
            onSubmit={createForm.handleSubmit((values) => createMutation.mutate(values))}
            className="space-y-4"
            noValidate
          >
            <div className="space-y-1.5">
              <Label htmlFor={`${baseId}-c-name`}>Nama lengkap</Label>
              <Input
                id={`${baseId}-c-name`}
                placeholder="Contoh: Budi Santoso, S.Pd."
                aria-invalid={Boolean(createForm.formState.errors.name)}
                {...createForm.register("name")}
              />
              {createForm.formState.errors.name && (
                <p className="text-xs text-rose-800">{createForm.formState.errors.name.message}</p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor={`${baseId}-c-user`}>Username unik</Label>
                <Input
                  id={`${baseId}-c-user`}
                  placeholder="budi.piket"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  aria-invalid={Boolean(createForm.formState.errors.username)}
                  {...createForm.register("username")}
                />
                {createForm.formState.errors.username && (
                  <p className="text-xs text-rose-800">
                    {createForm.formState.errors.username.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor={`${baseId}-c-pass`}>Kata sandi</Label>
                <Input
                  id={`${baseId}-c-pass`}
                  type="password"
                  autoComplete="new-password"
                  placeholder="Minimal 8 karakter"
                  aria-invalid={Boolean(createForm.formState.errors.password)}
                  {...createForm.register("password")}
                />
                {createForm.formState.errors.password && (
                  <p className="text-xs text-rose-800">
                    {createForm.formState.errors.password.message}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={`${baseId}-c-email`}>Email Google yang diizinkan (opsional)</Label>
              <Input
                id={`${baseId}-c-email`}
                type="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="budi@contoh-sekolah.sch.id"
                aria-invalid={Boolean(createForm.formState.errors.allowedGoogleEmail)}
                {...createForm.register("allowedGoogleEmail")}
              />
              {createForm.formState.errors.allowedGoogleEmail && (
                <p className="text-xs text-rose-800">
                  {createForm.formState.errors.allowedGoogleEmail.message}
                </p>
              )}
            </div>

            <Controller
              control={createForm.control}
              name="roles"
              render={({ field }) => (
                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium text-foreground">Peran staf</legend>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {STAFF_ROLES.map((role) => {
                      const checked = field.value.includes(role);
                      const id = `${baseId}-c-role-${role}`;
                      return (
                        <div key={role} className="flex items-center gap-2">
                          <Checkbox
                            id={id}
                            checked={checked}
                            onCheckedChange={(value) => {
                              const next =
                                value === true
                                  ? Array.from(new Set([...field.value, role]))
                                  : field.value.filter((item) => item !== role);
                              field.onChange(next);
                            }}
                          />
                          <Label htmlFor={id} className="cursor-pointer font-normal">
                            {STAFF_ROLE_LABELS[role]}
                          </Label>
                        </div>
                      );
                    })}
                  </div>
                  {createForm.formState.errors.roles && (
                    <p className="text-xs text-rose-800">
                      {createForm.formState.errors.roles.message}
                    </p>
                  )}
                </fieldset>
              )}
            />

            {showHomeroomField && (
              <div className="space-y-1.5">
                <Label htmlFor={`${baseId}-c-class`}>Kelas wali aktif (opsional)</Label>
                <Input
                  id={`${baseId}-c-class`}
                  placeholder="Contoh: 7A"
                  {...createForm.register("homeroomClassName")}
                />
                <p className="text-xs text-muted-foreground">
                  Menambahkan penugasan wali kelas pada tahun ajaran aktif. Daftar kelas dikelola di
                  halaman data siswa.
                </p>
              </div>
            )}

            <Controller
              control={createForm.control}
              name="active"
              render={({ field }) => (
                <div className="flex items-center gap-2 pt-1">
                  <Checkbox
                    id={`${baseId}-c-active`}
                    checked={field.value}
                    onCheckedChange={(value) => field.onChange(value === true)}
                  />
                  <Label htmlFor={`${baseId}-c-active`} className="cursor-pointer font-normal">
                    Akun aktif dan diizinkan masuk
                  </Label>
                </div>
              )}
            />

            <div className="flex justify-end gap-2 border-t border-border pt-4">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Menyimpan…" : "Tambah staf"}
              </Button>
            </div>
          </form>
        ) : (
          <form
            onSubmit={editForm.handleSubmit((values) => {
              if (!editingStaff) {
                return;
              }
              updateMutation.mutate({ uid: editingStaff.uid, values });
            })}
            className="space-y-4"
            noValidate
          >
            <div className="space-y-1.5">
              <Label htmlFor={`${baseId}-e-name`}>Nama lengkap</Label>
              <Input
                id={`${baseId}-e-name`}
                aria-invalid={Boolean(editForm.formState.errors.name)}
                {...editForm.register("name")}
              />
              {editForm.formState.errors.name && (
                <p className="text-xs text-rose-800">{editForm.formState.errors.name.message}</p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor={`${baseId}-e-user`}>Username unik</Label>
                <Input
                  id={`${baseId}-e-user`}
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  aria-invalid={Boolean(editForm.formState.errors.username)}
                  {...editForm.register("username")}
                />
                {editForm.formState.errors.username && (
                  <p className="text-xs text-rose-800">
                    {editForm.formState.errors.username.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor={`${baseId}-e-pass`}>Sandi baru (opsional)</Label>
                <Input
                  id={`${baseId}-e-pass`}
                  type="password"
                  autoComplete="new-password"
                  placeholder="Biarkan kosong jika tetap"
                  aria-invalid={Boolean(editForm.formState.errors.password)}
                  {...editForm.register("password")}
                />
                {editForm.formState.errors.password && (
                  <p className="text-xs text-rose-800">
                    {editForm.formState.errors.password.message}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={`${baseId}-e-email`}>Email Google yang diizinkan</Label>
              <Input
                id={`${baseId}-e-email`}
                type="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="Kosongkan untuk mencabut akses Google"
                aria-invalid={Boolean(editForm.formState.errors.allowedGoogleEmail)}
                {...editForm.register("allowedGoogleEmail")}
              />
              {editForm.formState.errors.allowedGoogleEmail && (
                <p className="text-xs text-rose-800">
                  {editForm.formState.errors.allowedGoogleEmail.message}
                </p>
              )}
            </div>

            <Controller
              control={editForm.control}
              name="roles"
              render={({ field }) => {
                const valueList = field.value ?? [];
                return (
                  <fieldset className="space-y-2">
                    <legend className="text-sm font-medium text-foreground">Peran staf</legend>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {STAFF_ROLES.map((role) => {
                        const checked = valueList.includes(role);
                        const lockedSelfAdmin = isSelf && role === "admin";
                        const id = `${baseId}-e-role-${role}`;
                        return (
                          <div key={role} className="flex items-center gap-2">
                            <Checkbox
                              id={id}
                              checked={checked}
                              disabled={lockedSelfAdmin}
                              onCheckedChange={(value) => {
                                const next =
                                  value === true
                                    ? Array.from(new Set([...valueList, role]))
                                    : valueList.filter((item) => item !== role);
                                field.onChange(next);
                              }}
                            />
                            <Label htmlFor={id} className="cursor-pointer font-normal">
                              {STAFF_ROLE_LABELS[role]}
                            </Label>
                          </div>
                        );
                      })}
                    </div>
                    {editForm.formState.errors.roles && (
                      <p className="text-xs text-rose-800">
                        {editForm.formState.errors.roles.message}
                      </p>
                    )}
                  </fieldset>
                );
              }}
            />

            {showHomeroomField && (
              <div className="space-y-1.5">
                <Label htmlFor={`${baseId}-e-class`}>Kelas wali aktif (opsional)</Label>
                <Input
                  id={`${baseId}-e-class`}
                  placeholder="Contoh: 7A"
                  {...editForm.register("homeroomClassName")}
                />
              </div>
            )}

            <Controller
              control={editForm.control}
              name="active"
              render={({ field }) => (
                <div className="flex items-center gap-2 pt-1">
                  <Checkbox
                    id={`${baseId}-e-active`}
                    checked={Boolean(field.value)}
                    disabled={isSelf}
                    onCheckedChange={(value) => field.onChange(value === true)}
                  />
                  <Label htmlFor={`${baseId}-e-active`} className="cursor-pointer font-normal">
                    Akun aktif dan diizinkan masuk
                  </Label>
                </div>
              )}
            />

            <div className="flex justify-end gap-2 border-t border-border pt-4">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Menyimpan…" : "Simpan perubahan"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

const EMPTY_STAFF: StaffProfile[] = [];

export function StaffTab({ currentAdminUid }: { currentAdminUid: string }) {
  const queryClient = useQueryClient();
  const baseId = useId();
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | StaffRole>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [sorting, setSorting] = useState<SortingState>([{ id: "name", desc: false }]);
  const [sortStatusText, setSortStatusText] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffProfile | null>(null);

  const staffQuery = useQuery({
    queryKey: ["admin", "staff"],
    queryFn: async () => {
      const response = await apiClient.api.admin.staff.$get();
      if (!response.ok) {
        throw new Error(await readApiErrorMessage(response, "Gagal memuat daftar akun staf."));
      }
      const data = (await response.json()) as { staff: StaffProfile[] };
      return data.staff;
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: async ({ uid, active }: { uid: string; active: boolean }) => {
      const response = await apiClient.api.admin.staff[":uid"].$patch({
        param: { uid },
        json: { active },
      });
      if (!response.ok) {
        throw new Error(await readApiErrorMessage(response, "Gagal memperbarui status staf."));
      }
      return response.json();
    },
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({ queryKey: ["admin", "staff"] });
      toast.success(variables.active ? "Akun staf diaktifkan." : "Akun staf dinonaktifkan.");
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });

  const filteredStaff = useMemo(() => {
    const source = staffQuery.data ?? EMPTY_STAFF;
    const query = searchQuery.trim().toLowerCase();

    return source.filter((staff) => {
      if (roleFilter !== "all" && !staff.roles.includes(roleFilter)) {
        return false;
      }
      if (statusFilter === "active" && !staff.active) {
        return false;
      }
      if (statusFilter === "inactive" && staff.active) {
        return false;
      }
      if (query) {
        const haystack = [
          staff.name,
          staff.username,
          staff.allowedGoogleEmail ?? "",
          staff.homeroomClassName ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(query)) {
          return false;
        }
      }
      return true;
    });
  }, [staffQuery.data, searchQuery, roleFilter, statusFilter]);

  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor("name", {
          header: "Staf",
          enableSorting: true,
          sortFn: (rowA, rowB) => idCollator.compare(rowA.original.name, rowB.original.name),
          cell: ({ row }) => (
            <div className="min-w-[10rem]">
              <p className="font-medium text-foreground">{row.original.name}</p>
              <p className="text-xs text-muted-foreground">@{row.original.username}</p>
            </div>
          ),
        }),
        columnHelper.display({
          id: "roles",
          header: "Peran dan kelas wali",
          cell: ({ row }) => (
            <div className="flex flex-wrap gap-1.5">
              {row.original.roles.map((role) => (
                <Badge key={role} variant="default" className="text-[11px]">
                  {STAFF_ROLE_LABELS[role]}
                </Badge>
              ))}
              {row.original.homeroomClassName && (
                <Badge variant="success" className="text-[11px]">
                  Kelas {row.original.homeroomClassName}
                </Badge>
              )}
            </div>
          ),
        }),
        columnHelper.display({
          id: "auth",
          header: "Metode masuk",
          cell: ({ row }) => (
            <div className="space-y-0.5 text-xs">
              <p className="text-foreground">
                {[
                  row.original.hasPassword ? "Sandi" : null,
                  row.original.allowedGoogleEmail ? "Google" : null,
                ]
                  .filter(Boolean)
                  .join(" + ") || "Belum diatur"}
              </p>
              {row.original.allowedGoogleEmail && (
                <p className="max-w-[14rem] truncate text-muted-foreground">
                  {row.original.allowedGoogleEmail}
                </p>
              )}
            </div>
          ),
        }),
        columnHelper.accessor((row) => (row.active ? 1 : 0), {
          id: "active",
          header: "Status",
          enableSorting: true,
          cell: ({ row }) => (
            <Badge variant={row.original.active ? "success" : "danger"}>
              {row.original.active ? "Aktif" : "Nonaktif"}
            </Badge>
          ),
        }),
        columnHelper.display({
          id: "actions",
          header: "Tindakan",
          cell: ({ row }) => {
            const isSelf = row.original.uid === currentAdminUid;
            return (
              <div className="flex items-center justify-end gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setEditingStaff(row.original);
                    setDialogOpen(true);
                  }}
                >
                  <HugeiconsIcon icon={Edit02Icon} size={14} strokeWidth={2} aria-hidden="true" />
                  Ubah
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={isSelf || toggleActiveMutation.isPending}
                  onClick={() =>
                    toggleActiveMutation.mutate({
                      uid: row.original.uid,
                      active: !row.original.active,
                    })
                  }
                >
                  {row.original.active ? "Nonaktifkan" : "Aktifkan"}
                </Button>
              </div>
            );
          },
        }),
      ]),
    [currentAdminUid, toggleActiveMutation],
  );

  const table = useTable({
    features: staffTableFeatures,
    columns,
    data: filteredStaff,
    state: { sorting },
    onSortingChange: (updater) => {
      const next = typeof updater === "function" ? updater(sorting) : updater;
      setSorting(next);
      const primary = next[0];
      if (primary) {
        const label = primary.id === "active" ? "Status" : "Staf";
        const dirLabel = primary.desc ? "menurun" : "menaik";
        setSortStatusText(
          `Diurutkan berdasarkan ${label} (${dirLabel}), ${filteredStaff.length} baris.`,
        );
      }
    },
  });

  const hasActiveFilters =
    searchQuery.trim().length > 0 || roleFilter !== "all" || statusFilter !== "all";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <search
          aria-label="Filter daftar akun staf"
          className="grid w-full grid-cols-1 items-end gap-3 min-[360px]:grid-cols-2 sm:flex sm:w-auto sm:flex-1 sm:flex-wrap"
        >
          <div className="min-[360px]:col-span-2 sm:min-w-[14rem] sm:flex-1 space-y-1">
            <Label htmlFor={`${baseId}-search`}>Cari staf</Label>
            <div className="relative">
              <HugeiconsIcon
                icon={Search01Icon}
                size={16}
                strokeWidth={2}
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                id={`${baseId}-search`}
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Nama, username, email, atau kelas…"
                className="pl-9"
              />
            </div>
          </div>

          <div className="space-y-1 sm:w-44">
            <Label htmlFor={`${baseId}-role`}>Peran</Label>
            <select
              id={`${baseId}-role`}
              value={roleFilter}
              onChange={(event) => setRoleFilter(event.target.value as "all" | StaffRole)}
              className="flex min-h-11 w-full rounded-lg border border-border-strong bg-surface px-3 pr-7 text-base text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30 sm:text-sm"
            >
              <option value="all">Semua peran</option>
              {STAFF_ROLES.map((role) => (
                <option key={role} value={role}>
                  {STAFF_ROLE_LABELS[role]}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1 sm:w-44">
            <Label htmlFor={`${baseId}-status`}>Status</Label>
            <select
              id={`${baseId}-status`}
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value as "all" | "active" | "inactive")
              }
              className="flex min-h-11 w-full rounded-lg border border-border-strong bg-surface px-3 pr-7 text-base text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30 sm:text-sm"
            >
              <option value="all">Semua status</option>
              <option value="active">Aktif</option>
              <option value="inactive">Nonaktif</option>
            </select>
          </div>

          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-[360px]:col-span-2 min-h-11 justify-self-start sm:col-span-1"
              onClick={() => {
                setSearchQuery("");
                setRoleFilter("all");
                setStatusFilter("all");
              }}
            >
              Hapus filter
            </Button>
          )}
        </search>

        <Button
          onClick={() => {
            setEditingStaff(null);
            setDialogOpen(true);
          }}
        >
          <HugeiconsIcon icon={PlusSignIcon} size={16} strokeWidth={2} aria-hidden="true" />
          Tambah staf
        </Button>
      </div>

      <p role="status" className="sr-only">
        {sortStatusText}
      </p>

      {staffQuery.isPending && <Skeleton className="h-64 w-full" />}

      {staffQuery.isError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-700/25 bg-rose-50 px-5 py-4 text-sm text-rose-900"
        >
          <HugeiconsIcon icon={AlertCircleIcon} size={18} strokeWidth={2} aria-hidden="true" />
          <span>{staffQuery.error.message}</span>
        </div>
      )}

      {staffQuery.isSuccess && (
        <section
          // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users need focusable scroll region for wide tables
          tabIndex={0}
          aria-labelledby={`${baseId}-table-caption`}
          className="overflow-x-auto rounded-xl border border-border bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <table className="w-full min-w-[46rem] border-collapse text-left text-sm">
            <caption
              id={`${baseId}-table-caption`}
              className="border-b border-border px-4 py-3 text-left text-xs font-medium text-muted-foreground"
            >
              Menampilkan{" "}
              <span className="tabular-nums text-foreground">{filteredStaff.length}</span> dari{" "}
              <span className="tabular-nums text-foreground">{staffQuery.data.length}</span> akun
              staf
            </caption>
            <thead className="bg-surface-subtle">
              {table.getHeaderGroups().map((group) => (
                <tr key={group.id} className="border-b border-border">
                  {group.headers.map((header) => {
                    const canSort = header.column.getCanSort();
                    const sortDir = header.column.getIsSorted();
                    const ariaSort =
                      sortDir === "asc"
                        ? "ascending"
                        : sortDir === "desc"
                          ? "descending"
                          : undefined;

                    return (
                      <th
                        key={header.id}
                        scope="col"
                        aria-sort={ariaSort}
                        className={
                          header.id === "actions"
                            ? "px-4 py-3 text-right text-xs font-semibold text-muted-foreground"
                            : canSort
                              ? "p-0 text-xs font-semibold text-muted-foreground"
                              : "px-4 py-3 text-xs font-semibold text-muted-foreground"
                        }
                      >
                        {header.isPlaceholder ? null : canSort ? (
                          <button
                            type="button"
                            aria-description="Dapat diurutkan"
                            onClick={header.column.getToggleSortingHandler()}
                            className="flex min-h-10 w-full items-center gap-1.5 px-4 py-2.5 text-left text-xs font-semibold text-foreground transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                          >
                            <table.FlexRender header={header} />
                            <HugeiconsIcon
                              icon={
                                sortDir === "asc"
                                  ? ArrowUp01Icon
                                  : sortDir === "desc"
                                    ? ArrowDown01Icon
                                    : ArrowUpDownIcon
                              }
                              size={14}
                              strokeWidth={2}
                              aria-hidden="true"
                              className={sortDir ? "text-primary" : "text-muted-foreground/70"}
                            />
                          </button>
                        ) : (
                          <table.FlexRender header={header} />
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-border">
              {table.getRowModel().rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-muted-foreground">
                    {hasActiveFilters
                      ? "Tidak ada akun staf yang sesuai dengan filter saat ini."
                      : "Belum ada akun staf. Tambah akun staf untuk mulai."}
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <tr key={row.id} className="transition-colors hover:bg-surface-subtle/40">
                    {row.getAllCells().map((cell) => (
                      <td
                        key={cell.id}
                        className={
                          cell.column.id === "actions"
                            ? "px-4 py-3 text-right align-middle"
                            : "px-4 py-3 align-middle"
                        }
                      >
                        <table.FlexRender cell={cell} />
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>
      )}

      <StaffFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editingStaff={editingStaff}
        currentAdminUid={currentAdminUid}
      />
    </div>
  );
}
