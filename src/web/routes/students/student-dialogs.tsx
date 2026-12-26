import {
  AlertCircleIcon,
  ArrowLeftRightIcon,
  Delete02Icon,
  Download01Icon,
  PrinterIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { ClassSummary, StudentRecord } from "@shared/students";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { apiClient, readApiErrorMessage } from "@/lib/api";
import {
  downloadStudentQrPdfSheet,
  downloadStudentQrPngOrZip,
  fetchAllActiveStudentsForClass,
  type QrCardSchoolIdentity,
} from "@/lib/student-qr-cards";

export function DeleteStudentDialog({
  student,
  onOpenChange,
  onDeleted,
}: {
  student: StudentRecord | null;
  onOpenChange: (open: boolean) => void;
  onDeleted: (deletedId: string) => void;
}) {
  const queryClient = useQueryClient();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (student) {
      setErrorMessage(null);
    }
  }, [student]);

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await apiClient.api.students[":id"].$delete({
        param: { id },
      });
      if (!response.ok) {
        throw new Error(await readApiErrorMessage(response, "Gagal menghapus data siswa."));
      }
      return response.json();
    },
    onSuccess: async (_data, deletedId) => {
      setErrorMessage(null);
      onDeleted(deletedId);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["students"] }),
        queryClient.invalidateQueries({ queryKey: ["classes"] }),
      ]);
      toast.success("Data siswa dihapus secara permanen.");
      onOpenChange(false);
    },
    onError: (error) => {
      setErrorMessage(error.message);
    },
  });

  return (
    <Dialog open={Boolean(student)} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(calc(100dvw-2rem),30rem)]">
        <DialogHeader>
          <DialogTitle>Hapus Siswa Permanen?</DialogTitle>
          <DialogDescription>
            Tindakan ini menghapus data siswa yang belum pernah memiliki catatan kehadiran serta
            melepaskan indeks NISN agar dapat dipakai kembali.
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

        {student && (
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-surface-subtle px-4 py-3 text-sm">
              <p className="font-semibold text-foreground">{student.name}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                NISN <span className="font-mono tabular-nums text-foreground">{student.nisn}</span>{" "}
                · Kelas {student.className}
              </p>
            </div>

            <div className="flex justify-end gap-2 border-t border-border pt-4">
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={() => onOpenChange(false)}
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-11 border-rose-700/35 bg-rose-50 text-rose-900 hover:bg-rose-100"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(student.id)}
              >
                <HugeiconsIcon icon={Delete02Icon} size={15} strokeWidth={2} aria-hidden="true" />
                {deleteMutation.isPending ? "Menghapus…" : "Hapus Permanen"}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function MoveStudentsDialog({
  open,
  onOpenChange,
  selectedIds,
  classes,
  onMoved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedIds: readonly string[];
  classes: readonly ClassSummary[];
  onMoved: () => void;
}) {
  const queryClient = useQueryClient();
  const baseId = useId();
  const [targetClassId, setTargetClassId] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setErrorMessage(null);
      setTargetClassId((prev) =>
        prev && classes.some((cls) => cls.id === prev) ? prev : (classes[0]?.id ?? ""),
      );
    }
  }, [open, classes]);

  const moveMutation = useMutation({
    mutationFn: async (destinationId: string) => {
      const response = await apiClient.api.students.move.$post({
        json: {
          studentIds: [...selectedIds],
          targetClassId: destinationId,
        },
      });
      if (!response.ok) {
        throw new Error(await readApiErrorMessage(response, "Gagal memindahkan kelas siswa."));
      }
      return response.json();
    },
    onSuccess: async (payload) => {
      setErrorMessage(null);
      onMoved();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["students"] }),
        queryClient.invalidateQueries({ queryKey: ["classes"] }),
      ]);
      toast.success(
        `${payload.movedCount} siswa dipindahkan ke Kelas ${payload.targetClass.name}.`,
      );
      onOpenChange(false);
    },
    onError: (error) => {
      setErrorMessage(error.message);
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!targetClassId) {
      setErrorMessage("Pilih kelas tujuan terlebih dahulu.");
      return;
    }
    moveMutation.mutate(targetClassId);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(calc(100dvw-2rem),30rem)]">
        <DialogHeader>
          <DialogTitle>Pindah Kelas Siswa Terpilih</DialogTitle>
          <DialogDescription>
            Pindahkan{" "}
            <span className="font-semibold tabular-nums text-foreground">
              {selectedIds.length} siswa
            </span>{" "}
            terpilih ke kelas tujuan pada tahun ajaran berjalan. Riwayat kehadiran sebelumnya tetap
            tersimpan pada kelas asal saat absen dicatat.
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

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor={`${baseId}-target-class`}>Kelas tujuan</Label>
            <select
              id={`${baseId}-target-class`}
              name="targetClassId"
              value={targetClassId}
              onChange={(event) => setTargetClassId(event.target.value)}
              className="flex min-h-11 w-full rounded-lg border border-border-strong bg-surface px-3 pr-7 text-base text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30 sm:text-sm"
            >
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  Kelas {cls.name} ({cls.studentCount} siswa)
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => onOpenChange(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              className="min-h-11"
              disabled={moveMutation.isPending || classes.length === 0 || selectedIds.length === 0}
            >
              <HugeiconsIcon
                icon={ArrowLeftRightIcon}
                size={15}
                strokeWidth={2}
                aria-hidden="true"
              />
              {moveMutation.isPending ? "Memindahkan…" : "Pindahkan Siswa"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function QrCardsDialog({
  open,
  onOpenChange,
  classes,
  selectedStudents,
  defaultClassId,
  school,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  classes: readonly ClassSummary[];
  selectedStudents: readonly StudentRecord[];
  defaultClassId?: string;
  school: QrCardSchoolIdentity;
}) {
  const baseId = useId();
  const [scope, setScope] = useState<"class" | "selected">("class");
  const [classId, setClassId] = useState("");
  const [busyMode, setBusyMode] = useState<"pdf" | "png" | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    setErrorMessage(null);
    const preferredClassId =
      defaultClassId && classes.some((cls) => cls.id === defaultClassId)
        ? defaultClassId
        : (classes[0]?.id ?? "");
    setClassId(preferredClassId);
    setScope(selectedStudents.length > 0 ? "selected" : "class");
  }, [open, classes, defaultClassId, selectedStudents.length]);

  const selectedClass = classes.find((cls) => cls.id === classId) ?? null;

  async function handleGenerate(format: "pdf" | "png") {
    setErrorMessage(null);
    setBusyMode(format);
    try {
      let targetStudents: readonly StudentRecord[] = [];
      let label = school.academicYear;

      if (scope === "selected") {
        if (selectedStudents.length === 0) {
          throw new Error("Belum ada siswa yang dipilih pada tabel.");
        }
        targetStudents = selectedStudents;
        label = `terpilih-${selectedStudents.length}-siswa`;
      } else {
        if (!classId || !selectedClass) {
          throw new Error("Pilih kelas terlebih dahulu.");
        }
        const fetched = await fetchAllActiveStudentsForClass(classId);
        if (fetched.length === 0) {
          throw new Error(`Belum ada siswa aktif pada Kelas ${selectedClass.name}.`);
        }
        targetStudents = fetched;
        label = `kelas-${selectedClass.name}`;
      }

      if (format === "pdf") {
        const res = await downloadStudentQrPdfSheet({
          students: targetStudents,
          school,
          documentLabel: label,
        });
        toast.success(
          `Lembar cetak PDF berhasil diunduh (${res.count} kartu, ${res.pageCount} halaman A4).`,
        );
      } else {
        const res = await downloadStudentQrPngOrZip({
          students: targetStudents,
          school,
          archiveLabel: label,
        });
        toast.success(
          res.format === "png"
            ? "Gambar kartu QR PNG berhasil diunduh."
            : `Bundel ZIP berisi ${res.count} kartu QR PNG berhasil diunduh.`,
        );
      }
      onOpenChange(false);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Gagal membuat kartu QR siswa.");
    } finally {
      setBusyMode(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(calc(100dvw-2rem),34rem)]">
        <DialogHeader>
          <DialogTitle>Cetak & Unduh Kartu QR Siswa</DialogTitle>
          <DialogDescription>
            Kartu dicetak ukuran standar KTP (<span className="tabular-nums">85,6 x 54 mm</span>)
            memuat lambang sekolah, nama, kelas, NISN, serta kode QR berisi{" "}
            <span className="tabular-nums">10 digit NISN</span>.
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

        <div className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-foreground">Cakupan kartu QR</legend>
            <div className="space-y-2">
              <label
                htmlFor={`${baseId}-scope-class`}
                className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm ${
                  scope === "class"
                    ? "border-primary bg-surface-subtle text-foreground"
                    : "border-border bg-surface text-foreground hover:bg-muted/50"
                }`}
              >
                <span className="flex items-center gap-2.5 font-medium">
                  <input
                    id={`${baseId}-scope-class`}
                    type="radio"
                    name="qrScope"
                    value="class"
                    checked={scope === "class"}
                    onChange={() => setScope("class")}
                    className="size-4 accent-primary"
                  />
                  Seluruh siswa aktif per kelas
                </span>
                {selectedClass && (
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {selectedClass.activeStudentCount} siswa aktif
                  </span>
                )}
              </label>

              <label
                htmlFor={`${baseId}-scope-selected`}
                className={`flex min-h-11 items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm ${
                  selectedStudents.length === 0
                    ? "cursor-not-allowed border-border bg-muted/40 text-muted-foreground"
                    : scope === "selected"
                      ? "cursor-pointer border-primary bg-surface-subtle text-foreground"
                      : "cursor-pointer border-border bg-surface text-foreground hover:bg-muted/50"
                }`}
              >
                <span className="flex items-center gap-2.5 font-medium">
                  <input
                    id={`${baseId}-scope-selected`}
                    type="radio"
                    name="qrScope"
                    value="selected"
                    disabled={selectedStudents.length === 0}
                    checked={scope === "selected"}
                    onChange={() => setScope("selected")}
                    className="size-4 accent-primary"
                  />
                  Siswa yang dicentang di tabel
                </span>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {selectedStudents.length} dipilih
                </span>
              </label>
            </div>
          </fieldset>

          {scope === "class" && (
            <div className="space-y-1.5">
              <Label htmlFor={`${baseId}-qr-class`}>Pilih kelas</Label>
              <select
                id={`${baseId}-qr-class`}
                name="classId"
                value={classId}
                onChange={(event) => setClassId(event.target.value)}
                disabled={classes.length === 0}
                className="flex min-h-11 w-full rounded-lg border border-border-strong bg-surface px-3 pr-7 text-base text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30 sm:text-sm"
              >
                {classes.length === 0 ? (
                  <option value="">Belum ada kelas terdaftar</option>
                ) : (
                  classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      Kelas {cls.name} ({cls.activeStudentCount} siswa aktif)
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 gap-2.5 border-t border-border pt-4 sm:grid-cols-2">
            <Button
              type="button"
              className="min-h-11 justify-center"
              disabled={busyMode !== null || (scope === "class" && classes.length === 0)}
              onClick={() => void handleGenerate("pdf")}
            >
              <HugeiconsIcon icon={PrinterIcon} size={16} strokeWidth={2} aria-hidden="true" />
              {busyMode === "pdf" ? "Menyusun PDF…" : "Unduh PDF Lembar A4"}
            </Button>

            <Button
              type="button"
              variant="outline"
              className="min-h-11 justify-center"
              disabled={busyMode !== null || (scope === "class" && classes.length === 0)}
              onClick={() => void handleGenerate("png")}
            >
              <HugeiconsIcon icon={Download01Icon} size={16} strokeWidth={2} aria-hidden="true" />
              {busyMode === "png"
                ? "Merender PNG…"
                : scope === "selected" && selectedStudents.length === 1
                  ? "Unduh PNG Kartu"
                  : "Unduh ZIP PNG Kartu"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
