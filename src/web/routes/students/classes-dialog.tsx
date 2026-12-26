import {
  AlertCircleIcon,
  CheckmarkCircle02Icon,
  Delete02Icon,
  Edit02Icon,
  PlusSignIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { ClassSummary } from "@shared/students";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useId, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyIllustration } from "@/components/ui/empty-illustration";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiClient, readApiErrorMessage } from "@/lib/api";

interface ClassesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  classes: readonly ClassSummary[];
  academicYear: string;
  onClassMutated?: (change: { previousId: string; nextId: string | null }) => void;
}

export function ClassesDialog({
  open,
  onOpenChange,
  classes,
  academicYear,
  onClassMutated,
}: ClassesDialogProps) {
  const queryClient = useQueryClient();
  const baseId = useId();
  const [newClassName, setNewClassName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const createMutation = useMutation({
    mutationFn: async (name: string) => {
      const response = await apiClient.api.classes.$post({
        json: { name },
      });
      if (!response.ok) {
        throw new Error(await readApiErrorMessage(response, "Gagal menambahkan kelas."));
      }
      return response.json();
    },
    onSuccess: async (payload) => {
      setErrorMessage(null);
      setNewClassName("");
      await queryClient.invalidateQueries({ queryKey: ["classes"] });
      toast.success(`Kelas ${payload.class.name} berhasil ditambahkan.`);
    },
    onError: (error) => {
      setErrorMessage(error.message);
    },
  });

  const renameMutation = useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const response = await apiClient.api.classes[":id"].$patch({
        param: { id },
        json: { name },
      });
      if (!response.ok) {
        throw new Error(await readApiErrorMessage(response, "Gagal mengubah nama kelas."));
      }
      return response.json();
    },
    onSuccess: async (payload, variables) => {
      setErrorMessage(null);
      setEditingId(null);
      setEditingName("");
      onClassMutated?.({ previousId: variables.id, nextId: payload.class.id });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["classes"] }),
        queryClient.invalidateQueries({ queryKey: ["students"] }),
      ]);
      toast.success(`Nama kelas diperbarui menjadi ${payload.class.name}.`);
    },
    onError: (error) => {
      setErrorMessage(error.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await apiClient.api.classes[":id"].$delete({
        param: { id },
      });
      if (!response.ok) {
        throw new Error(await readApiErrorMessage(response, "Gagal menghapus kelas."));
      }
      return response.json();
    },
    onSuccess: async (_payload, deletedId) => {
      setErrorMessage(null);
      setConfirmDeleteId(null);
      onClassMutated?.({ previousId: deletedId, nextId: null });
      await queryClient.invalidateQueries({ queryKey: ["classes"] });
      toast.success("Kelas kosong berhasil dihapus.");
    },
    onError: (error) => {
      setErrorMessage(error.message);
    },
  });

  function handleCreateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = newClassName.trim();
    if (!trimmed) {
      setErrorMessage("Nama kelas wajib diisi.");
      return;
    }
    createMutation.mutate(trimmed);
  }

  function handleRenameSubmit(event: FormEvent<HTMLFormElement>, classId: string) {
    event.preventDefault();
    const trimmed = editingName.trim();
    if (!trimmed) {
      setErrorMessage("Nama kelas baru wajib diisi.");
      return;
    }
    renameMutation.mutate({ id: classId, name: trimmed });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setErrorMessage(null);
          setEditingId(null);
          setConfirmDeleteId(null);
        }
        onOpenChange(next);
      }}
    >
      <DialogContent className="w-[min(calc(100dvw-2rem),36rem)]">
        <DialogHeader>
          <DialogTitle>Kelola daftar kelas</DialogTitle>
          <DialogDescription>
            Tambah, ubah nama, atau hapus kelas kosong pada tahun ajaran aktif{" "}
            <span className="font-medium tabular-nums text-foreground">{academicYear}</span>.
            Perubahan nama kelas otomatis menyinkronkan data siswa tanpa mengubah riwayat absensi
            lama.
          </DialogDescription>
        </DialogHeader>

        {errorMessage && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2 rounded-lg border border-rose-700/25 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-900"
          >
            <HugeiconsIcon
              icon={AlertCircleIcon}
              size={16}
              strokeWidth={2}
              aria-hidden="true"
              className="mt-0.5 shrink-0"
            />
            <span>{errorMessage}</span>
          </div>
        )}

        <form
          onSubmit={handleCreateSubmit}
          aria-labelledby={`${baseId}-add-label`}
          className="mb-5 flex flex-col gap-2.5 sm:flex-row sm:items-end"
        >
          <div className="flex-1 space-y-1.5">
            <Label id={`${baseId}-add-label`} htmlFor={`${baseId}-new-class`}>
              Tambah kelas baru
            </Label>
            <Input
              id={`${baseId}-new-class`}
              name="className"
              value={newClassName}
              onChange={(event) => {
                setNewClassName(event.target.value);
                if (errorMessage) {
                  setErrorMessage(null);
                }
              }}
              placeholder="Contoh: 7A, 8B, atau 9C"
              maxLength={40}
              autoCorrect="off"
              spellCheck={false}
            />
          </div>
          <Button type="submit" className="min-h-11" disabled={createMutation.isPending}>
            <HugeiconsIcon icon={PlusSignIcon} size={16} strokeWidth={2} aria-hidden="true" />
            {createMutation.isPending ? "Menambahkan…" : "Tambah kelas"}
          </Button>
        </form>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>Daftar kelas terdaftar</span>
            <span className="tabular-nums">{classes.length} kelas</span>
          </div>

          {classes.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
              <EmptyIllustration
                src="/illustrations/empty-classes.png"
                alt="Papan nama kelas yang masih kosong."
                className="mb-4 max-w-[12rem]"
              />
              Belum ada kelas pada tahun ajaran {academicYear}. Tambah kelas di atas, atau impor
              data siswa dari berkas Excel.
            </div>
          ) : (
            <ul className="m-0 max-h-80 list-none divide-y divide-border overflow-y-auto rounded-xl border border-border p-0">
              {classes.map((cls) => {
                const isEditing = editingId === cls.id;
                const isConfirmingDelete = confirmDeleteId === cls.id;
                const hasStudents = cls.studentCount > 0;

                return (
                  <li key={cls.id} className="px-4 py-3">
                    {isEditing ? (
                      <form
                        onSubmit={(event) => handleRenameSubmit(event, cls.id)}
                        className="flex flex-wrap items-center gap-2"
                      >
                        <Label htmlFor={`${baseId}-edit-${cls.id}`} className="sr-only">
                          Nama baru untuk kelas {cls.name}
                        </Label>
                        <Input
                          id={`${baseId}-edit-${cls.id}`}
                          name="updatedClassName"
                          value={editingName}
                          onChange={(event) => setEditingName(event.target.value)}
                          maxLength={40}
                          autoCorrect="off"
                          spellCheck={false}
                          className="min-w-[10rem] flex-1"
                        />
                        <Button
                          type="submit"
                          size="sm"
                          className="min-h-11"
                          disabled={renameMutation.isPending}
                        >
                          <HugeiconsIcon
                            icon={CheckmarkCircle02Icon}
                            size={15}
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                          {renameMutation.isPending ? "Menyimpan…" : "Simpan"}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="min-h-11"
                          onClick={() => {
                            setEditingId(null);
                            setEditingName("");
                          }}
                        >
                          Batal
                        </Button>
                      </form>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-foreground">Kelas {cls.name}</span>
                            <Badge variant="default" className="tabular-nums">
                              {cls.activeStudentCount} aktif / {cls.studentCount} siswa
                            </Badge>
                          </div>
                          {hasStudents && (
                            <p className="text-xs text-muted-foreground">
                              Kosongkan siswa terlebih dahulu bila ingin menghapus kelas ini.
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          {isConfirmingDelete ? (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="min-h-11 border-rose-700/35 bg-rose-50 text-rose-900 hover:bg-rose-100"
                                disabled={deleteMutation.isPending}
                                onClick={() => deleteMutation.mutate(cls.id)}
                              >
                                {deleteMutation.isPending ? "Menghapus…" : "Ya, hapus"}
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="min-h-11"
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                Batal
                              </Button>
                            </>
                          ) : (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="min-h-11"
                                onClick={() => {
                                  setConfirmDeleteId(null);
                                  setErrorMessage(null);
                                  setEditingId(cls.id);
                                  setEditingName(cls.name);
                                }}
                              >
                                <HugeiconsIcon
                                  icon={Edit02Icon}
                                  size={14}
                                  strokeWidth={2}
                                  aria-hidden="true"
                                />
                                Ubah nama
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="min-h-11 text-rose-900 hover:bg-rose-50"
                                disabled={hasStudents}
                                onClick={() => {
                                  setEditingId(null);
                                  setErrorMessage(null);
                                  setConfirmDeleteId(cls.id);
                                }}
                              >
                                <HugeiconsIcon
                                  icon={Delete02Icon}
                                  size={14}
                                  strokeWidth={2}
                                  aria-hidden="true"
                                />
                                Hapus
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
