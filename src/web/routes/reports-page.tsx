import { AlertCircleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { AttendanceVisibleClass } from "@shared/attendance";
import {
  type AttendanceReportQuery,
  type AttendanceReportSortField,
  REPORT_MAX_RANGE_DAYS,
} from "@shared/reports";
import type { SortDirection } from "@shared/students";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import type { MePayload } from "@/lib/auth";
import { ReportExportPanel } from "./reports/export-panel";
import { fetchAttendanceReport } from "./reports/fetch-attendance-report";
import {
  formatReportDate,
  formatReportPeriod,
  inclusiveDayCount,
  isDateKey,
  todayDateKey,
} from "./reports/format";
import { REPORT_SORT_LABELS, ReportResults } from "./reports/report-results";

const EMPTY_CLASSES: AttendanceVisibleClass[] = [];
const PAGE_SIZES = ["25", "50", "100"] as const;
type PageSize = (typeof PAGE_SIZES)[number];
type PeriodMode = "single" | "range";

function periodError(
  mode: PeriodMode,
  dateKey: string,
  fromDate: string,
  toDate: string,
): string | null {
  if (mode === "single") {
    if (!isDateKey(dateKey)) {
      return "Pilih tanggal yang valid, lalu muat rekap lagi.";
    }
    return null;
  }
  if (!isDateKey(fromDate) || !isDateKey(toDate)) {
    return "Isi tanggal mulai dan tanggal akhir dengan benar.";
  }
  if (fromDate > toDate) {
    return "Tanggal mulai harus sama atau lebih awal daripada tanggal akhir.";
  }
  if (inclusiveDayCount(fromDate, toDate) > REPORT_MAX_RANGE_DAYS) {
    return `Rentang rekap paling lama ${REPORT_MAX_RANGE_DAYS} hari. Persempit tanggal mulai dan tanggal akhir.`;
  }
  return null;
}

export function ReportsPage({ session }: { session: MePayload }) {
  const baseId = useId();
  const defaultDate = todayDateKey(session.school.timezone);

  const [periodMode, setPeriodMode] = useState<PeriodMode>("single");
  const [dateKey, setDateKey] = useState(defaultDate);
  const [fromDate, setFromDate] = useState(defaultDate);
  const [toDate, setToDate] = useState(defaultDate);
  const [classFilter, setClassFilter] = useState("all");
  const [sortField, setSortField] = useState<AttendanceReportSortField>("dateKey");
  const [sortDir, setSortDir] = useState<SortDirection>("desc");
  const [pageSize, setPageSize] = useState<PageSize>("25");
  const [cursorStack, setCursorStack] = useState<string[]>([]);
  const [sortAnnouncement, setSortAnnouncement] = useState("");

  const currentCursor = cursorStack[cursorStack.length - 1];
  const filterError = periodError(periodMode, dateKey, fromDate, toDate);

  const queryInput = useMemo((): AttendanceReportQuery | null => {
    if (filterError) {
      return null;
    }
    const query: AttendanceReportQuery = {
      sort: sortField,
      dir: sortDir,
      limit: pageSize,
    };
    if (periodMode === "single") {
      query.dateKey = dateKey;
    } else {
      query.fromDate = fromDate;
      query.toDate = toDate;
    }
    if (classFilter !== "all") {
      query.classId = classFilter;
    }
    if (currentCursor) {
      query.cursor = currentCursor;
    }
    return query;
  }, [
    classFilter,
    currentCursor,
    dateKey,
    filterError,
    fromDate,
    pageSize,
    periodMode,
    sortDir,
    sortField,
    toDate,
  ]);

  const reportQuery = useQuery({
    queryKey: ["reports", "attendance", queryInput],
    enabled: queryInput !== null,
    queryFn: async () => {
      if (!queryInput) {
        throw new Error("Filter tanggal belum lengkap.");
      }
      return fetchAttendanceReport(queryInput);
    },
  });

  const visibleClasses = reportQuery.data?.visibleClasses ?? EMPTY_CLASSES;
  const [rememberedClasses, setRememberedClasses] =
    useState<AttendanceVisibleClass[]>(EMPTY_CLASSES);

  useEffect(() => {
    if (reportQuery.isSuccess && reportQuery.data) {
      setRememberedClasses(reportQuery.data.visibleClasses);
    }
  }, [reportQuery.data, reportQuery.isSuccess]);
  const academicYear = reportQuery.data?.academicYear ?? session.school.academicYear;
  const rows = reportQuery.data?.rows ?? [];
  const filteredCount = reportQuery.data?.filteredCount ?? 0;
  const nextCursor = reportQuery.data?.nextCursor ?? null;
  const totals = reportQuery.data?.totals;
  const periodLabel = reportQuery.data
    ? formatReportPeriod(reportQuery.data.fromDate, reportQuery.data.toDate)
    : periodMode === "single"
      ? formatReportPeriod(dateKey, dateKey)
      : formatReportPeriod(fromDate, toDate);

  const hasActiveFilters =
    periodMode !== "single" ||
    dateKey !== defaultDate ||
    fromDate !== defaultDate ||
    toDate !== defaultDate ||
    classFilter !== "all";

  const resetPaging = () => {
    setCursorStack([]);
  };

  const handleSortToggle = (targetField: AttendanceReportSortField) => {
    const nextDir: SortDirection =
      sortField === targetField ? (sortDir === "asc" ? "desc" : "asc") : "asc";
    setSortField(targetField);
    setSortDir(nextDir);
    resetPaging();
    setSortAnnouncement(
      `Tabel rekap diurutkan berdasarkan ${REPORT_SORT_LABELS[targetField]} (${
        nextDir === "asc" ? "menaik" : "menurun"
      }).`,
    );
  };

  const classChoices = reportQuery.isSuccess ? visibleClasses : rememberedClasses;
  const classOptions = useMemo(() => {
    if (classFilter === "all" || classChoices.some((item) => item.classId === classFilter)) {
      return classChoices;
    }
    return [...classChoices, { classId: classFilter, className: "yang dipilih" }];
  }, [classChoices, classFilter]);
  const exportReady = reportQuery.isSuccess && !reportQuery.isFetching;

  return (
    <div className="space-y-6">
      <header className="space-y-1 border-b border-border pb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Rekap kehadiran
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Lihat jumlah Hadir, Terlambat, Izin, Sakit, Alfa, dan siswa yang belum ada catatan per
          tanggal dan kelas. Tahun ajaran{" "}
          <span className="font-semibold tabular-nums text-foreground">{academicYear}</span>. Nama
          dan NISN siswa tidak ditampilkan di rekap ini.
        </p>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Anda dapat mengunduh Excel, PDF, atau flyer JPG sesuai filter di halaman ini.
        </p>
      </header>

      <search
        aria-label="Filter rekap kehadiran"
        className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:flex lg:flex-wrap"
      >
        <div className="space-y-1 lg:w-44">
          <Label htmlFor={`${baseId}-period`}>Periode</Label>
          <select
            id={`${baseId}-period`}
            name="period"
            value={periodMode}
            onChange={(event) => {
              const nextMode = event.target.value as PeriodMode;
              setPeriodMode(nextMode);
              if (nextMode === "range") {
                setFromDate(dateKey);
                setToDate(dateKey);
              } else {
                setDateKey(fromDate);
              }
              resetPaging();
            }}
            className="flex min-h-11 w-full rounded-lg border border-border-strong bg-surface px-3 pr-7 text-base text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30 sm:text-sm"
          >
            <option value="single">Satu tanggal</option>
            <option value="range">Rentang tanggal</option>
          </select>
        </div>

        {periodMode === "single" ? (
          <div className="space-y-1 lg:w-48">
            <Label htmlFor={`${baseId}-date`}>Tanggal</Label>
            <Input
              id={`${baseId}-date`}
              name="dateKey"
              type="date"
              value={dateKey}
              onChange={(event) => {
                setDateKey(event.target.value);
                resetPaging();
              }}
            />
            {isDateKey(dateKey) ? (
              <p className="text-xs tabular-nums text-muted-foreground">
                {formatReportDate(dateKey)}
              </p>
            ) : null}
          </div>
        ) : (
          <>
            <div className="space-y-1 lg:w-48">
              <Label htmlFor={`${baseId}-from`}>Tanggal mulai</Label>
              <Input
                id={`${baseId}-from`}
                name="fromDate"
                type="date"
                value={fromDate}
                onChange={(event) => {
                  setFromDate(event.target.value);
                  resetPaging();
                }}
              />
              {isDateKey(fromDate) ? (
                <p className="text-xs tabular-nums text-muted-foreground">
                  {formatReportDate(fromDate)}
                </p>
              ) : null}
            </div>
            <div className="space-y-1 lg:w-48">
              <Label htmlFor={`${baseId}-to`}>Tanggal akhir</Label>
              <Input
                id={`${baseId}-to`}
                name="toDate"
                type="date"
                value={toDate}
                onChange={(event) => {
                  setToDate(event.target.value);
                  resetPaging();
                }}
              />
              {isDateKey(toDate) ? (
                <p className="text-xs tabular-nums text-muted-foreground">
                  {formatReportDate(toDate)}
                </p>
              ) : null}
            </div>
          </>
        )}

        <div className="space-y-1 lg:w-48">
          <Label htmlFor={`${baseId}-class`}>Kelas</Label>
          <select
            id={`${baseId}-class`}
            name="classId"
            value={classFilter}
            onChange={(event) => {
              setClassFilter(event.target.value);
              resetPaging();
            }}
            className="flex min-h-11 w-full rounded-lg border border-border-strong bg-surface px-3 pr-7 text-base text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30 sm:text-sm"
          >
            <option value="all">Semua kelas</option>
            {classOptions.map((item) => (
              <option key={item.classId} value={item.classId}>
                Kelas {item.className}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1 lg:w-36">
          <Label htmlFor={`${baseId}-limit`}>Baris per halaman</Label>
          <select
            id={`${baseId}-limit`}
            name="limit"
            value={pageSize}
            onChange={(event) => {
              setPageSize(event.target.value as PageSize);
              resetPaging();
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
            size="sm"
            className="min-h-11 justify-self-start"
            onClick={() => {
              setPeriodMode("single");
              setDateKey(defaultDate);
              setFromDate(defaultDate);
              setToDate(defaultDate);
              setClassFilter("all");
              resetPaging();
            }}
          >
            Hapus filter
          </Button>
        ) : null}
      </search>

      {filterError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-700/25 bg-rose-50 px-5 py-4 text-sm text-rose-900"
        >
          <HugeiconsIcon
            icon={AlertCircleIcon}
            size={18}
            strokeWidth={2}
            aria-hidden="true"
            className="mt-0.5 shrink-0"
          />
          <span>{filterError}</span>
        </div>
      ) : null}

      <p className="text-sm text-muted-foreground">
        Periode yang ditampilkan:{" "}
        <span className="font-medium tabular-nums text-foreground">{periodLabel}</span>
        {classFilter !== "all"
          ? `. Kelas ${classOptions.find((item) => item.classId === classFilter)?.className ?? classFilter}`
          : ". Semua kelas yang boleh Anda lihat"}
        .
      </p>

      <ReportExportPanel
        session={session}
        periodMode={periodMode}
        dateKey={dateKey}
        fromDate={fromDate}
        toDate={toDate}
        classFilter={classFilter}
        classLabel={
          classFilter === "all"
            ? "Semua kelas"
            : `Kelas ${classOptions.find((item) => item.classId === classFilter)?.className ?? classFilter}`
        }
        sortField={sortField}
        sortDir={sortDir}
        filterError={filterError}
        exportReady={exportReady}
      />

      <p role="status" className="sr-only">
        {sortAnnouncement}
      </p>

      {reportQuery.isPending && queryInput !== null ? (
        <Skeleton className="h-72 w-full rounded-xl" />
      ) : null}

      {reportQuery.isError ? (
        <div
          role="alert"
          className="space-y-3 rounded-xl border border-rose-700/25 bg-rose-50 px-5 py-4 text-sm text-rose-900"
        >
          <div className="flex items-start gap-2.5">
            <HugeiconsIcon
              icon={AlertCircleIcon}
              size={18}
              strokeWidth={2}
              aria-hidden="true"
              className="mt-0.5 shrink-0"
            />
            <span>{reportQuery.error.message}</span>
          </div>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 bg-surface"
            onClick={() => void reportQuery.refetch()}
          >
            Coba lagi
          </Button>
        </div>
      ) : null}

      {reportQuery.isSuccess && totals ? (
        visibleClasses.length === 0 && rows.length === 0 && classFilter === "all" ? (
          <div className="rounded-xl border border-border bg-surface px-5 py-8">
            <h2 className="text-base font-semibold text-foreground">
              Belum ada kelas yang bisa dilihat
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Rekap hanya menampilkan kelas sesuai hak akses Anda. Jika Anda wali kelas, minta Admin
              memeriksa penugasan kelas. Jika kelas sudah ada, ubah tanggal atau hapus filter.
            </p>
          </div>
        ) : (
          <ReportResults
            baseId={baseId}
            rows={rows}
            totals={totals}
            filteredCount={filteredCount}
            pageNumber={cursorStack.length + 1}
            sortField={sortField}
            sortDir={sortDir}
            hasActiveFilters={hasActiveFilters}
            isFetching={reportQuery.isFetching}
            canGoPrevious={cursorStack.length > 0}
            nextCursor={nextCursor}
            onSortToggle={handleSortToggle}
            onPreviousPage={() => setCursorStack((prev) => prev.slice(0, -1))}
            onNextPage={() => {
              if (nextCursor) {
                setCursorStack((prev) => [...prev, nextCursor]);
              }
            }}
          />
        )
      ) : null}
    </div>
  );
}
