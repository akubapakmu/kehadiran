import { cn } from "@/lib/utils";

interface EmptyIllustrationProps {
  src: string;
  alt: string;
  className?: string;
}

export function EmptyIllustration({ src, alt, className }: EmptyIllustrationProps) {
  return (
    <img
      src={src}
      alt={alt}
      className={cn("mx-auto h-auto w-full max-w-sm object-contain", className)}
    />
  );
}
