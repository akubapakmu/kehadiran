import { useState } from "react";
import { cn } from "@/lib/utils";

interface BrandMarkProps {
  schoolName?: string;
  logoSquareKey?: string | null;
  logoLandscapeKey?: string | null;
  variant?: "compact" | "landscape";
  className?: string;
}

function getAssetUrl(key: string | null | undefined): string | null {
  if (!key) {
    return null;
  }
  const filename = key.startsWith("school-assets/") ? key.slice("school-assets/".length) : key;
  return `/api/assets/school/${encodeURIComponent(filename)}`;
}

/**
 * Menampilkan logo asli sekolah dari R2 bila sudah diunggah Admin,
 * dengan fallback mark geometris PRIMA SMP 1 Dawe Kudus.
 */
export function BrandMark({
  schoolName = "SMP Negeri 1 Dawe Kudus",
  logoSquareKey,
  logoLandscapeKey,
  variant = "compact",
  className,
}: BrandMarkProps) {
  const [imageError, setImageError] = useState(false);
  const candidateUrl =
    variant === "landscape"
      ? getAssetUrl(logoLandscapeKey) || getAssetUrl(logoSquareKey)
      : getAssetUrl(logoSquareKey);

  if (variant === "landscape" && candidateUrl && !imageError && logoLandscapeKey) {
    return (
      <img
        src={candidateUrl}
        alt={`PRIMA ${schoolName}`}
        className={cn("h-12 w-auto max-w-[16rem] object-contain", className)}
        onError={() => setImageError(true)}
      />
    );
  }

  return (
    <div className={cn("flex items-center gap-3", className)}>
      {candidateUrl && !imageError ? (
        <img
          src={candidateUrl}
          alt=""
          className="size-10 shrink-0 rounded-lg border border-border bg-surface object-contain p-1"
          onError={() => setImageError(true)}
        />
      ) : (
        <svg
          width="40"
          height="40"
          viewBox="0 0 40 40"
          fill="none"
          aria-hidden="true"
          className="size-10 shrink-0"
        >
          <rect width="40" height="40" rx="10" fill="#14496b" />
          <path
            d="M11 12.5H21.25C25.2541 12.5 28.5 15.1863 28.5 18.5C28.5 21.8137 25.2541 24.5 21.25 24.5H15.5V29.5H11V12.5Z"
            fill="#ffffff"
          />
          <rect x="15.5" y="16.2" width="5.4" height="4.6" rx="2.2" fill="#14496b" />
          <circle cx="26.5" cy="27.2" r="2.7" fill="#7dd3fc" />
        </svg>
      )}
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold tracking-tight text-foreground">
          PRIMA Absensi
        </p>
        <p className="truncate text-xs text-muted-foreground">{schoolName}</p>
      </div>
    </div>
  );
}
