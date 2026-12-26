import {
  AlertCircleIcon,
  CancelCircleIcon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  InformationCircleIcon,
  Note01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { ATTENDANCE_STATUS_LABELS, type AttendanceListRow } from "@shared/attendance";
import type { AttendanceStatus } from "@shared/domain";
import { Badge } from "@/components/ui/badge";

export function attendanceStatusLabel(row: AttendanceListRow): string {
  if (row.kind === "unrecorded" || row.status === null) {
    return "Belum ada catatan";
  }
  return ATTENDANCE_STATUS_LABELS[row.status];
}

function statusVariant(
  status: AttendanceStatus | null,
): "success" | "warning" | "danger" | "default" {
  switch (status) {
    case "present":
      return "success";
    case "late":
      return "warning";
    case "absent":
      return "danger";
    default:
      return "default";
  }
}

function StatusIcon({ status }: { status: AttendanceStatus | null }) {
  const icon =
    status === "present"
      ? CheckmarkCircle02Icon
      : status === "late"
        ? Clock01Icon
        : status === "excused"
          ? Note01Icon
          : status === "sick"
            ? AlertCircleIcon
            : status === "absent"
              ? CancelCircleIcon
              : InformationCircleIcon;

  return <HugeiconsIcon icon={icon} size={13} strokeWidth={2} aria-hidden="true" />;
}

export function AttendanceStatusBadge({ row }: { row: AttendanceListRow }) {
  const status = row.kind === "recorded" ? row.status : null;
  return (
    <Badge variant={statusVariant(status)}>
      <StatusIcon status={status} />
      {attendanceStatusLabel(row)}
    </Badge>
  );
}
