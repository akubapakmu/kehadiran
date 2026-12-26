import {
  AlertCircleIcon,
  ArrowRight01Icon,
  CheckmarkCircle02Icon,
  Download01Icon,
  FileSpreadsheetIcon,
  Refresh01Icon,
  Upload01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  type ImportCommitConflict,
  type ImportPreviewResult,
  STUDENT_IMPORT_COLUMNS,
} from "@shared/students";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type ChangeEvent, useId, useMemo, useRef, useState } from "react";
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
import { Label } from "@/components/ui/label";
import { apiClient, readApiErrorMessage } from "@/lib/api";
import { downloadStudentImportTemplate, parseStudentImportWorkbook } from "@/lib/student-xlsx";

interface ImportXlsxDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  academicYear: string;
}

export function ImportXlsxDialog({ open, onOpenChange, academicYear }: ImportXlsxDialogProps) {
  const queryClient = useQueryClient();
  const baseId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [parsingFile, setParsingFile] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportPreviewResult | null>(null);
  const [selectedUpdateNisns, setSelectedUpdateNisns] = useState<Set<string>>(() => new Set());
  const [commitConflicts, setCommitConflicts] = useState<ImportCommitConflict[]>([]);

  function resetState() {
    setErrorMessage(null);
    setPreview(null);
    setSelectedUpdateNisns(new Set());
    setCommitConflicts([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  const previewMutation = useMutation({
    mutationFn: async (payload: {
      fileName: string;
      rows: Awaited<ReturnType<typeof parseStudentImportWorkbook>>;
    }) => {
      const response = await apiClient.api.students.imports.preview.$post({
        json: payload,
      });
      if (!response.ok) {
        throw new Error(
          await readApiErrorMessage(response, "Gagal menyusun pratinjau impor data siswa."),
        );
      }
      return response.json();
    },
    onSuccess: (result) => {
      setErrorMessage(null);
      setCommitConflicts([]);
      setPreview(result);
      const initialUpdates = new Set<string>();
      for (const row of result.rows) {
        if (row.status === "update" && row.normalized) {
          initialUpdates.add(row.normalized.nisn);
        }
      }
      setSelectedUpdateNisns(initialUpdates);
    },
    onError: (error) => {
      setErrorMessage(error.message);
    },
  });

  const commitMutation = useMutation({
    mutationFn: async ({ importId, updateNisns }: { importId: string; updateNisns: string[] }) => {
      const response = await apiClient.api.students.imports[":id"].commit.$post({
        param: { id: importId },
        json: { updateNisns },
      });
      if (!response.ok) {
        throw new Error(await readApiErrorMessage(response, "Gagal menyimpan hasil impor siswa."));
      }
      return response.json();
    },
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["students"] }),
        queryClient.invalidateQueries({ queryKey: ["classes"] }),
      ]);

      if (result.conflicts.length > 0) {
        setCommitConflicts(result.conflicts);
        toast.warning(
          `Impor selesai dengan ${result.conflicts.length} konflik: ${result.createdCount} baru, ${result.updatedCount} diperbarui.`,
        );
        return;
      }

      toast.success(
        `Impor berhasil: ${result.createdCount} siswa baru, ${result.updatedCount} diperbarui, ${result.skippedUpdateCount} dilewati.`,
      );
      resetState();
      onOpenChange(false);
    },
    onError: (error) => {
      setErrorMessage(error.message);
    },
  });

  async function handleDownloadTemplate() {
    setDownloadingTemplate(true);
    setErrorMessage(null);
    try {
      await downloadStudentImportTemplate(academicYear);
      toast.success("Templat XLSX berhasil diunduh.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Gagal membuat templat XLSX.");
    } finally {
      setDownloadingTemplate(false);
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setErrorMessage(null);
    setParsingFile(true);
    try {
      const buffer = await file.arrayBuffer();
      const rows = await parseStudentImportWorkbook(buffer);
      previewMutation.mutate({ fileName: file.name, rows });
    } catch (error) {
      setPreview(null);
      setErrorMessage(
        error instanceof Error ? error.message : "Berkas XLSX tidak dapat dibaca oleh peramban.",
      );
    } finally {
      setParsingFile(false);
    }
  }

  const updateRows = useMemo(
    () => (preview ? preview.rows.filter((row) => row.status === "update" && row.normalized) : []),
    [preview],
  );

  const errorRows = useMemo(
    () => (preview ? preview.rows.filter((row) => row.status === "error") : []),
    [preview],
  );

  const allUpdatesSelected =
    updateRows.length > 0 &&
    updateRows.every((row) => row.normalized && selectedUpdateNisns.has(row.normalized.nisn));

  const actionableWriteCount = (preview?.summary.newCount ?? 0) + selectedUpdateNisns.size;
  const isBusy = parsingFile || previewMutation.isPending || commitMutation.isPending;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          resetState();
        }
        onOpenChange(next);
      }}
    >
      <DialogContent className="w-[min(calc(100dvw-2rem),56rem)]">
        <DialogHeader>
          <DialogTitle>Impor Data Siswa dari XLSX</DialogTitle>
          <DialogDescription>
            Unduh templat resmi berformat teks (<code className="font-mono">@</code>) agar angka nol
            di depan NISN tetap utuh, lalu tinjau ringkasan dan perbandingan perubahan sebelum
            menyimpan ke database tahun ajaran{" "}
            <span className="font-medium tabular-nums text-foreground">{academicYear}</span>.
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

        {commitConflicts.length > 0 && (
          <div
            role="alert"
            className="mb-4 space-y-2 rounded-xl border border-amber-700/25 bg-amber-50 px-4 py-3 text-sm text-amber-950"
          >
            <p className="font-semibold">
              Sebagian baris tidak dapat disimpan karena konflik mendadak:
            </p>
            <ul className="m-0 list-disc space-y-1 pl-5 text-xs">
              {commitConflicts.map((conflict) => (
                <li key={`${conflict.rowNumber}-${conflict.nisn}`}>
                  Baris <span className="tabular-nums">{conflict.rowNumber}</span> (NISN{" "}
                  <span className="font-mono tabular-nums">{conflict.nisn}</span>):{" "}
                  {conflict.message}
                </li>
              ))}
            </ul>
            <div className="pt-1">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="min-h-11"
                onClick={() => {
                  resetState();
                  onOpenChange(false);
                }}
              >
                Tutup Dialog
              </Button>
            </div>
          </div>
        )}

        {!preview ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface-subtle px-4 py-3.5">
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-foreground">Templat Resmi Impor Siswa</p>
                <p className="text-xs text-muted-foreground">
                  Kolom:{" "}
                  {STUDENT_IMPORT_COLUMNS.map(
                    (col) => `${col.header}${col.required ? " (wajib)" : ""}`,
                  ).join(", ")}
                  .
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={downloadingTemplate}
                onClick={() => void handleDownloadTemplate()}
              >
                <HugeiconsIcon icon={Download01Icon} size={16} strokeWidth={2} aria-hidden="true" />
                {downloadingTemplate ? "Menyiapkan…" : "Unduh Templat XLSX"}
              </Button>
            </div>

            <div className="space-y-2">
              <Label htmlFor={`${baseId}-xlsx-file`}>Pilih berkas spreadsheet (.xlsx)</Label>
              <input
                ref={fileInputRef}
                id={`${baseId}-xlsx-file`}
                name="studentXlsxFile"
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                disabled={isBusy}
                onChange={(event) => void handleFileChange(event)}
                className="block min-h-11 w-full cursor-pointer rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-foreground file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-primary-foreground hover:file:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <p className="text-xs text-muted-foreground">
                {parsingFile || previewMutation.isPending
                  ? "Memeriksa format baris, mendeteksi NISN ganda, dan menyusun pratinjau perubahan…"
                  : "Mendukung hingga 5.000 baris siswa per unggahan. Format Tanggal Lahir menggunakan YYYY-MM-DD."}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm">
                <HugeiconsIcon
                  icon={FileSpreadsheetIcon}
                  size={18}
                  strokeWidth={2}
                  aria-hidden="true"
                  className="text-primary"
                />
                <span className="font-semibold text-foreground">
                  {preview.fileName ?? "Berkas XLSX"}
                </span>
                <span className="text-xs tabular-nums text-muted-foreground">
                  ({preview.summary.totalRows} baris diperiksa)
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-11"
                disabled={commitMutation.isPending}
                onClick={resetState}
              >
                <HugeiconsIcon icon={Refresh01Icon} size={14} strokeWidth={2} aria-hidden="true" />
                Pilih Berkas Lain
              </Button>
            </div>

            {/* Ringkasan klasifikasi pratinjau */}
            <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl border border-border bg-surface-subtle px-3.5 py-2.5">
                <dt className="text-xs text-muted-foreground">Siswa Baru</dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
                  {preview.summary.newCount}
                </dd>
              </div>
              <div className="rounded-xl border border-border bg-surface-subtle px-3.5 py-2.5">
                <dt className="text-xs text-muted-foreground">Perubahan (Duplikat NISN)</dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
                  {preview.summary.updateCount}
                </dd>
              </div>
              <div className="rounded-xl border border-border bg-surface-subtle px-3.5 py-2.5">
                <dt className="text-xs text-muted-foreground">Tidak Berubah</dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
                  {preview.summary.unchangedCount}
                </dd>
              </div>
              <div className="rounded-xl border border-border bg-surface-subtle px-3.5 py-2.5">
                <dt className="text-xs text-muted-foreground">Galat Baris</dt>
                <dd
                  className={`mt-0.5 text-lg font-semibold tabular-nums ${
                    preview.summary.errorCount > 0 ? "text-rose-800" : "text-foreground"
                  }`}
                >
                  {preview.summary.errorCount}
                </dd>
              </div>
            </dl>

            {preview.newClassNames.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface-subtle px-4 py-3 text-xs text-foreground">
                <span className="font-medium">
                  Kelas baru yang akan dibuat otomatis saat disimpan:
                </span>
                {preview.newClassNames.map((className) => (
                  <Badge key={className} variant="success">
                    Kelas {className}
                  </Badge>
                ))}
              </div>
            )}

            {errorRows.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-semibold text-rose-900">
                  Daftar Galat Validasi ({errorRows.length} baris dilewati otomatis)
                </p>
                <div className="max-h-44 overflow-y-auto rounded-xl border border-rose-700/25 bg-rose-50/60">
                  <ul className="m-0 list-none divide-y divide-rose-700/15 p-0 text-xs text-rose-950">
                    {errorRows.map((row) => (
                      <li key={row.rowNumber} className="px-3.5 py-2.5">
                        <span className="font-semibold tabular-nums">Baris {row.rowNumber}</span>
                        {row.raw.nisn ? (
                          <span className="font-mono tabular-nums"> · NISN {row.raw.nisn}</span>
                        ) : null}
                        {row.raw.name ? <span> · {row.raw.name}</span> : null}:{" "}
                        <span className="text-rose-900">{row.errors.join(" ")}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {updateRows.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      Pratinjau Perbandingan NISN Terdaftar (Sebelum dan Sesudah)
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Centang siswa yang ingin diperbarui. Baris yang tidak dicentang akan dilewati
                      tanpa mengubah data lama (
                      <span className="font-medium tabular-nums text-foreground">
                        {selectedUpdateNisns.size} diperbarui
                      </span>
                      ,{" "}
                      <span className="tabular-nums">
                        {updateRows.length - selectedUpdateNisns.size} dilewati
                      </span>
                      ).
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Checkbox
                      id={`${baseId}-select-all-updates`}
                      checked={allUpdatesSelected}
                      onCheckedChange={(checked) => {
                        if (checked === true) {
                          const all = new Set<string>();
                          for (const row of updateRows) {
                            if (row.normalized) {
                              all.add(row.normalized.nisn);
                            }
                          }
                          setSelectedUpdateNisns(all);
                        } else {
                          setSelectedUpdateNisns(new Set());
                        }
                      }}
                    />
                    <Label
                      htmlFor={`${baseId}-select-all-updates`}
                      className="cursor-pointer text-xs font-medium"
                    >
                      Pilih semua perubahan
                    </Label>
                  </div>
                </div>

                <div className="max-h-64 overflow-auto rounded-xl border border-border">
                  <table className="w-full min-w-[38rem] border-collapse text-left text-xs">
                    <thead className="bg-surface-subtle">
                      <tr className="border-b border-border">
                        <th scope="col" className="px-3 py-2.5 font-semibold text-muted-foreground">
                          Keputusan
                        </th>
                        <th scope="col" className="px-3 py-2.5 font-semibold text-muted-foreground">
                          Baris
                        </th>
                        <th scope="col" className="px-3 py-2.5 font-semibold text-muted-foreground">
                          Siswa & NISN
                        </th>
                        <th scope="col" className="px-3 py-2.5 font-semibold text-muted-foreground">
                          Rincian Perubahan
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {updateRows.map((row) => {
                        const nisn = row.normalized?.nisn ?? "";
                        const checked = selectedUpdateNisns.has(nisn);
                        const checkId = `${baseId}-upd-${row.rowNumber}`;

                        return (
                          <tr key={row.rowNumber} className="hover:bg-surface-subtle/50">
                            <td className="px-3 py-2.5 align-top">
                              <div className="flex items-center gap-2">
                                <Checkbox
                                  id={checkId}
                                  checked={checked}
                                  onCheckedChange={(next) => {
                                    setSelectedUpdateNisns((prev) => {
                                      const copy = new Set(prev);
                                      if (next === true) {
                                        copy.add(nisn);
                                      } else {
                                        copy.delete(nisn);
                                      }
                                      return copy;
                                    });
                                  }}
                                />
                                <Label htmlFor={checkId} className="cursor-pointer text-xs">
                                  {checked ? (
                                    <Badge variant="warning">Perbarui</Badge>
                                  ) : (
                                    <Badge variant="default">Lewati</Badge>
                                  )}
                                </Label>
                              </div>
                            </td>
                            <td className="px-3 py-2.5 align-top font-mono tabular-nums text-muted-foreground">
                              #{row.rowNumber}
                            </td>
                            <td className="px-3 py-2.5 align-top">
                              <p className="font-medium text-foreground">{row.normalized?.name}</p>
                              <p className="font-mono tabular-nums text-muted-foreground">{nisn}</p>
                            </td>
                            <td className="px-3 py-2.5 align-top">
                              <ul className="m-0 list-none space-y-1 p-0">
                                {row.diffs.map((diff) => (
                                  <li
                                    key={diff.field}
                                    className="flex flex-wrap items-center gap-1.5"
                                  >
                                    <span className="font-medium text-muted-foreground">
                                      {diff.label}:
                                    </span>
                                    <span className="rounded bg-muted px-1.5 py-0.5 text-muted-foreground line-through">
                                      {diff.before}
                                    </span>
                                    <HugeiconsIcon
                                      icon={ArrowRight01Icon}
                                      size={13}
                                      strokeWidth={2}
                                      aria-hidden="true"
                                      className="text-muted-foreground"
                                    />
                                    <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-medium text-emerald-950">
                                      {diff.after}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <p className="text-xs text-muted-foreground">
                Akan menyimpan{" "}
                <span className="font-semibold tabular-nums text-foreground">
                  {preview.summary.newCount} siswa baru
                </span>{" "}
                dan{" "}
                <span className="font-semibold tabular-nums text-foreground">
                  {selectedUpdateNisns.size} pembaruan
                </span>
                .
              </p>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  disabled={commitMutation.isPending}
                  onClick={() => onOpenChange(false)}
                >
                  Batal
                </Button>
                <Button
                  type="button"
                  className="min-h-11"
                  disabled={commitMutation.isPending || actionableWriteCount === 0}
                  onClick={() =>
                    commitMutation.mutate({
                      importId: preview.importId,
                      updateNisns: Array.from(selectedUpdateNisns),
                    })
                  }
                >
                  <HugeiconsIcon
                    icon={commitMutation.isPending ? Upload01Icon : CheckmarkCircle02Icon}
                    size={16}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  {commitMutation.isPending
                    ? "Menyimpan Impor…"
                    : `Simpan Impor (${actionableWriteCount})`}
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
