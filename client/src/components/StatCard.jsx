import { Skeleton } from "@/components/states";
import { cn } from "cn";

export function StatCard({ label, value, hint, tone = "default", loading = false }) {
  if (loading) {
    return (
      <div className="rounded-xl border bg-card p-4">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="mt-3 h-7 w-16" />
        <Skeleton className="mt-2 h-3 w-32" />
      </div>
    );
  }

  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </p>
      <p
        className={cn(
          "mt-2 font-heading text-2xl font-semibold tracking-tight",
          tone === "danger" && Number(value) > 0
            ? "text-destructive"
            : "text-foreground"
        )}
      >
        {value}
      </p>
      {hint ? (
        <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}
