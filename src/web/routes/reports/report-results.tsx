import {
  ArrowDown01Icon,
  ArrowRight01Icon,
  ArrowUp01Icon,
  ArrowUpDownIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type {
  AttendanceReportRow,
  AttendanceReportSortField,
  AttendanceReportTotals,
} from "@shared/reports";
import type { SortDirection } from "@shared/students";
import { createColumnHelper, tableFeatures, useTable } from "@tanstack/react-table";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatCount, formatReportDate } from "./format";

const reportTableFeatures = tableFeatures({});
const columnHelper = createColumnHelper<typeof reportTableFeatures, AttendanceReportRow>();

export const REPORT_SORT_LABELS: Record<AttendanceReportSortField, string> = {
  dateKey: "Tanggal",
  className: "Kelas",
  present: "Hadir",
  late: "Terlambat",
  excused: "Izin",
  sick: "Sakit",
  absent: "Alfa",
  unrecorded: "Belum ada catatan",
};

const SORTABLE_FIELDS = new Set<string>(Object.keys(REPORT_SORT_LABELS));

function CountCell({ value, tone }: { value: number; tone?: "present" | "late" | "absent" }) {
  const toneClass =
    tone === "present"
      ? "text-status-present"
      : tone === "late"
        ? "text-status-late"
        : tone === "absent"
          ? "text-status-reject"
          : "text-foreground";

  return <span className={`tabular-nums ${toneClass}`}>{formatCount(value)}</span>;
}

function arrivalTotal(present: number, late: number): number {
  return present + late;
}

interface ReportResultsProps {
  baseId: string;
  rows: AttendanceReportRow[];
  totals: AttendanceReportTotals;
  filteredCount: number;
  pageNumber: number;
  sortField: AttendanceReportSortField;
  sortDir: SortDirection;
  hasActiveFilters: boolean;
  isFetching: boolean;
  canGoPrevious: boolean;
  nextCursor: string | null;
  onSortToggle: (field: AttendanceReportSortField) => void;
  onPreviousPage: () => void;
  onNextPage: () => void;
}

