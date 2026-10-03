import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { api, errorMessage } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
} from "@/components/states";
import { useSettings } from "@/hooks/useSettings";
import { ROLE_LABELS } from "@/lib/roles";

const PAGE_SIZE = 15;

function formatTimestamp(iso, timezone) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: timezone || "UTC",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function formatValue(value) {
  if (value === null || value === undefined) return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function describeMetadata(metadata) {
  const entries = Object.entries(metadata ?? {});
  if (entries.length === 0) return null;
  return entries.map(([key, value]) => `${key}: ${formatValue(value)}`).join(" · ");
}

export function AdminAuditPage() {
  const settingsQuery = useSettings();
  const [page, setPage] = useState(1);

  const query = useQuery({
    queryKey: ["audit", page],
    queryFn: async () => {
      const res = await api.get("/audit", {
        params: { page, limit: PAGE_SIZE },
      });
      return res.data.data;
    },
    placeholderData: (previous) => previous,
  });

  const entries = query.data?.entries ?? [];
  const total = query.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const timezone = settingsQuery.data?.timezone;

  return (
    <div>
      <PageHeader
        title="Audit log"
        description="Recent admin and scheduling actions with actor, action, entity, and time in the business timezone."
      />

      {query.isLoading || settingsQuery.isLoading ? (
        <div className="space-y-2 rounded-xl border bg-card p-4">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState
          message={errorMessage(query.error)}
          onRetry={() => query.refetch()}
        />
      ) : entries.length === 0 ? (
        <EmptyState
          title="No audit entries"
          description="Actions like logging in, editing KPasses, booking schedules, and updating settings will appear here."
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border bg-card">
            <table className="w-full min-w-[46rem] text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  <th className="px-4 py-2">Time</th>
                  <th className="px-4 py-2">Actor</th>
                  <th className="px-4 py-2">Action</th>
                  <th className="px-4 py-2">Entity</th>
                  <th className="px-4 py-2">Details</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => {
                  const metadata = describeMetadata(entry.metadata);
                  return (
                    <tr key={entry.id} className="border-b last:border-b-0">
                      <td className="whitespace-nowrap px-4 py-2 text-xs">
                        {formatTimestamp(entry.createdAt, timezone)}
                      </td>
                      <td className="px-4 py-2">
                        {entry.actor ? (
                          <span>
                            <span className="font-medium">
                              {entry.actor.name}
                            </span>{" "}
                            <span className="text-xs text-muted-foreground">
                              · {ROLE_LABELS[entry.actor.role] ?? entry.actor.role}
                            </span>
                          </span>
                        ) : (
                          <span className="text-muted-foreground">System</span>
                        )}
                      </td>
                      <td className="px-4 py-2">
                        <Badge variant="secondary" className="font-mono">
                          {entry.action}
                        </Badge>
                      </td>
                      <td className="px-4 py-2 font-mono text-xs text-muted-foreground">
                        {entry.entityType ?? "—"}
                        {entry.entityId ? ` · ${entry.entityId}` : ""}
                      </td>
                      <td className="px-4 py-2 text-xs text-muted-foreground">
                        {metadata ?? "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              Page {page} of {totalPages} · {total} total entr
              {total === 1 ? "y" : "ies"}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1 || query.isFetching}
                onClick={() => setPage((current) => current - 1)}
              >
                <ChevronLeft /> Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages || query.isFetching}
                onClick={() => setPage((current) => current + 1)}
              >
                Next <ChevronRight />
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
