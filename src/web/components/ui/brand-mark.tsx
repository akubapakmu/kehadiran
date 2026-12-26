import { useState } from "react";
import { DEFAULT_LANDSCAPE_LOGO_SRC, DEFAULT_SQUARE_LOGO_SRC } from "@/lib/brand-assets";
import { cn } from "@/lib/utils";

interface BrandMarkProps {
  schoolName?: string;
  logoSquareKey?: string | null;
  logoLandscapeKey?: string | null;
  variant?: "compact" | "landscape";
  tone?: "default" | "on-primary";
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
 * Menampilkan logo R2 bila Admin sudah mengunggahnya.
 * Jika belum, memakai berkas resmi di repo: landscape PRIMA atau lambang persegi.
 */
export function BrandMark({
  schoolName = "SMP Negeri 1 Dawe Kudus",
  logoSquareKey,
  logoLandscapeKey,
  variant = "compact",
  tone = "default",
  className,
}: BrandMarkProps) {
  const [imageError, setImageError] = useState(false);

  if (variant === "landscape") {
    const uploadedUrl = getAssetUrl(logoLandscapeKey);
    const logoSrc = !imageError && uploadedUrl ? uploadedUrl : DEFAULT_LANDSCAPE_LOGO_SRC;
    return (
      <img
        src={logoSrc}
        alt={`PRIMA ${schoolName}`}
        className={cn("h-auto w-full max-w-[18rem] object-contain sm:max-w-[20rem]", className)}
        onError={() => {
          if (logoSrc !== DEFAULT_LANDSCAPE_LOGO_SRC) {
            setImageError(true);
          }
        }}
      />
    );
  }

  const uploadedUrl = getAssetUrl(logoSquareKey);
  const logoSrc = !imageError && uploadedUrl ? uploadedUrl : DEFAULT_SQUARE_LOGO_SRC;

  return (
    <div className={cn("flex items-center gap-3", className)}>
      <img
        src={logoSrc}
        alt=""
        width={48}
        height={48}
        className="size-12 shrink-0 rounded-lg border border-border bg-surface object-contain"
        onError={() => {
          if (logoSrc !== DEFAULT_SQUARE_LOGO_SRC) {
            setImageError(true);
          }
        }}
      />
      <div className="min-w-0">
        <p
          className={cn(
            "truncate text-sm font-semibold tracking-tight",
            tone === "on-primary" ? "text-white" : "text-foreground",
          )}
        >
          PRIMA Absensi
        </p>
        <p
          className={cn(
            "truncate text-xs",
            tone === "on-primary" ? "text-white/80" : "text-muted-foreground",
          )}
        >
          {schoolName}
        </p>
      </div>
    </div>
  );
}
