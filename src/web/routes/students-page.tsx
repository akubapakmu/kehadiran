import {
  AlertCircleIcon,
  ArrowDown01Icon,
  ArrowLeftRightIcon,
  ArrowRight01Icon,
  ArrowUp01Icon,
  ArrowUpDownIcon,
  Delete02Icon,
  Download01Icon,
  Edit02Icon,
  FileSpreadsheetIcon,
  PlusSignIcon,
  PrinterIcon,
  QrCodeIcon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { LIST_LIMIT_ALL } from "@shared/exports";
import {
  type ClassSummary,
  type SortDirection,
  STUDENT_GENDER_LABELS,
  type StudentActiveFilter,
  type StudentListResponse,
  type StudentRecord,
  type StudentSortField,
} from "@shared/students";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createColumnHelper, tableFeatures, useTable } from "@tanstack/react-table";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyIllustration } from "@/components/ui/empty-illustration";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { apiClient, readApiErrorMessage } from "@/lib/api";
import type { MePayload } from "@/lib/auth";
import { slugifyExportPart } from "@/lib/export-download";
import {
  buildClassesPdfBlob,
  buildStudentsPdfBlob,
  loadLandscapeLogoDataUrl,
} from "@/lib/report-pdf";
import {
  downloadStudentQrPdfSheet,
  downloadStudentQrPngOrZip,
  type QrCardSchoolIdentity,
} from "@/lib/student-qr-cards";
import { completeStaffDownload } from "./reports/complete-staff-download";
import { formatGeneratedAtLabel } from "./reports/format";
import { ClassesDialog } from "./students/classes-dialog";
import { ImportXlsxDialog } from "./students/import-xlsx-dialog";
import { DeleteStudentDialog, MoveStudentsDialog, QrCardsDialog } from "./students/student-dialogs";
import { StudentFormDialog } from "./students/student-form-dialog";

const studentTableFeatures = tableFeatures({});
const columnHelper = createColumnHelper<typeof studentTableFeatures, StudentRecord>();

const SORTABLE_COLUMN_LABELS: Record<StudentSortField, string> = {
  name: "Nama siswa",
  nisn: "NISN",
  className: "Kelas",
};

const EMPTY_CLASSES: ClassSummary[] = [];
const EMPTY_STUDENTS: StudentRecord[] = [];
const EXPORT_PAGE_GUARD = 200;

async function fetchAllStudentsForExport(query: {
  q?: string;
  classId?: string;
  active: StudentActiveFilter;
  sort: StudentSortField;
  dir: SortDirection;
}): Promise<StudentListResponse> {
  const loadPage = async (cursor?: string) => {
    const response = await apiClient.api.students.$get({
      query: {
        ...(query.q ? { q: query.q } : {}),
        ...(query.classId ? { classId: query.classId } : {}),
        active: query.active,
        sort: query.sort,
        dir: query.dir,
        limit: LIST_LIMIT_ALL,
        ...(cursor ? { cursor } : {}),
      },
    });
    if (!response.ok) {
      throw new Error(
        await readApiErrorMessage(response, "Daftar siswa gagal dimuat untuk diunduh."),
      );
    }
    return (await response.json()) as StudentListResponse;
  };

  const first = await loadPage();
  if (!first.nextCursor) {
    return first;
  }

  const students = [...first.students];
  let cursor: string | null = first.nextCursor;
  for (let pageGuard = 0; pageGuard < EXPORT_PAGE_GUARD && cursor; pageGuard += 1) {
    const page = await loadPage(cursor);
    students.push(...page.students);
    cursor = page.nextCursor;
  }
  if (cursor) {
    throw new Error("Daftar siswa terlalu panjang untuk diunduh sekaligus. Persempit filter.");
  }
  return {
    ...first,
    students,
    nextCursor: null,
    filteredCount: Math.max(first.filteredCount, students.length),
  };
}