export function ReportResults({
  baseId,
  rows,
  totals,
  filteredCount,
  pageNumber,
  sortField,
  sortDir,
  hasActiveFilters,
  isFetching,
  canGoPrevious,
  nextCursor,
  onSortToggle,
  onPreviousPage,
  onNextPage,
}: ReportResultsProps) {
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => new Set());

  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor("dateKey", {
          id: "dateKey",
          header: "Tanggal",
          cell: ({ row }) => (
            <span className="whitespace-nowrap tabular-nums text-foreground">
              {formatReportDate(row.original.dateKey)}
            </span>
          ),
        }),
        columnHelper.accessor("className", {
          id: "className",
          header: "Kelas",
          cell: ({ row }) => (
            <span className="font-medium text-foreground">Kelas {row.original.className}</span>
          ),
        }),
        columnHelper.accessor("present", {
          id: "present",
          header: "Hadir",
          cell: ({ row }) => <CountCell value={row.original.present} tone="present" />,
        }),
        columnHelper.accessor("late", {
          id: "late",
          header: "Terlambat",
          cell: ({ row }) => <CountCell value={row.original.late} tone="late" />,
        }),
        columnHelper.accessor("excused", {
          id: "excused",
          header: "Izin",
          cell: ({ row }) => <CountCell value={row.original.excused} />,
        }),
        columnHelper.accessor("sick", {
          id: "sick",
          header: "Sakit",
          cell: ({ row }) => <CountCell value={row.original.sick} />,
        }),
        columnHelper.accessor("absent", {
          id: "absent",
          header: "Alfa",
          cell: ({ row }) => <CountCell value={row.original.absent} tone="absent" />,
        }),
        columnHelper.accessor("unrecorded", {
          id: "unrecorded",
          header: "Belum ada catatan",
          cell: ({ row }) => <CountCell value={row.original.unrecorded} />,
        }),
      ]),
    [],
  );

  const table = useTable({
    features: reportTableFeatures,
    columns,
    data: rows,
  });

  const toggleExpanded = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const emptyMessage = hasActiveFilters
    ? "Tidak ada baris rekap yang cocok dengan filter ini. Ubah tanggal atau kelas, atau hapus filter."
    : "Belum ada rekap pada tanggal ini. Angka muncul setelah ada catatan kehadiran, atau setelah wali kelas mengisi Izin, Sakit, atau Alfa.";

  return (
    <div className="space-y-4">
      <div className="hidden md:block">
        <section
          // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users need a focusable scroll container for the wide recap table
          tabIndex={0}
          aria-labelledby={`${baseId}-table-caption`}
          className="overflow-x-auto rounded-xl border border-border bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <table className="w-full min-w-[52rem] border-collapse text-left text-sm">
            <caption
              id={`${baseId}-table-caption`}
              className="border-b border-border px-3.5 py-3 text-left text-xs font-medium text-muted-foreground"
            >
              Menampilkan{" "}
              <span className="tabular-nums text-foreground">{formatCount(rows.length)}</span> dari{" "}
              <span className="tabular-nums text-foreground">{formatCount(filteredCount)}</span>{" "}
              baris rekap. Halaman{" "}
              <span className="tabular-nums text-foreground">{pageNumber}</span>.
            </caption>

            <thead className="bg-surface-subtle">
              {table.getHeaderGroups().map((group) => (
                <tr key={group.id} className="border-b border-border">
                  {group.headers.map((header) => {
                    const colId = header.column.id;
                    const isSortable = SORTABLE_FIELDS.has(colId);
                    const isCurrentSort = isSortable && sortField === colId;
                    const ariaSort = isCurrentSort
                      ? sortDir === "asc"
                        ? "ascending"
                        : "descending"
                      : undefined;

                    return (
                      <th
                        key={header.id}
                        scope="col"
                        aria-sort={ariaSort}
                        className={
                          isSortable
                            ? "p-0 text-xs font-semibold text-muted-foreground"
                            : "px-3 py-3 text-xs font-semibold text-muted-foreground"
                        }
                      >
                        {header.isPlaceholder ? null : isSortable ? (
                          <button
                            type="button"
                            aria-description="Dapat diurutkan"
                            onClick={() => onSortToggle(colId as AttendanceReportSortField)}
                            className="flex min-h-11 w-full items-center gap-1.5 px-3 py-2.5 text-left text-xs font-semibold text-foreground transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                          >
                            <table.FlexRender header={header} />
                            <HugeiconsIcon
                              icon={
                                isCurrentSort
                                  ? sortDir === "asc"
                                    ? ArrowUp01Icon
                                    : ArrowDown01Icon
                                  : ArrowUpDownIcon
                              }
                              size={14}
                              strokeWidth={2}
                              aria-hidden="true"
                              className={
                                isCurrentSort ? "text-primary" : "text-muted-foreground/70"
                              }
                            />
                            {isCurrentSort ? (
                              <span className="sr-only">
                                {sortDir === "asc" ? "menaik" : "menurun"}
                              </span>
                            ) : null}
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
                  <td colSpan={8} className="px-4 py-12 text-center text-sm text-muted-foreground">
                    {emptyMessage}
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <tr key={row.id} className="transition-colors hover:bg-surface-subtle/40">
                    {row.getAllCells().map((cell) => (
                      <td key={cell.id} className="px-3 py-3 align-middle">
                        <table.FlexRender cell={cell} />
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>

            {rows.length > 0 ? (
              <tfoot>
                <tr className="border-t border-border bg-surface-subtle/60">
                  <th
                    scope="row"
                    className="px-3 py-3 text-left text-xs font-semibold text-foreground"
                  >
                    Jumlah filter ini
                  </th>
                  <td className="px-3 py-3 text-xs text-muted-foreground">Sesuai filter</td>
                  <td className="px-3 py-3">
                    <CountCell value={totals.present} tone="present" />
                  </td>
                  <td className="px-3 py-3">
                    <CountCell value={totals.late} tone="late" />
                  </td>
                  <td className="px-3 py-3">
                    <CountCell value={totals.excused} />
                  </td>
                  <td className="px-3 py-3">
                    <CountCell value={totals.sick} />
                  </td>
                  <td className="px-3 py-3">
                    <CountCell value={totals.absent} tone="absent" />
                  </td>
                  <td className="px-3 py-3">
                    <CountCell value={totals.unrecorded} />
                  </td>
                </tr>
              </tfoot>
            ) : null}
          </table>

          <PaginationBar
            pageNumber={pageNumber}
            sortField={sortField}
            sortDir={sortDir}
            isFetching={isFetching}
            canGoPrevious={canGoPrevious}
            nextCursor={nextCursor}
            onPreviousPage={onPreviousPage}
            onNextPage={onNextPage}
          />
        </section>

        {rows.length > 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Total kedatangan pada filter ini{" "}
            <span className="tabular-nums text-foreground">
              {formatCount(arrivalTotal(totals.present, totals.late))}
            </span>
            , yaitu Hadir ditambah Terlambat.
          </p>
        ) : null}
      </div>

      <div className="space-y-3 md:hidden">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label
              htmlFor={`${baseId}-mobile-sort`}
              className="text-sm font-medium text-foreground"
            >
              Urutkan
            </label>
            <select
              id={`${baseId}-mobile-sort`}
              value={sortField}
              onChange={(event) => {
                const nextField = event.target.value as AttendanceReportSortField;
                if (nextField !== sortField) {
                  onSortToggle(nextField);
                }
              }}
              className="flex min-h-11 w-full rounded-lg border border-border-strong bg-surface px-3 pr-7 text-base text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30 sm:text-sm"
            >
              {(Object.keys(REPORT_SORT_LABELS) as AttendanceReportSortField[]).map((field) => (
                <option key={field} value={field}>
                  {REPORT_SORT_LABELS[field]}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">Arah urutan</p>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 w-full"
              onClick={() => onSortToggle(sortField)}
            >
              {sortDir === "asc" ? "Menaik" : "Menurun"}
            </Button>
          </div>
        </div>

        <p className="text-xs font-medium text-muted-foreground">
          Menampilkan{" "}
          <span className="tabular-nums text-foreground">{formatCount(rows.length)}</span> dari{" "}
          <span className="tabular-nums text-foreground">{formatCount(filteredCount)}</span> baris
          rekap. Halaman <span className="tabular-nums text-foreground">{pageNumber}</span>.
        </p>

        {rows.length === 0 ? (
          <p className="rounded-xl border border-border bg-surface px-4 py-8 text-center text-sm text-muted-foreground">
            {emptyMessage}
          </p>
        ) : (
          <ul className="m-0 list-none space-y-3 p-0">
            {rows.map((row) => {
              const rowKey = `${row.dateKey}:${row.classId}`;
              const expanded = expandedKeys.has(rowKey);
              const detailsId = `${baseId}-detail-${row.dateKey}-${row.classId}`;
              return (
                <li key={rowKey} className="rounded-xl border border-border bg-surface p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold tabular-nums text-foreground">
                        {formatReportDate(row.dateKey)}
                      </p>
                      <p className="text-sm text-foreground">Kelas {row.className}</p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-11"
                      aria-expanded={expanded}
                      aria-controls={detailsId}
                      onClick={() => toggleExpanded(rowKey)}
                    >
                      {expanded ? "Tutup rincian" : "Buka rincian"}
                    </Button>
                  </div>

                  <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                    <div>
                      <dt className="text-xs text-muted-foreground">Hadir</dt>
                      <dd className="m-0 font-semibold">
                        <CountCell value={row.present} tone="present" />
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Terlambat</dt>
                      <dd className="m-0 font-semibold">
                        <CountCell value={row.late} tone="late" />
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Alfa</dt>
                      <dd className="m-0 font-semibold">
                        <CountCell value={row.absent} tone="absent" />
                      </dd>
                    </div>
                  </dl>

                  {expanded ? (
                    <dl
                      id={detailsId}
                      className="mt-3 grid grid-cols-2 gap-2 border-t border-border pt-3 text-sm"
                    >
                      <div>
                        <dt className="text-xs text-muted-foreground">Izin</dt>
                        <dd className="m-0">
                          <CountCell value={row.excused} />
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Sakit</dt>
                        <dd className="m-0">
                          <CountCell value={row.sick} />
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Belum ada catatan</dt>
                        <dd className="m-0">
                          <CountCell value={row.unrecorded} />
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Total kedatangan</dt>
                        <dd className="m-0 tabular-nums text-foreground">
                          {formatCount(arrivalTotal(row.present, row.late))}
                        </dd>
                      </div>
                    </dl>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}

        {rows.length > 0 ? (
          <div className="rounded-xl border border-border bg-surface px-4 py-3 text-sm">
            <p className="font-medium text-foreground">Jumlah filter ini</p>
            <p className="mt-1 text-muted-foreground">
              Hadir{" "}
              <span className="tabular-nums text-status-present">
                {formatCount(totals.present)}
              </span>
              {", "}
              Terlambat{" "}
              <span className="tabular-nums text-status-late">{formatCount(totals.late)}</span>
              {", "}
              Alfa{" "}
              <span className="tabular-nums text-status-reject">{formatCount(totals.absent)}</span>
              {", "}
              total kedatangan{" "}
              <span className="tabular-nums text-foreground">
                {formatCount(arrivalTotal(totals.present, totals.late))}
              </span>
              .
            </p>
            <p className="mt-1 text-muted-foreground">
              Izin{" "}
              <span className="tabular-nums text-foreground">{formatCount(totals.excused)}</span>
              {", "}
              Sakit <span className="tabular-nums text-foreground">{formatCount(totals.sick)}</span>
              {", "}
              belum ada catatan{" "}
              <span className="tabular-nums text-foreground">{formatCount(totals.unrecorded)}</span>
              .
            </p>
          </div>
        ) : null}

        <div className="rounded-xl border border-border bg-surface">
          <PaginationBar
            pageNumber={pageNumber}
            sortField={sortField}
            sortDir={sortDir}
            isFetching={isFetching}
            canGoPrevious={canGoPrevious}
            nextCursor={nextCursor}
            onPreviousPage={onPreviousPage}
            onNextPage={onNextPage}
          />
        </div>
      </div>
    </div>
  );
}

function PaginationBar({
  pageNumber,
  sortField,
  sortDir,
  isFetching,
  canGoPrevious,
  nextCursor,
  onPreviousPage,
  onNextPage,
}: {
  pageNumber: number;
  sortField: AttendanceReportSortField;
  sortDir: SortDirection;
  isFetching: boolean;
  canGoPrevious: boolean;
  nextCursor: string | null;
  onPreviousPage: () => void;
  onNextPage: () => void;
}) {
  if (!canGoPrevious && nextCursor === null) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface-subtle/50 px-4 py-3">
      <p className="text-xs text-muted-foreground">
        Halaman <strong className="font-semibold tabular-nums text-foreground">{pageNumber}</strong>{" "}
        · Diurutkan menurut{" "}
        <span className="font-medium text-foreground">
          {REPORT_SORT_LABELS[sortField]} ({sortDir === "asc" ? "menaik" : "menurun"})
        </span>
      </p>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-10"
          disabled={!canGoPrevious || isFetching}
          onClick={onPreviousPage}
        >
          Sebelumnya
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-10"
          disabled={!nextCursor || isFetching}
          onClick={onNextPage}
        >
          Berikutnya
          <HugeiconsIcon icon={ArrowRight01Icon} size={14} strokeWidth={2} aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
