import { InformationCircleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

interface PlaceholderPageProps {
  title: string;
  summary: string;
  nextStep: string;
}

export function PlaceholderPage({ title, summary, nextStep }: PlaceholderPageProps) {
  return (
    <section className="max-w-2xl space-y-5">
      <div className="space-y-1.5">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">{title}</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">{summary}</p>
      </div>

      <div className="rounded-xl border border-border bg-surface p-5">
        <div className="flex items-start gap-3">
          <HugeiconsIcon
            icon={InformationCircleIcon}
            size={20}
            strokeWidth={1.9}
            aria-hidden="true"
            className="mt-0.5 shrink-0 text-primary"
          />
          <div className="space-y-2 text-sm">
            <p className="font-medium text-foreground">Fitur ini belum tersedia</p>
            <p className="leading-relaxed text-muted-foreground">{nextStep}</p>
            <div className="pt-1">
              <Button variant="outline" size="sm" asChild>
                <Link to="/">Kembali ke beranda</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
