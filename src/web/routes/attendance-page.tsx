import {
  AlertCircleIcon,
  ArrowDown01Icon,
  ArrowRight01Icon,
  ArrowUp01Icon,
  ArrowUpDownIcon,
  Edit02Icon,
  PrinterIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ATTENDANCE_SOURCE_LABELS,
  type AttendanceListRow,
  type AttendanceListSortField,
  type AttendanceListStatusFilter,
  type AttendanceVisibleClass,
} from "@shared/attendance";
import type { SortDirection } from "@shared/students";
import { useQuery } from "@tanstack/react-query";
import { createColumnHelper, tableFeatures, useTable } from "@tanstack/react-table";
import { Fragment, useEffect, useId, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import type { MePayload } from "@/lib/auth";
import { fetchAttendanceList } from "./attendance/api";
import { CorrectionDialog } from "./attendance/correction-dialog";
import {
  formatAttendanceDate,
  formatAttendanceTime,
  todayDateKeyInTimeZone,
} from "./attendance/format";
import { downloadClassReportPdf } from "./attendance/run-class-report-export";
import { AttendanceStatusBadge } from "./attendance/status-badge";

const attendanceTableFeatures = tableFeatures({});
const columnHelper = createColumnHelper<typeof attendanceTableFeatures, AttendanceListRow>();

const SORTABLE_COLUMN_LABELS: Record<AttendanceListSortField, string> = {
  arrivalTime: "Jam datang",
  studentName: "Nama siswa",
};

const STATUS_FILTER_LABELS: Record<AttendanceListStatusFilter, string> = {
  all: "Semua status",
  present: "Hadir",
  late: "Terlambat",
  excused: "Izin",
  sick: "Sakit",
  absent: "Alfa",
  unrecorded: "Belum ada catatan",
};

const EMPTY_ROWS: AttendanceListRow[] = [];
const EMPTY_CLASSES: AttendanceVisibleClass[] = [];

function sortFieldFromColumnId(columnId: string): AttendanceListSortField | null {
  if (columnId === "studentName" || columnId === "arrivalTime") {
    return columnId;
  }
  return null;
}

export function AttendancePage({ session }: { session: MePayload }) {
  const baseId = useId();
  const defaultDateKey = todayDateKeyInTimeZone(session.school.timezone);

  const [dateKey, setDateKey] = useState(defaultDateKey);
  const [classFilter, setClassFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<AttendanceListStatusFilter>("all");
  const [sortField, setSortField] = useState<AttendanceListSortField>("studentName");
  const [sortDir, setSortDir] = useState<SortDirection>("asc");
  const [pageSize, setPageSize] = useState<"25" | "50" | "100">("25");
  const [cursorStack, setCursorStack] = useState<string[]>([]);
  const [sortAnnouncement, setSortAnnouncement] = useState("");
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const [correctingRow, setCorrectingRow] = useState<Extract<
    AttendanceListRow,
    { kind: "recorded" }
  > | null>(null);
  const [exportBusy, setExportBusy] = useState(false);

  const currentCursor = cursorStack[cursorStack.length - 1];
  const queryDateKey = dateKey || defaultDateKey;

  const listQuery = useQuery({
    queryKey: [
      "attendance",
      "list",
      {
        dateKey: queryDateKey,
        classId: classFilter,
        status: statusFilter,
        sort: sortField,
        dir: sortDir,
        limit: pageSize,
        cursor: currentCursor ?? null,
      },
    ],
    queryFn: () =>
      fetchAttendanceList({
        dateKey: queryDateKey,
        ...(classFilter !== "all" ? { classId: classFilter } : {}),
        status: statusFilter,
        sort: sortField,
        dir: sortDir,
        limit: pageSize,
        ...(currentCursor ? { cursor: currentCursor } : {}),
      }),
  });

  const pageRows = listQuery.data?.rows ?? EMPTY_ROWS;
  const visibleClasses = listQuery.data?.visibleClasses ?? EMPTY_CLASSES;
  const academicYear = listQuery.data?.academicYear ?? session.school.academicYear;
  const resolvedDateKey = listQuery.data?.dateKey ?? dateKey;
  const filteredCount = listQuery.data?.filteredCount ?? 0;
  const recordedCount = listQuery.data?.recordedCount ?? 0;
  const unrecordedCount = listQuery.data?.unrecordedCount ?? 0;
  const nextCursor = listQuery.data?.nextCursor ?? null;
  const canCorrectAny = listQuery.data?.canCorrectAny ?? false;

  useEffect(() => {
    if (classFilter === "all" || visibleClasses.length === 0) {
      return;
    }
    if (!visibleClasses.some((cls) => cls.classId === classFilter)) {
      setClassFilter("all");
      setCursorStack([]);
    }
  }, [classFilter, visibleClasses]);

  const hasActiveFilters =
    queryDateKey !== defaultDateKey || classFilter !== "all" || statusFilter !== "all";

  const handleSortToggle = (targetField: AttendanceListSortField) => {
    const nextDir: SortDirection =
      sortField === targetField ? (sortDir === "asc" ? "desc" : "asc") : "asc";
    setSortField(targetField);
    setSortDir(nextDir);
    setCursorStack([]);
    setSortAnnouncement(
      `Tabel absensi diurutkan berdasarkan ${SORTABLE_COLUMN_LABELS[targetField]} (${
        nextDir === "asc" ? "menaik" : "menurun"
      }).`,
    );
  };

  const resetFilters = () => {
    setDateKey(defaultDateKey);
    setClassFilter("all");
    setStatusFilter("all");
    setCursorStack([]);
    setExpandedRowId(null);
  };

  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor("studentName", {
          id: "studentName",
          header: "Nama siswa",
          cell: ({ row }) => {
            const item = row.original;
            return (
              <div className="min-w-[11rem] space-y-0.5">
                <p className="font-medium text-foreground">{item.studentName}</p>
                <p className="text-xs tabular-nums text-muted-foreground">NISN {item.nisn}</p>
              </div>
            );
          },
        }),
        columnHelper.accessor("className", {
          id: "className",
          header: "Kelas",
          cell: ({ row }) => (
            <span className="font-medium text-foreground">Kelas {row.original.className}</span>
          ),
        }),
        columnHelper.display({
          id: "status",
          header: "Status",
          cell: ({ row }) => <AttendanceStatusBadge row={row.original} />,
        }),
        columnHelper.accessor("arrivalTime", {
          id: "arrivalTime",
          header: "Jam datang",
          cell: ({ row }) => (
            <span className="tabular-nums text-foreground">
              {row.original.arrivalTime
                ? formatAttendanceTime(row.original.arrivalTime)
                : "Tidak ada jam datang"}
            </span>
          ),
        }),
        columnHelper.display({
          id: "source",
          header: "Sumber",
          cell: ({ row }) => {
            const item = row.original;
            if (item.kind === "unrecorded") {
              return <span className="text-muted-foreground">Belum dicatat</span>;
            }
            return (
              <div className="space-y-0.5">
                <p className="text-foreground">{ATTENDANCE_SOURCE_LABELS[item.source]}</p>
                <p className="text-xs text-muted-foreground">{item.recordedByName}</p>
              </div>
            );
          },
        }),
        columnHelper.display({
          id: "actions",
          header: "Tindakan",
          cell: ({ row }) => {
            const item = row.original;
            if (item.kind === "recorded" && item.canCorrect) {
              return (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={() => setCorrectingRow(item)}
                >
                  <HugeiconsIcon icon={Edit02Icon} size={16} strokeWidth={2} aria-hidden="true" />
                  Koreksi
                </Button>
              );
            }
            if (item.kind === "unrecorded") {
              return (
                <p className="max-w-[14rem] text-xs leading-relaxed text-muted-foreground">
                  Koreksi hanya untuk catatan yang sudah ada.
                </p>
              );
            }
            return <span className="text-xs text-muted-foreground">Tidak bisa dikoreksi</span>;
          },
        }),
      ]),
    [],
  );

  const table = useTable({
    features: attendanceTableFeatures,
    columns,
    data: pageRows,
  });

  const emptyMessage = (() => {
    if (visibleClasses.length === 0 && listQuery.isSuccess) {
      return "Tidak ada kelas yang bisa Anda buka pada tanggal ini. Pilih tanggal lain, atau minta Admin memeriksa penugasan kelas Anda.";
    }
    if (hasActiveFilters) {
      return "Tidak ada siswa yang cocok dengan filter ini. Ubah tanggal, kelas, atau status, atau hapus filter.";
    }
    return "Belum ada siswa pada tanggal ini. Coba tanggal lain, atau pastikan data siswa sudah diisi TU.";
  })();

  return (
    <div className="space-y-6">
      <header className="space-y-1 border-b border-border pb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Absensi kelas
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Catatan kehadiran pada {formatAttendanceDate(resolvedDateKey)}. Tahun ajaran{" "}
          <span className="font-medium tabular-nums text-foreground">{academicYear}</span>. Siswa
          tanpa catatan tampil sebagai belum ada catatan.
        </p>
        {listQuery.isSuccess ? (
          <p className="text-sm text-muted-foreground">
            {canCorrectAny
              ? "Anda dapat mengoreksi catatan yang sudah ada pada kelas yang masih Anda ampu."
              : "Anda dapat melihat catatan ini. Koreksi hanya dilakukan wali kelas yang masih bertugas atau Admin."}
          </p>
        ) : null}
      </header>

      <search
        aria-label="Filter daftar absensi"
        className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:flex lg:flex-wrap"
      >
        <div className="space-y-1 lg:w-48">
          <Label htmlFor={`${baseId}-date`}>Tanggal</Label>
          <input
            id={`${baseId}-date`}
            name="dateKey"
            type="date"
            value={dateKey}
            onChange={(event) => {
              const nextDate = event.target.value;
              setDateKey(nextDate || defaultDateKey);
              setCursorStack([]);
              setExpandedRowId(null);
            }}
            className="flex min-h-11 w-full rounded-lg border border-border-strong bg-surface px-3.5 py-2 text-base text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
          />
        </div>

        <div className="space-y-1 lg:w-48">
          <Label htmlFor={`${baseId}-class`}>Kelas</Label>
          <select
            id={`${baseId}-class`}
            name="classId"
            value={classFilter}
            onChange={(event) => {
              setClassFilter(event.target.value);
              setCursorStack([]);
              setExpandedRowId(null);
            }}
            className="flex min-h-11 w-full rounded-lg border border-border-strong bg-surface px-3 pr-7 text-base text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30 sm:text-sm"
          >
            <option value="all">Semua kelas</option>
            {visibleClasses.map((cls) => (
              <option key={cls.classId} value={cls.classId}>
                Kelas {cls.className}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1 lg:w-52">
          <Label htmlFor={`${baseId}-status`}>Status</Label>
          <select
            id={`${baseId}-status`}
            name="status"
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value as AttendanceListStatusFilter);
              setCursorStack([]);
              setExpandedRowId(null);
            }}
            className="flex min-h-11 w-full rounded-lg border border-border-strong bg-surface px-3 pr-7 text-base text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30 sm:text-sm"
          >
            {(Object.keys(STATUS_FILTER_LABELS) as AttendanceListStatusFilter[]).map((value) => (
              <option key={value} value={value}>
                {STATUS_FILTER_LABELS[value]}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1 lg:w-36">
          <Label htmlFor={`${baseId}-limit`}>Baris/halaman</Label>
          <select
            id={`${baseId}-limit`}
            name="limit"
            value={pageSize}
            onChange={(event) => {
              setPageSize(event.target.value as "25" | "50" | "100");
              setCursorStack([]);
              setExpandedRowId(null);
            }}
            className="flex min-h-11 w-full rounded-lg border border-border-strong bg-surface px-3 pr-7 text-base tabular-nums text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30 sm:text-sm"
          >
            <option value="25">25 baris</option>
            <option value="50">50 baris</option>
            <option value="100">100 baris</option>
          </select>
        </div>

        {hasActiveFilters ? (
          <Button
            type="button"
            variant="ghost"
            className="min-h-11 justify-self-start"
            onClick={resetFilters}
          >
            Hapus filter
          </Button>
        ) : null}
      </search>

      <section aria-labelledby={`${baseId}-export-heading`} className="space-y-3">
        <div className="space-y-1">
          <h2 id={`${baseId}-export-heading`} className="text-base font-semibold text-foreground">
            Unduh laporan
          </h2>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            PDF memakai tanggal, kelas, status, dan urutan yang sedang dipilih. Semua siswa pada
            filter ini ikut diunduh, bukan hanya halaman tabel.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          disabled={exportBusy || listQuery.isPending}
          onClick={() => {
            void (async () => {
              setExportBusy(true);
              try {
                const selectedClass = visibleClasses.find((item) => item.classId === classFilter);
                await downloadClassReportPdf({
                  session,
                  dateKey: queryDateKey,
                  classId: classFilter === "all" ? null : classFilter,
                  classLabel:
                    classFilter === "all"
                      ? "Semua kelas"
                      : `Kelas ${selectedClass?.className ?? classFilter}`,
                  status: statusFilter,
                  sort: sortField,
                  dir: sortDir,
                });
              } catch (error) {
                toast.error(
                  error instanceof Error
                    ? error.message
                    : "PDF laporan kelas gagal disusun. Coba lagi.",
                );
              } finally {
                setExportBusy(false);
              }
            })();
          }}
        >
          <HugeiconsIcon icon={PrinterIcon} size={16} strokeWidth={2} aria-hidden="true" />
          {exportBusy ? "Menyusun PDF…" : "Unduh PDF laporan kelas"}
        </Button>
      </section>

      <p role="status" className="sr-only">
        {sortAnnouncement}
      </p>

      {listQuery.isPending ? <Skeleton className="h-72 w-full rounded-xl" /> : null}

      {listQuery.isError ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-rose-700/25 bg-rose-50 px-5 py-4 text-sm text-rose-900 sm:flex-row sm:items-start sm:justify-between"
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
              <p className="font-medium">Daftar absensi gagal dimuat.</p>
              <p>{listQuery.error.message}</p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 bg-surface"
            onClick={() => void listQuery.refetch()}
          >
            Coba lagi
          </Button>
        </div>
      ) : null}

      {listQuery.isSuccess ? (
        <>
          <div className="flex flex-wrap items-center gap-2 md:hidden">
            <Button
              type="button"
              variant={sortField === "studentName" ? "default" : "outline"}
              className="min-h-11"
              aria-pressed={sortField === "studentName"}
              onClick={() => handleSortToggle("studentName")}
            >
              Urut nama
              {sortField === "studentName" ? (sortDir === "asc" ? " · A–Z" : " · Z–A") : ""}
            </Button>
            <Button
              type="button"
              variant={sortField === "arrivalTime" ? "default" : "outline"}
              className="min-h-11"
              aria-pressed={sortField === "arrivalTime"}
              onClick={() => handleSortToggle("arrivalTime")}
            >
              Urut jam datang
              {sortField === "arrivalTime" ? (sortDir === "asc" ? " · awal" : " · akhir") : ""}
            </Button>
          </div>

          <section
            aria-labelledby={`${baseId}-mobile-caption`}
            className="overflow-hidden rounded-xl border border-border bg-surface md:hidden"
          >
            <h2
              id={`${baseId}-mobile-caption`}
              className="border-b border-border px-4 py-3 text-xs font-medium text-muted-foreground"
            >
              Menampilkan <span className="tabular-nums text-foreground">{pageRows.length}</span>{" "}
              dari <span className="tabular-nums text-foreground">{filteredCount}</span> siswa ·{" "}
              <span className="tabular-nums text-foreground">{recordedCount}</span> tercatat ·{" "}
              <span className="tabular-nums text-foreground">{unrecordedCount}</span> belum ada
              catatan
            </h2>

            {pageRows.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm leading-relaxed text-muted-foreground">
                {emptyMessage}
              </p>
            ) : (
              <ul className="m-0 list-none divide-y divide-border p-0">
                {pageRows.map((item) => {
                  const expanded = expandedRowId === item.id;
                  const detailsId = `${baseId}-detail-${item.id}`;
                  return (
                    <li key={item.id} className="px-4 py-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <p className="font-medium text-foreground">{item.studentName}</p>
                          <AttendanceStatusBadge row={item} />
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          className="min-h-11 shrink-0"
                          aria-expanded={expanded}
                          aria-controls={detailsId}
                          onClick={() => setExpandedRowId(expanded ? null : item.id)}
                        >
                          {expanded ? "Tutup detail" : "Lihat detail"}
                        </Button>
                      </div>

                      {expanded ? (
                        <div
                          id={detailsId}
                          className="mt-3 space-y-2 text-sm text-muted-foreground"
                        >
                          <p>
                            Kelas {item.className} · NISN{" "}
                            <span className="tabular-nums">{item.nisn}</span>
                          </p>
                          <p>
                            Jam datang:{" "}
                            <span className="tabular-nums text-foreground">
                              {item.arrivalTime
                                ? formatAttendanceTime(item.arrivalTime)
                                : "Tidak ada jam datang"}
                            </span>
                          </p>
                          {item.kind === "recorded" ? (
                            <>
                              <p>Sumber: {ATTENDANCE_SOURCE_LABELS[item.source]}</p>
                              <p>Dicatat oleh {item.recordedByName}</p>
                              {item.reason ? <p>Alasan: {item.reason}</p> : null}
                              {item.canCorrect ? (
                                <Button
                                  type="button"
                                  className="min-h-11"
                                  onClick={() => setCorrectingRow(item)}
                                >
                                  <HugeiconsIcon
                                    icon={Edit02Icon}
                                    size={16}
                                    strokeWidth={2}
                                    aria-hidden="true"
                                  />
                                  Koreksi catatan
                                </Button>
                              ) : (
                                <p>Anda tidak dapat mengoreksi catatan ini.</p>
                              )}
                            </>
                          ) : (
                            <p>
                              Koreksi hanya untuk catatan yang sudah ada. Siswa ini belum punya
                              catatan pada tanggal ini.
                            </p>
                          )}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}

            {(cursorStack.length > 0 || nextCursor !== null) && pageRows.length > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface-subtle/50 px-4 py-3">
                <p className="text-xs text-muted-foreground">
                  Halaman{" "}
                  <strong className="font-semibold tabular-nums text-foreground">
                    {cursorStack.length + 1}
                  </strong>
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11"
                    disabled={cursorStack.length === 0 || listQuery.isFetching}
                    onClick={() => {
                      setCursorStack((prev) => prev.slice(0, -1));
                      setExpandedRowId(null);
                    }}
                  >
                    Sebelumnya
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11"
                    disabled={!nextCursor || listQuery.isFetching}
                    onClick={() => {
                      if (nextCursor) {
                        setCursorStack((prev) => [...prev, nextCursor]);
                        setExpandedRowId(null);
                      }
                    }}
                  >
                    Berikutnya
                    <HugeiconsIcon
                      icon={ArrowRight01Icon}
                      size={14}
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  </Button>
                </div>
              </div>
            ) : null}
          </section>

          <section
            // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users need focusable scroll container for wide data tables
            tabIndex={0}
            aria-labelledby={`${baseId}-table-caption`}
            className="hidden overflow-x-auto rounded-xl border border-border bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:block"
          >
            <table className="w-full min-w-[48rem] border-collapse text-left text-sm">
              <caption
                id={`${baseId}-table-caption`}
                className="border-b border-border px-3.5 py-3 text-left text-xs font-medium text-muted-foreground"
              >
                Menampilkan <span className="tabular-nums text-foreground">{pageRows.length}</span>{" "}
                dari <span className="tabular-nums text-foreground">{filteredCount}</span> siswa ·{" "}
                <span className="tabular-nums text-foreground">{recordedCount}</span> tercatat ·{" "}
                <span className="tabular-nums text-foreground">{unrecordedCount}</span> belum ada
                catatan · Halaman{" "}
                <span className="tabular-nums text-foreground">{cursorStack.length + 1}</span>
              </caption>

              <thead className="bg-surface-subtle">
                {table.getHeaderGroups().map((group) => (
                  <tr key={group.id} className="border-b border-border">
                    {group.headers.map((header) => {
                      const sortableField = sortFieldFromColumnId(header.column.id);
                      const isCurrentSort = sortableField !== null && sortField === sortableField;
                      const ariaSort = isCurrentSort
                        ? sortDir === "asc"
                          ? "ascending"
                          : "descending"
                        : sortableField
                          ? "none"
                          : undefined;

                      return (
                        <th
                          key={header.id}
                          scope="col"
                          aria-sort={ariaSort}
                          className={
                            header.column.id === "actions"
                              ? "px-3.5 py-3 text-right text-xs font-semibold text-muted-foreground"
                              : sortableField
                                ? "p-0 text-xs font-semibold text-muted-foreground"
                                : "px-3 py-3 text-xs font-semibold text-muted-foreground"
                          }
                        >
                          {header.isPlaceholder ? null : sortableField ? (
                            <button
                              type="button"
                              aria-description="Dapat diurutkan"
                              onClick={() => handleSortToggle(sortableField)}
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
                    <td
                      colSpan={6}
                      className="px-4 py-12 text-center text-sm leading-relaxed text-muted-foreground"
                    >
                      {emptyMessage}
                    </td>
                  </tr>
                ) : (
                  table.getRowModel().rows.map((row) => {
                    const item = row.original;
                    const expanded = expandedRowId === item.id;
                    return (
                      <Fragment key={row.id}>
                        <tr className="transition-colors hover:bg-surface-subtle/40">
                          {row.getAllCells().map((cell) => (
                            <td
                              key={cell.id}
                              className={
                                cell.column.id === "actions"
                                  ? "px-3.5 py-3 text-right align-middle"
                                  : "px-3 py-3 align-middle"
                              }
                            >
                              {cell.column.id === "studentName" ? (
                                <div className="flex items-start justify-between gap-2">
                                  <table.FlexRender cell={cell} />
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    className="min-h-11 lg:hidden"
                                    aria-expanded={expanded}
                                    onClick={() => setExpandedRowId(expanded ? null : item.id)}
                                  >
                                    {expanded ? "Tutup" : "Detail"}
                                  </Button>
                                </div>
                              ) : (
                                <table.FlexRender cell={cell} />
                              )}
                            </td>
                          ))}
                        </tr>
                        {expanded ? (
                          <tr className="bg-surface-subtle/40 lg:hidden">
                            <td colSpan={6} className="px-3 py-3 text-sm text-muted-foreground">
                              {item.kind === "recorded" ? (
                                <div className="space-y-1">
                                  <p>Sumber: {ATTENDANCE_SOURCE_LABELS[item.source]}</p>
                                  <p>Dicatat oleh {item.recordedByName}</p>
                                  {item.reason ? <p>Alasan: {item.reason}</p> : null}
                                </div>
                              ) : (
                                <p>
                                  Koreksi hanya untuk catatan yang sudah ada. Siswa ini belum punya
                                  catatan pada tanggal ini.
                                </p>
                              )}
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })
                )}
              </tbody>
            </table>

            {(cursorStack.length > 0 || nextCursor !== null) && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface-subtle/50 px-4 py-3">
                <p className="text-xs text-muted-foreground">
                  Halaman{" "}
                  <strong className="font-semibold tabular-nums text-foreground">
                    {cursorStack.length + 1}
                  </strong>{" "}
                  · Pengurutan berdasarkan{" "}
                  <span className="font-medium text-foreground">
                    {SORTABLE_COLUMN_LABELS[sortField]} (
                    {sortField === "studentName"
                      ? sortDir === "asc"
                        ? "A–Z"
                        : "Z–A"
                      : sortDir === "asc"
                        ? "paling awal"
                        : "paling akhir"}
                    )
                  </span>
                </p>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11"
                    disabled={cursorStack.length === 0 || listQuery.isFetching}
                    onClick={() => {
                      setCursorStack((prev) => prev.slice(0, -1));
                      setExpandedRowId(null);
                    }}
                  >
                    Sebelumnya
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11"
                    disabled={!nextCursor || listQuery.isFetching}
                    onClick={() => {
                      if (nextCursor) {
                        setCursorStack((prev) => [...prev, nextCursor]);
                        setExpandedRowId(null);
                      }
                    }}
                  >
                    Berikutnya
                    <HugeiconsIcon
                      icon={ArrowRight01Icon}
                      size={14}
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  </Button>
                </div>
              </div>
            )}
          </section>
        </>
      ) : null}

      <CorrectionDialog
        row={correctingRow}
        onOpenChange={(open) => {
          if (!open) {
            setCorrectingRow(null);
          }
        }}
      />
    </div>
  );
}
