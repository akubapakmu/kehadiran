import { InformationCircleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

interface PlaceholderPageProps {
  title: string;
  taskId: string;
  summary: string;
  nextCriteria: string;
}

export function PlaceholderPage({ title, taskId, summary, nextCriteria }: PlaceholderPageProps) {
  return (
    <section className="max-w-2xl space-y-5">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {title}
        </h1>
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
            <p className="font-medium text-foreground">Menunggu tahap implementasi {taskId}</p>
            <p className="leading-relaxed text-muted-foreground">{nextCriteria}</p>
            <div className="pt-1">
              <Button variant="outline" size="sm" asChild>
                <Link to="/">Kembali ke Beranda</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
