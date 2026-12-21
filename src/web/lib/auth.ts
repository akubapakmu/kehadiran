import type { StaffRole } from "@shared/domain";
import type { HomeroomAssignment, SchoolSettings, StaffProfile } from "@shared/schemas";
import { queryOptions } from "@tanstack/react-query";
import { apiClient, readApiErrorMessage, setCsrfToken } from "./api";

export interface MePayload {
  user: StaffProfile;
  homeroomAssignments: HomeroomAssignment[];
  school: SchoolSettings;
  csrfToken: string;
}

export interface SetupStatusPayload {
  configured: boolean;
  needsBootstrap: boolean;
  passwordAuthReady: boolean;
  backendError?: {
    code: string;
    status: number;
    message: string;
  } | null;
}

export class UnauthorizedError extends Error {
  constructor(message = "Sesi masuk tidak ditemukan.") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export async function fetchMe(): Promise<MePayload | null> {
  const response = await apiClient.api.me.$get();
  if (response.status === 401 || response.status === 403) {
    setCsrfToken(null);
    return null;
  }
  if (!response.ok) {
    throw new Error(await readApiErrorMessage(response, "Gagal memuat profil sesi."));
  }
  const data = (await response.json()) as MePayload;
  setCsrfToken(data.csrfToken);
  return data;
}

export const meQueryOptions = queryOptions({
  queryKey: ["me"],
  queryFn: fetchMe,
  staleTime: 60_000,
  retry: false,
});

export async function fetchSetupStatus(): Promise<SetupStatusPayload> {
  const response = await apiClient.api.auth["setup-status"].$get();
  if (!response.ok) {
    throw new Error(await readApiErrorMessage(response, "Gagal memeriksa status setup aplikasi."));
  }
  return (await response.json()) as SetupStatusPayload;
}

export const setupStatusQueryOptions = queryOptions({
  queryKey: ["setup-status"],
  queryFn: fetchSetupStatus,
  staleTime: 30_000,
  retry: 1,
});

export async function logoutStaff(): Promise<void> {
  const response = await apiClient.api.auth.logout.$post();
  setCsrfToken(null);
  if (!response.ok && response.status !== 401) {
    throw new Error(await readApiErrorMessage(response, "Gagal keluar dari sesi."));
  }
}

export function hasAnyRole(
  userRoles: readonly StaffRole[],
  allowed: readonly StaffRole[],
): boolean {
  return userRoles.some((role) => allowed.includes(role));
}

export function getDefaultRouteForRoles(roles: readonly StaffRole[]): string {
  if (roles.includes("admin")) {
    return "/";
  }
  if (roles.includes("duty_teacher")) {
    return "/scan";
  }
  if (roles.includes("homeroom_teacher")) {
    return "/attendance";
  }
  if (roles.includes("tu")) {
    return "/students";
  }
  if (roles.includes("headmaster")) {
    return "/reports";
  }
  return "/";
}
