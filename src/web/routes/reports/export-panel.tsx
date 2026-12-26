import { Download01Icon, FileSpreadsheetIcon, PrinterIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { canExportFlyerAllClasses, canExportKind } from "@shared/exports";
import type { AttendanceReportSortField } from "@shared/reports";
import type { SortDirection } from "@shared/students";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { MePayload } from "@/lib/auth";
import {
  downloadFlyerJpg,
  downloadRecapPdf,
  downloadRecapXlsx,
  type ReportExportFilters,
  type ReportExportKind,
} from "./run-report-exports";

const BUSY_LABELS: Record<ReportExportKind, string> = {
  xlsx: "Menyusun Excel…",
  pdf: "Menyusun PDF…",
  flyer: "Menyusun flyer…",
};

interface ReportExportPanelProps {
  session: MePayload;
  periodMode: "single" | "range";
  dateKey: string;
  fromDate: string;
  toDate: string;
  classFilter: string;
  classLabel: string;
  sortField: AttendanceReportSortField;
  sortDir: SortDirection;
  filterError: string | null;
  exportReady: boolean;
}

export function ReportExportPanel({
  session,
  periodMode,
  dateKey,
  fromDate,
  toDate,
  classFilter,
  classLabel,
  sortField,
  sortDir,
  filterError,
  exportReady,
}: ReportExportPanelProps) {
  const [busyKind, setBusyKind] = useState<ReportExportKind | null>(null);
  const roles = session.user.roles;
  const canRecapXlsx = canExportKind(roles, "recap_xlsx");
  const canRecapPdf = canExportKind(roles, "recap_pdf");
  const canFlyer = canExportKind(roles, "flyer_jpg");
  const flyerAllClasses = canExportFlyerAllClasses(roles);
  const flyerNeedsClass = classFilter === "all" && !flyerAllClasses;
  const flyerBlockedByRange = periodMode !== "single";
  const flyerDisabled =
    Boolean(filterError) ||
    !exportReady ||
    busyKind !== null ||
    flyerBlockedByRange ||
    flyerNeedsClass;
  const recapDisabled = Boolean(filterError) || !exportReady || busyKind !== null;

  const filters: ReportExportFilters = {
    periodMode,
    dateKey,
    fromDate,
    toDate,
    classId: classFilter === "all" ? null : classFilter,
    classLabel,
    sort: sortField,
    dir: sortDir,
  };

  const runExport = async (kind: ReportExportKind) => {
    if (filterError) {
      toast.error(filterError);
      return;
    }
    setBusyKind(kind);
    try {
      if (kind === "xlsx") {
        await downloadRecapXlsx({ session, filters });
      } else if (kind === "pdf") {
        await downloadRecapPdf({ session, filters });
      } else {
        await downloadFlyerJpg({ session, filters });
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Berkas gagal disusun. Periksa filter, lalu coba lagi.",
      );
    } finally {
      setBusyKind(null);
    }
  };

  if (!canRecapXlsx && !canRecapPdf && !canFlyer) {
    return null;
  }

  return (
    <section aria-labelledby="report-export-heading" className="space-y-3">
      <div className="space-y-1">
        <h2 id="report-export-heading" className="text-base font-semibold text-foreground">
          Unduh rekap
        </h2>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Berkas memakai tanggal, kelas, dan urutan yang sedang dipilih. Semua baris filter ini ikut
          diunduh, bukan hanya halaman tabel.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {canRecapXlsx ? (
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={recapDisabled}
            onClick={() => void runExport("xlsx")}
          >
            <HugeiconsIcon
              icon={FileSpreadsheetIcon}
              size={16}
              strokeWidth={2}
              aria-hidden="true"
            />
            {busyKind === "xlsx" ? BUSY_LABELS.xlsx : "Unduh Excel rekap"}
          </Button>
        ) : null}

        {canRecapPdf ? (
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={recapDisabled}
            onClick={() => void runExport("pdf")}
          >
            <HugeiconsIcon icon={PrinterIcon} size={16} strokeWidth={2} aria-hidden="true" />
            {busyKind === "pdf" ? BUSY_LABELS.pdf : "Unduh PDF rekap"}
          </Button>
        ) : null}

        {canFlyer ? (
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={flyerDisabled}
            onClick={() => void runExport("flyer")}
          >
            <HugeiconsIcon icon={Download01Icon} size={16} strokeWidth={2} aria-hidden="true" />
            {busyKind === "flyer" ? BUSY_LABELS.flyer : "Unduh flyer JPG"}
          </Button>
        ) : null}
      </div>

      {canFlyer && flyerBlockedByRange ? (
        <p className="text-sm leading-relaxed text-muted-foreground">
          Flyer hanya bisa dibuat untuk satu tanggal.
        </p>
      ) : null}

      {canFlyer && !flyerBlockedByRange && flyerNeedsClass ? (
        <p className="text-sm leading-relaxed text-muted-foreground">
          Pilih satu kelas untuk mengunduh flyer kelas Anda.
        </p>
      ) : null}

      {!exportReady && !filterError ? (
        <p className="text-sm leading-relaxed text-muted-foreground">
          Tunggu rekap selesai dimuat sebelum mengunduh.
        </p>
      ) : null}

      {canFlyer && exportReady && !flyerBlockedByRange && !flyerNeedsClass ? (
        <p className="text-sm leading-relaxed text-muted-foreground">
          Flyer memuat logo, tanggal, dan jumlah per status.
        </p>
      ) : null}
    </section>
  );
}