export function StudentsPage({ session }: { session: MePayload }) {
  const queryClient = useQueryClient();
  const baseId = useId();

  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [classFilter, setClassFilter] = useState<string>("all");
  const [activeFilter, setActiveFilter] = useState<StudentActiveFilter>("all");
  const [sortField, setSortField] = useState<StudentSortField>("name");
  const [sortDir, setSortDir] = useState<SortDirection>("asc");
  const [pageSize, setPageSize] = useState<"25" | "50" | "100">("25");
  const [cursorStack, setCursorStack] = useState<string[]>([]);
  const [sortAnnouncement, setSortAnnouncement] = useState("");

  const [selectedById, setSelectedById] = useState<Map<string, StudentRecord>>(() => new Map());

  const [classesDialogOpen, setClassesDialogOpen] = useState(false);
  const [studentFormOpen, setStudentFormOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<StudentRecord | null>(null);
  const [deletingStudent, setDeletingStudent] = useState<StudentRecord | null>(null);
  const [moveDialogOpen, setMoveDialogOpen] = useState(false);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [qrDialogOpen, setQrDialogOpen] = useState(false);
  const [downloadingSingleId, setDownloadingSingleId] = useState<string | null>(null);
  const [bulkQrBusy, setBulkQrBusy] = useState<"pdf" | "png" | null>(null);
  const [listExportBusy, setListExportBusy] = useState<"students" | "classes" | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = searchInput.trim();
      setDebouncedQuery((prev) => {
        if (prev !== trimmed) {
          setCursorStack([]);
        }
        return trimmed;
      });
    }, 220);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const currentCursor = cursorStack[cursorStack.length - 1];

  const classesQuery = useQuery({
    queryKey: ["classes"],
    queryFn: async () => {
      const response = await apiClient.api.classes.$get();
      if (!response.ok) {
        throw new Error(await readApiErrorMessage(response, "Gagal memuat daftar kelas."));
      }
      return response.json();
    },
  });

  const studentsQuery = useQuery({
    queryKey: [
      "students",
      {
        q: debouncedQuery,
        classId: classFilter,
        active: activeFilter,
        sort: sortField,
        dir: sortDir,
        limit: pageSize,
        cursor: currentCursor ?? null,
      },
    ],
    queryFn: async () => {
      const response = await apiClient.api.students.$get({
        query: {
          ...(debouncedQuery ? { q: debouncedQuery } : {}),
          ...(classFilter !== "all" ? { classId: classFilter } : {}),
          active: activeFilter,
          sort: sortField,
          dir: sortDir,
          limit: pageSize,
          ...(currentCursor ? { cursor: currentCursor } : {}),
        },
      });
      if (!response.ok) {
        throw new Error(await readApiErrorMessage(response, "Gagal memuat daftar siswa."));
      }
      return (await response.json()) as StudentListResponse;
    },
  });

  const classes = classesQuery.data?.classes ?? EMPTY_CLASSES;
  const academicYear =
    studentsQuery.data?.academicYear ??
    classesQuery.data?.academicYear ??
    session.school.academicYear;
  const pageStudents = studentsQuery.data?.students ?? EMPTY_STUDENTS;
  const totalCount = studentsQuery.data?.totalCount ?? 0;
  const filteredCount = studentsQuery.data?.filteredCount ?? 0;
  const nextCursor = studentsQuery.data?.nextCursor ?? null;

  // Sinkronkan data siswa terpilih apabila baris pada halaman ini mengalami pembaruan
  useEffect(() => {
    if (pageStudents.length === 0) {
      return;
    }
    setSelectedById((prev) => {
      if (prev.size === 0) {
        return prev;
      }
      let changed = false;
      const next = new Map(prev);
      for (const student of pageStudents) {
        if (next.has(student.id) && next.get(student.id) !== student) {
          next.set(student.id, student);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [pageStudents]);

  const schoolIdentity: QrCardSchoolIdentity = useMemo(
    () => ({
      schoolName: session.school.schoolName,
      academicYear,
      logoSquareKey: session.school.logoSquareKey,
    }),
    [session.school.schoolName, session.school.logoSquareKey, academicYear],
  );

  const toggleActiveMutation = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      const response = await apiClient.api.students[":id"].$patch({
        param: { id },
        json: { active },
      });
      if (!response.ok) {
        throw new Error(await readApiErrorMessage(response, "Gagal memperbarui status siswa."));
      }
      return response.json();
    },
    onSuccess: async (payload) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["students"] }),
        queryClient.invalidateQueries({ queryKey: ["classes"] }),
      ]);
      toast.success(
        payload.student.active
          ? `${payload.student.name} diaktifkan kembali.`
          : `${payload.student.name} dinonaktifkan. Riwayat kehadiran tetap tersimpan.`,
      );
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });

  const handleSingleQrDownload = useCallback(
    async (student: StudentRecord) => {
      setDownloadingSingleId(student.id);
      try {
        await downloadStudentQrPngOrZip({
          students: [student],
          school: schoolIdentity,
        });
        toast.success(`Kartu QR PNG ${student.name} berhasil diunduh.`);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Gagal mengunduh kartu QR siswa.");
      } finally {
        setDownloadingSingleId(null);
      }
    },
    [schoolIdentity],
  );

  const selectedStudents = useMemo(() => Array.from(selectedById.values()), [selectedById]);
  const selectedIds = useMemo(() => Array.from(selectedById.keys()), [selectedById]);

  const allOnPageSelected =
    pageStudents.length > 0 && pageStudents.every((student) => selectedById.has(student.id));
  const someOnPageSelected =
    !allOnPageSelected && pageStudents.some((student) => selectedById.has(student.id));

  const handleToggleAllOnPage = useCallback(
    (checked: boolean) => {
      setSelectedById((prev) => {
        const next = new Map(prev);
        if (checked) {
          for (const student of pageStudents) {
            next.set(student.id, student);
          }
        } else {
          for (const student of pageStudents) {
            next.delete(student.id);
          }
        }
        return next;
      });
    },
    [pageStudents],
  );

  const handleToggleRow = useCallback((student: StudentRecord, checked: boolean) => {
    setSelectedById((prev) => {
      const next = new Map(prev);
      if (checked) {
        next.set(student.id, student);
      } else {
        next.delete(student.id);
      }
      return next;
    });
  }, []);

  const handleSortToggle = (targetField: StudentSortField) => {
    const nextDir: SortDirection =
      sortField === targetField ? (sortDir === "asc" ? "desc" : "asc") : "asc";
    setSortField(targetField);
    setSortDir(nextDir);
    setCursorStack([]);
    setSortAnnouncement(
      `Tabel siswa diurutkan berdasarkan ${SORTABLE_COLUMN_LABELS[targetField]} (${
        nextDir === "asc" ? "menaik" : "menurun"
      }).`,
    );
  };

  const handleBulkQrDownload = async (format: "pdf" | "png") => {
    if (selectedStudents.length === 0) {
      return;
    }
    setBulkQrBusy(format);
    try {
      const label = `terpilih-${selectedStudents.length}-siswa`;
      if (format === "pdf") {
        const res = await downloadStudentQrPdfSheet({
          students: selectedStudents,
          school: schoolIdentity,
          documentLabel: label,
        });
        toast.success(
          `Lembar cetak PDF berhasil diunduh (${res.count} kartu, ${res.pageCount} halaman A4).`,
        );
      } else {
        const res = await downloadStudentQrPngOrZip({
          students: selectedStudents,
          school: schoolIdentity,
          archiveLabel: label,
        });
        toast.success(
          res.format === "png"
            ? "Kartu QR PNG berhasil diunduh."
            : `Bundel ZIP berisi ${res.count} kartu QR PNG berhasil diunduh.`,
        );
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal membuat kartu QR siswa.");
    } finally {
      setBulkQrBusy(null);
    }
  };

  const handleDownloadStudentsPdf = async () => {
    setListExportBusy("students");
    try {
      const [list, logoDataUrl] = await Promise.all([
        fetchAllStudentsForExport({
          ...(debouncedQuery ? { q: debouncedQuery } : {}),
          ...(classFilter !== "all" ? { classId: classFilter } : {}),
          active: activeFilter,
          sort: sortField,
          dir: sortDir,
        }),
        loadLandscapeLogoDataUrl(session.school.logoLandscapeKey),
      ]);
      const classLabel =
        classFilter === "all"
          ? "Semua kelas"
          : `Kelas ${classes.find((item) => item.id === classFilter)?.name ?? classFilter}`;
      const activeLabel =
        activeFilter === "active"
          ? "Aktif"
          : activeFilter === "inactive"
            ? "Nonaktif"
            : "Semua status";
      const filterParts = [classLabel, activeLabel];
      if (debouncedQuery) {
        filterParts.push(`Pencarian ${debouncedQuery}`);
      }
      const blob = await buildStudentsPdfBlob({
        schoolName: session.school.schoolName,
        academicYear: list.academicYear,
        generatedAtLabel: formatGeneratedAtLabel(session.school.timezone),
        logoDataUrl,
        scopeLabel: filterParts.join(" · "),
        rows: list.students,
      });
      const classSlug =
        classFilter === "all"
          ? "semua-kelas"
          : slugifyExportPart(classes.find((item) => item.id === classFilter)?.name ?? classFilter);
      const filename = `daftar-siswa-${classSlug || "kelas"}.pdf`;
      await completeStaffDownload({
        blob,
        filename,
        archive: {
          kind: "students_pdf",
          filename,
          ...(classFilter !== "all" ? { classId: classFilter } : {}),
        },
        successMessage: "PDF daftar siswa sudah diunduh.",
      });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "PDF daftar siswa gagal disusun. Coba lagi.",
      );
    } finally {
      setListExportBusy(null);
    }
  };

  const handleDownloadClassesPdf = async () => {
    setListExportBusy("classes");
    try {
      const logoDataUrl = await loadLandscapeLogoDataUrl(session.school.logoLandscapeKey);
      const blob = await buildClassesPdfBlob({
        schoolName: session.school.schoolName,
        academicYear,
        generatedAtLabel: formatGeneratedAtLabel(session.school.timezone),
        logoDataUrl,
        rows: classes,
      });
      const filename = "daftar-kelas.pdf";
      await completeStaffDownload({
        blob,
        filename,
        archive: {
          kind: "classes_pdf",
          filename,
        },
        successMessage: "PDF daftar kelas sudah diunduh.",
      });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "PDF daftar kelas gagal disusun. Coba lagi.",
      );
    } finally {
      setListExportBusy(null);
    }
  };

  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.display({
          id: "select",
          header: () => (
            <div className="flex items-center justify-center">
              <Checkbox
                aria-label="Pilih semua siswa pada halaman ini"
                checked={someOnPageSelected ? "indeterminate" : allOnPageSelected}
                disabled={pageStudents.length === 0}
                onCheckedChange={(value) => handleToggleAllOnPage(value === true)}
              />
            </div>
          ),
          cell: ({ row }) => {
            const student = row.original;
            const checked = selectedById.has(student.id);
            return (
              <div className="flex items-center justify-center">
                <Checkbox
                  aria-label={`Pilih ${student.name}`}
                  checked={checked}
                  onCheckedChange={(value) => handleToggleRow(student, value === true)}
                />
              </div>
            );
          },
        }),
        columnHelper.accessor("name", {
          id: "name",
          header: "Nama siswa",
          cell: ({ row }) => {
            const student = row.original;
            return (
              <div className="min-w-[11rem] space-y-0.5">
                <p className="font-medium text-foreground">{student.name}</p>
                <p className="text-xs text-muted-foreground">
                  {STUDENT_GENDER_LABELS[student.gender]}
                  {student.birthDate ? (
                    <>
                      {" "}
                      · Lahir <span className="tabular-nums">{student.birthDate}</span>
                    </>
                  ) : null}
                </p>
              </div>
            );
          },
        }),
        columnHelper.accessor("nisn", {
          id: "nisn",
          header: "NISN dan NIS",
          cell: ({ row }) => {
            const student = row.original;
            return (
              <div className="space-y-0.5">
                <p className="font-mono text-sm font-medium tabular-nums text-foreground">
                  {student.nisn}
                </p>
                <p className="text-xs tabular-nums text-muted-foreground">
                  {student.nis ? `NIS ${student.nis}` : "NIS lokal belum diisi"}
                </p>
              </div>
            );
          },
        }),
        columnHelper.accessor("className", {
          id: "className",
          header: "Kelas",
          cell: ({ row }) => (
            <Badge variant="default" className="font-semibold">
              Kelas {row.original.className}
            </Badge>
          ),
        }),
        columnHelper.display({
          id: "status",
          header: "Status dan riwayat",
          cell: ({ row }) => {
            const student = row.original;
            return (
              <div className="space-y-1">
                <Badge variant={student.active ? "success" : "danger"}>
                  {student.active ? "Aktif" : "Nonaktif"}
                </Badge>
                <p className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                  {student.lastAttendanceDate
                    ? `Hadir terakhir ${student.lastAttendanceDate}`
                    : "Belum pernah tercatat"}
                </p>
              </div>
            );
          },
        }),
        columnHelper.display({
          id: "actions",
          header: "Tindakan",
          cell: ({ row }) => {
            const student = row.original;
            const canDeletePermanently = student.lastAttendanceDate === null;
            const isQrLoading = downloadingSingleId === student.id;

            return (
              <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setEditingStudent(student);
                    setStudentFormOpen(true);
                  }}
                >
                  <HugeiconsIcon icon={Edit02Icon} size={14} strokeWidth={2} aria-hidden="true" />
                  Ubah
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isQrLoading}
                  aria-label={`Unduh kartu QR PNG ${student.name}`}
                  onClick={() => void handleSingleQrDownload(student)}
                >
                  <HugeiconsIcon icon={QrCodeIcon} size={14} strokeWidth={2} aria-hidden="true" />
                  {isQrLoading ? "QR…" : "QR"}
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={toggleActiveMutation.isPending}
                  onClick={() =>
                    toggleActiveMutation.mutate({
                      id: student.id,
                      active: !student.active,
                    })
                  }
                >
                  {student.active ? "Nonaktifkan" : "Aktifkan"}
                </Button>

                {canDeletePermanently && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Hapus permanen ${student.name}`}
                    className="text-rose-800 hover:bg-rose-50 hover:text-rose-900"
                    onClick={() => setDeletingStudent(student)}
                  >
                    <HugeiconsIcon
                      icon={Delete02Icon}
                      size={14}
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                    Hapus
                  </Button>
                )}
              </div>
            );
          },
        }),
      ]),
    [
      allOnPageSelected,
      someOnPageSelected,
      pageStudents.length,
      selectedById,
      downloadingSingleId,
      toggleActiveMutation,
      handleToggleAllOnPage,
      handleToggleRow,
      handleSingleQrDownload,
    ],
  );

  const table = useTable({
    features: studentTableFeatures,
    columns,
    data: pageStudents,
  });

  const hasActiveFilters =
    searchInput.trim().length > 0 || classFilter !== "all" || activeFilter !== "all";

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 border-b border-border pb-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Data siswa
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Tahun ajaran aktif{" "}
            <strong className="font-semibold tabular-nums text-foreground">{academicYear}</strong> ·{" "}
            <span className="tabular-nums text-foreground">{totalCount}</span> siswa terdaftar di{" "}
            <span className="tabular-nums text-foreground">{classes.length}</span> kelas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={listExportBusy !== null}
            onClick={() => void handleDownloadStudentsPdf()}
          >
            <HugeiconsIcon icon={PrinterIcon} size={16} strokeWidth={2} aria-hidden="true" />
            {listExportBusy === "students" ? "Menyusun PDF…" : "Unduh PDF daftar siswa"}
          </Button>

          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={listExportBusy !== null || classesQuery.isPending}
            onClick={() => void handleDownloadClassesPdf()}
          >
            <HugeiconsIcon icon={Download01Icon} size={16} strokeWidth={2} aria-hidden="true" />
            {listExportBusy === "classes" ? "Menyusun PDF…" : "Unduh PDF daftar kelas"}
          </Button>

          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => setClassesDialogOpen(true)}
          >
            Kelola kelas
          </Button>

          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={classes.length === 0 && selectedStudents.length === 0}
            onClick={() => setQrDialogOpen(true)}
          >
            <HugeiconsIcon icon={QrCodeIcon} size={16} strokeWidth={2} aria-hidden="true" />
            Kartu QR
          </Button>

          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => setImportDialogOpen(true)}
          >
            <HugeiconsIcon
              icon={FileSpreadsheetIcon}
              size={16}
              strokeWidth={2}
              aria-hidden="true"
            />
            Impor Excel
          </Button>

          <Button
            type="button"
            className="min-h-11"
            onClick={() => {
              setEditingStudent(null);
              setStudentFormOpen(true);
            }}
          >
            <HugeiconsIcon icon={PlusSignIcon} size={16} strokeWidth={2} aria-hidden="true" />
            Tambah siswa
          </Button>
        </div>
      </header>

      {classesQuery.isPending ? (
        <Skeleton className="h-12 w-full rounded-xl" />
      ) : classes.length === 0 ? (
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <EmptyIllustration
              src="/illustrations/empty-classes.png"
              alt="Papan nama kelas yang masih kosong."
              className="max-w-[10rem] sm:max-w-[12rem]"
            />
            <div className="space-y-0.5">
              <h2 className="text-base font-semibold text-foreground">
                Belum ada kelas pada tahun ajaran {academicYear}
              </h2>
              <p className="text-sm text-muted-foreground">
                Tambah kelas secara manual, atau unggah templat Excel siswa untuk membuat kelas dan
                siswa sekaligus.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => setClassesDialogOpen(true)}
            >
              Tambah kelas
            </Button>
            <Button type="button" className="min-h-11" onClick={() => setImportDialogOpen(true)}>
              <HugeiconsIcon
                icon={FileSpreadsheetIcon}
                size={16}
                strokeWidth={2}
                aria-hidden="true"
              />
              Impor dari Excel
            </Button>
          </div>
        </div>
      ) : (
        <fieldset className="m-0 flex flex-wrap items-center gap-2 border-0 p-0">
          <legend className="sr-only">Filter cepat per kelas</legend>
          <button
            type="button"
            aria-pressed={classFilter === "all"}
            onClick={() => {
              setClassFilter("all");
              setCursorStack([]);
            }}
            className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              classFilter === "all"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-surface text-foreground hover:bg-muted/70"
            }`}
          >
            Semua kelas
            <span
              className={`rounded-full px-1.5 py-0.5 tabular-nums ${
                classFilter === "all"
                  ? "bg-primary-foreground/20 text-primary-foreground"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              {totalCount}
            </span>
          </button>

          {classes.map((cls) => {
            const active = classFilter === cls.id;
            return (
              <button
                key={cls.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setClassFilter(active ? "all" : cls.id);
                  setCursorStack([]);
                }}
                className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-surface text-foreground hover:bg-muted/70"
                }`}
              >
                Kelas {cls.name}
                <span
                  className={`rounded-full px-1.5 py-0.5 tabular-nums ${
                    active
                      ? "bg-primary-foreground/20 text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {cls.studentCount}
                </span>
              </button>
            );
          })}
        </fieldset>
      )}

      <div className="space-y-4">
        <search
          aria-label="Filter dan pencarian data siswa"
          className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:flex lg:flex-wrap"
        >
          <div className="space-y-1 sm:col-span-2 lg:min-w-[16rem] lg:flex-1">
            <Label htmlFor={`${baseId}-search`}>Cari siswa</Label>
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
                name="q"
                type="search"
                value={searchInput}
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Nama siswa, NISN, atau NIS…"
                className="pl-9"
              />
            </div>
          </div>

          <div className="space-y-1 lg:w-44">
            <Label htmlFor={`${baseId}-class`}>Kelas</Label>
            <select
              id={`${baseId}-class`}
              name="classId"
              value={classFilter}
              onChange={(event) => {
                setClassFilter(event.target.value);
                setCursorStack([]);
              }}
              className="flex min-h-11 w-full rounded-lg border border-border-strong bg-surface px-3 pr-7 text-base text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30 sm:text-sm"
            >
              <option value="all">Semua kelas</option>
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  Kelas {cls.name} ({cls.studentCount})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1 lg:w-40">
            <Label htmlFor={`${baseId}-active`}>Status</Label>
            <select
              id={`${baseId}-active`}
              name="active"
              value={activeFilter}
              onChange={(event) => {
                setActiveFilter(event.target.value as StudentActiveFilter);
                setCursorStack([]);
              }}
              className="flex min-h-11 w-full rounded-lg border border-border-strong bg-surface px-3 pr-7 text-base text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30 sm:text-sm"
            >
              <option value="all">Semua status</option>
              <option value="active">Aktif</option>
              <option value="inactive">Nonaktif</option>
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
              }}
              className="flex min-h-11 w-full rounded-lg border border-border-strong bg-surface px-3 pr-7 text-base tabular-nums text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30 sm:text-sm"
            >
              <option value="25">25 baris</option>
              <option value="50">50 baris</option>
              <option value="100">100 baris</option>
            </select>
          </div>

          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-11 justify-self-start"
              onClick={() => {
                setSearchInput("");
                setDebouncedQuery("");
                setClassFilter("all");
                setActiveFilter("all");
                setCursorStack([]);
              }}
            >
              Hapus filter
            </Button>
          )}
        </search>

        {selectedStudents.length > 0 && (
          <section
            aria-label="Tindakan massal siswa terpilih"
            className="flex flex-col gap-3 rounded-xl border border-primary/35 bg-surface-subtle px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <p className="text-sm font-medium text-foreground">
              <strong className="font-semibold tabular-nums">{selectedStudents.length}</strong>{" "}
              siswa dipilih untuk tindakan massal
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-10 bg-surface"
                disabled={classes.length === 0}
                onClick={() => setMoveDialogOpen(true)}
              >
                <HugeiconsIcon
                  icon={ArrowLeftRightIcon}
                  size={14}
                  strokeWidth={2}
                  aria-hidden="true"
                />
                Pindah kelas
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-10 bg-surface"
                disabled={bulkQrBusy !== null}
                onClick={() => void handleBulkQrDownload("pdf")}
              >
                <HugeiconsIcon icon={PrinterIcon} size={14} strokeWidth={2} aria-hidden="true" />
                {bulkQrBusy === "pdf" ? "Menyusun PDF…" : "Unduh PDF kartu QR"}
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-10 bg-surface"
                disabled={bulkQrBusy !== null}
                onClick={() => void handleBulkQrDownload("png")}
              >
                <HugeiconsIcon icon={Download01Icon} size={14} strokeWidth={2} aria-hidden="true" />
                {bulkQrBusy === "png"
                  ? "Merender PNG…"
                  : selectedStudents.length === 1
                    ? "Unduh PNG QR"
                    : "Unduh ZIP PNG QR"}
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="min-h-10"
                onClick={() => setSelectedById(new Map())}
              >
                Bersihkan pilihan
              </Button>
            </div>
          </section>
        )}

        <p role="status" className="sr-only">
          {sortAnnouncement}
        </p>

        {studentsQuery.isPending && <Skeleton className="h-72 w-full rounded-xl" />}

        {studentsQuery.isError && (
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
            <span>{studentsQuery.error.message}</span>
          </div>
        )}

        {studentsQuery.isSuccess && (
          <section
            // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users need focusable scroll container for wide data tables
            tabIndex={0}
            aria-labelledby={`${baseId}-table-caption`}
            className="overflow-x-auto rounded-xl border border-border bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <table className="w-full min-w-[48rem] border-collapse text-left text-sm">
              <caption
                id={`${baseId}-table-caption`}
                className="border-b border-border px-3.5 py-3 text-left text-xs font-medium text-muted-foreground"
              >
                Menampilkan{" "}
                <span className="tabular-nums text-foreground">{pageStudents.length}</span> dari{" "}
                <span className="tabular-nums text-foreground">{filteredCount}</span> siswa (total{" "}
                <span className="tabular-nums text-foreground">{totalCount}</span> terdaftar ·
                Halaman{" "}
                <span className="tabular-nums text-foreground">{cursorStack.length + 1}</span>)
              </caption>

              <thead className="bg-surface-subtle">
                {table.getHeaderGroups().map((group) => (
                  <tr key={group.id} className="border-b border-border">
                    {group.headers.map((header) => {
                      const colId = header.column.id;
                      const isSortable =
                        colId === "name" || colId === "nisn" || colId === "className";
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
                            colId === "select"
                              ? "w-10 px-2.5 py-3 text-center"
                              : colId === "actions"
                                ? "px-3.5 py-3 text-right text-xs font-semibold text-muted-foreground"
                                : isSortable
                                  ? "p-0 text-xs font-semibold text-muted-foreground"
                                  : "px-3 py-3 text-xs font-semibold text-muted-foreground"
                          }
                        >
                          {header.isPlaceholder ? null : isSortable ? (
                            <button
                              type="button"
                              aria-description="Dapat diurutkan"
                              onClick={() => handleSortToggle(colId as StudentSortField)}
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
                      className="px-4 py-12 text-center text-sm text-muted-foreground"
                    >
                      {hasActiveFilters ? (
                        "Tidak ada siswa yang cocok dengan pencarian atau filter ini. Ubah kata kunci, atau kosongkan filter."
                      ) : (
                        <div className="mx-auto flex max-w-md flex-col items-center gap-4">
                          <EmptyIllustration
                            src="/illustrations/empty-students.png"
                            alt="Map kelas dan lembar kertas kosong di meja TU."
                          />
                          <p>
                            Belum ada siswa pada tahun ajaran ini. Tambah siswa atau impor dari
                            Excel untuk mulai.
                          </p>
                        </div>
                      )}
                    </td>
                  </tr>
                ) : (
                  table.getRowModel().rows.map((row) => {
                    const isSelected = selectedById.has(row.original.id);
                    return (
                      <tr
                        key={row.id}
                        className={
                          isSelected
                            ? "bg-surface-subtle/75 transition-colors"
                            : "transition-colors hover:bg-surface-subtle/40"
                        }
                      >
                        {row.getAllCells().map((cell) => (
                          <td
                            key={cell.id}
                            className={
                              cell.column.id === "select"
                                ? "w-10 px-2.5 py-3 text-center align-middle"
                                : cell.column.id === "actions"
                                  ? "px-3.5 py-3 text-right align-middle"
                                  : "px-3 py-3 align-middle"
                            }
                          >
                            <table.FlexRender cell={cell} />
                          </td>
                        ))}
                      </tr>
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
                    {SORTABLE_COLUMN_LABELS[sortField]} ({sortDir === "asc" ? "A–Z" : "Z–A"})
                  </span>
                </p>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-10"
                    disabled={cursorStack.length === 0 || studentsQuery.isFetching}
                    onClick={() => setCursorStack((prev) => prev.slice(0, -1))}
                  >
                    Sebelumnya
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-10"
                    disabled={!nextCursor || studentsQuery.isFetching}
                    onClick={() => {
                      if (nextCursor) {
                        setCursorStack((prev) => [...prev, nextCursor]);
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
        )}
      </div>

      <ClassesDialog
        open={classesDialogOpen}
        onOpenChange={setClassesDialogOpen}
        classes={classes}
        academicYear={academicYear}
        onClassMutated={({ previousId, nextId }) => {
          if (classFilter === previousId) {
            setClassFilter(nextId ?? "all");
            setCursorStack([]);
          }
        }}
      />

      <StudentFormDialog
        open={studentFormOpen}
        onOpenChange={(next) => {
          setStudentFormOpen(next);
          if (!next) {
            setEditingStudent(null);
          }
        }}
        editingStudent={editingStudent}
        classes={classes}
        defaultClassId={classFilter !== "all" ? classFilter : undefined}
        onOpenManageClasses={() => setClassesDialogOpen(true)}
      />

      <DeleteStudentDialog
        student={deletingStudent}
        onOpenChange={(open) => {
          if (!open) {
            setDeletingStudent(null);
          }
        }}
        onDeleted={(deletedId) => {
          setSelectedById((prev) => {
            if (!prev.has(deletedId)) {
              return prev;
            }
            const next = new Map(prev);
            next.delete(deletedId);
            return next;
          });
        }}
      />

      <MoveStudentsDialog
        open={moveDialogOpen}
        onOpenChange={setMoveDialogOpen}
        selectedIds={selectedIds}
        classes={classes}
        onMoved={() => setSelectedById(new Map())}
      />

      <ImportXlsxDialog
        open={importDialogOpen}
        onOpenChange={setImportDialogOpen}
        academicYear={academicYear}
      />

      <QrCardsDialog
        open={qrDialogOpen}
        onOpenChange={setQrDialogOpen}
        classes={classes}
        selectedStudents={selectedStudents}
        defaultClassId={classFilter !== "all" ? classFilter : undefined}
        school={schoolIdentity}
      />
    </div>
  );
}
