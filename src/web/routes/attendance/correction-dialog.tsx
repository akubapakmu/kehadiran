import { zodResolver } from "@hookform/resolvers/zod";
import {
  ATTENDANCE_STATUS_LABELS,
  type AttendanceCorrectionInput,
  AttendanceCorrectionInputSchema,
  type AttendanceListRecordedRow,
} from "@shared/attendance";
import { ATTENDANCE_STATUSES } from "@shared/domain";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useState } from "react";
import { useForm } from "react-hook-form";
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
import { Textarea } from "@/components/ui/textarea";
import { patchAttendanceCorrection } from "./api";
import { formatAttendanceDate, formatAttendanceTime } from "./format";

interface CorrectionDialogProps {
  row: AttendanceListRecordedRow | null;
  onOpenChange: (open: boolean) => void;
}

export function CorrectionDialog({ row, onOpenChange }: CorrectionDialogProps) {
  const queryClient = useQueryClient();
  const baseId = useId();
  const [formError, setFormError] = useState<string | null>(null);
  const open = row !== null;

  const form = useForm<AttendanceCorrectionInput>({
    resolver: zodResolver(AttendanceCorrectionInputSchema),
    mode: "onTouched",
    defaultValues: {
      status: "present",
      reason: "",
    },
  });

  useEffect(() => {
    if (!row) {
      return;
    }
    setFormError(null);
    form.reset({
      status: row.status,
      reason: "",
    });
  }, [form, row]);

  const watchedReason = form.watch("reason") ?? "";
  const trimmedReasonLength = watchedReason.trim().length;
  const watchedStatus = form.watch("status");
  const statusError = form.formState.errors.status?.message;
  const reasonError = form.formState.errors.reason?.message;
  const statusUnchanged = Boolean(row && watchedStatus === row.status);

  const mutation = useMutation({
    mutationFn: async (values: AttendanceCorrectionInput) => {
      if (!row) {
        throw new Error("Pilih catatan siswa yang sudah ada sebelum menyimpan koreksi.");
      }
      await patchAttendanceCorrection({
        dateKey: row.dateKey,
        studentId: row.studentId,
        body: values,
      });
      return values;
    },
    onSuccess: async (values) => {
      if (!row) {
        return;
      }
      setFormError(null);
      await queryClient.invalidateQueries({ queryKey: ["attendance", "list"] });
      toast.success(
        `Status ${row.studentName} diubah menjadi ${ATTENDANCE_STATUS_LABELS[values.status]}.`,
      );
      onOpenChange(false);
    },
    onError: (error) => {
      setFormError(error.message);
    },
  });

  const statusId = `${baseId}-status`;
  const statusErrorId = `${baseId}-status-error`;
  const reasonId = `${baseId}-reason`;
  const reasonHintId = `${baseId}-reason-hint`;
  const reasonErrorId = `${baseId}-reason-error`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Koreksi catatan kehadiran</DialogTitle>
          <DialogDescription>
            Ubah status catatan yang sudah ada. Alasan wajib diisi dan tersimpan bersama perubahan.
          </DialogDescription>
        </DialogHeader>

        {row ? (
          <form
            className="space-y-4"
            noValidate
            onSubmit={form.handleSubmit((values) => {
              if (values.status === row.status) {
                setFormError("Pilih status yang berbeda dari catatan saat ini.");
                return;
              }
              mutation.mutate(values);
            })}
          >
            <div className="space-y-1 rounded-xl border border-border bg-surface-subtle px-4 py-3">
              <p className="text-sm font-semibold text-foreground">{row.studentName}</p>
              <p className="text-sm text-muted-foreground">
                Kelas {row.className} · NISN <span className="tabular-nums">{row.nisn}</span>
              </p>
              <p className="text-sm text-muted-foreground">
                {formatAttendanceDate(row.dateKey)} · Status saat ini{" "}
                <span className="font-medium text-foreground">
                  {ATTENDANCE_STATUS_LABELS[row.status]}
                </span>
                {row.arrivalTime ? (
                  <>
                    {" "}
                    · Jam datang{" "}
                    <span className="tabular-nums text-foreground">
                      {formatAttendanceTime(row.arrivalTime)}
                    </span>
                  </>
                ) : null}
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={statusId}>Status baru</Label>
              <select
                id={statusId}
                className="flex min-h-11 w-full rounded-lg border border-border-strong bg-surface px-3 pr-7 text-base text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30 sm:text-sm"
                aria-invalid={Boolean(statusError)}
                aria-describedby={statusError ? statusErrorId : undefined}
                disabled={mutation.isPending}
                {...form.register("status")}
              >
                {ATTENDANCE_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {ATTENDANCE_STATUS_LABELS[status]}
                  </option>
                ))}
              </select>
              {statusError ? (
                <p id={statusErrorId} className="text-xs font-medium text-rose-800">
                  {statusError}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <Label htmlFor={reasonId}>Alasan koreksi</Label>
                <span id={reasonHintId} className="text-xs tabular-nums text-muted-foreground">
                  {trimmedReasonLength}/300 karakter (min. 3)
                </span>
              </div>
              <Textarea
                id={reasonId}
                rows={3}
                maxLength={300}
                placeholder="Tuliskan alasan faktual, misalnya surat izin dari orang tua sudah diterima."
                disabled={mutation.isPending}
                aria-invalid={Boolean(reasonError)}
                aria-describedby={reasonError ? `${reasonHintId} ${reasonErrorId}` : reasonHintId}
                {...form.register("reason")}
              />
              {reasonError ? (
                <p id={reasonErrorId} className="text-xs font-medium text-rose-800">
                  {reasonError}
                </p>
              ) : null}
            </div>

            {formError ? (
              <p role="alert" className="text-sm font-medium text-rose-800">
                {formError}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={mutation.isPending}
                onClick={() => onOpenChange(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                className="min-h-11"
                disabled={mutation.isPending || statusUnchanged}
              >
                {mutation.isPending ? "Menyimpan koreksi…" : "Simpan koreksi"}
              </Button>
            </div>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
