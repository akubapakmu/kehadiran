import { zodResolver } from "@hookform/resolvers/zod";
import { CheckmarkCircle02Icon, Note01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { type ManualAttendanceInput, ManualAttendanceInputSchema } from "@shared/attendance";
import { useId } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface ManualAttendanceFormProps {
  disabled: boolean;
  isSubmitting: boolean;
  onSubmitManual: (values: ManualAttendanceInput) => Promise<boolean>;
  className?: string;
}

export function ManualAttendanceForm({
  disabled,
  isSubmitting,
  onSubmitManual,
  className,
}: ManualAttendanceFormProps) {
  const baseId = useId();
  const headingId = `${baseId}-manual-heading`;
  const nisnId = `${baseId}-manual-nisn`;
  const nisnErrorId = `${baseId}-manual-nisn-error`;
  const reasonId = `${baseId}-manual-reason`;
  const reasonHintId = `${baseId}-manual-reason-hint`;
  const reasonErrorId = `${baseId}-manual-reason-error`;

  const form = useForm<ManualAttendanceInput>({
    resolver: zodResolver(ManualAttendanceInputSchema),
    mode: "onTouched",
    defaultValues: {
      nisn: "",
      reason: "",
    },
  });

  const watchedReason = form.watch("reason") ?? "";
  const trimmedReasonLength = watchedReason.trim().length;
  const nisnError = form.formState.errors.nisn?.message;
  const reasonError = form.formState.errors.reason?.message;

  const handleValidSubmit = form.handleSubmit(async (values) => {
    const shouldReset = await onSubmitManual(values);
    if (shouldReset) {
      form.reset({ nisn: "", reason: "" });
    }
  });

  return (
    <section
      aria-labelledby={headingId}
      className={cn("rounded-xl border border-border bg-surface p-5 sm:p-6", className)}
    >
      <div className="mb-5 flex items-start gap-3">
        <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-subtle text-primary">
          <HugeiconsIcon icon={Note01Icon} size={18} strokeWidth={1.9} aria-hidden="true" />
        </span>
        <div className="space-y-1">
          <h2 id={headingId} className="text-lg font-semibold tracking-tight text-foreground">
            Catat NISN secara manual
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Gunakan apabila siswa lupa membawa kartu QR atau kamera perangkat terkendala. Sistem
            menyimpan alasan, pencatat, dan jam kedatangan.
          </p>
        </div>
      </div>

      <form
        aria-labelledby={headingId}
        method="post"
        onSubmit={handleValidSubmit}
        className="space-y-4"
        noValidate
      >
        <div className="space-y-1.5">
          <Label htmlFor={nisnId}>NISN siswa (10 digit angka)</Label>
          <Input
            id={nisnId}
            type="text"
            inputMode="numeric"
            maxLength={10}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="next"
            placeholder="Contoh: 0091234561"
            className="tabular-nums"
            disabled={disabled || isSubmitting}
            aria-invalid={Boolean(nisnError)}
            aria-describedby={nisnError ? nisnErrorId : undefined}
            {...form.register("nisn")}
          />
          {nisnError && (
            <p id={nisnErrorId} className="text-xs font-medium text-rose-800">
              {nisnError}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <Label htmlFor={reasonId}>Alasan pencatatan manual</Label>
            <span id={reasonHintId} className="text-xs tabular-nums text-muted-foreground">
              {trimmedReasonLength}/300 karakter (min. 3)
            </span>
          </div>
          <Textarea
            id={reasonId}
            rows={3}
            maxLength={300}
            placeholder="Tuliskan alasan faktual (3–300 karakter), misalnya kartu QR siswa tertinggal di rumah."
            disabled={disabled || isSubmitting}
            aria-invalid={Boolean(reasonError)}
            aria-describedby={reasonError ? `${reasonHintId} ${reasonErrorId}` : reasonHintId}
            {...form.register("reason")}
          />
          {reasonError && (
            <p id={reasonErrorId} className="text-xs font-medium text-rose-800">
              {reasonError}
            </p>
          )}
        </div>

        <div className="pt-1">
          <Button
            type="submit"
            size="lg"
            className="w-full sm:w-auto"
            disabled={disabled || isSubmitting}
          >
            <HugeiconsIcon
              icon={CheckmarkCircle02Icon}
              size={18}
              strokeWidth={2}
              aria-hidden="true"
            />
            {isSubmitting ? "Menyimpan catatan…" : "Simpan kehadiran manual"}
          </Button>
        </div>
      </form>
    </section>
  );
}
