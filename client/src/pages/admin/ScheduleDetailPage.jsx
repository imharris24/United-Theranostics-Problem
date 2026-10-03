import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Clock, UserRound } from "lucide-react";
import { api, errorMessage } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader, ErrorState, Skeleton } from "@/components/states";
import { ScheduleStatusBadge } from "@/components/ScheduleStatusBadge";
import { useAdminUsers } from "@/hooks/useAdminUsers";
import { formatDateLabel } from "@/lib/dates";
import { formatMinutes } from "@/lib/kpass";
import { toMinutes } from "@/lib/time";

const RESOURCE_LABELS = {
  DOCTOR: "Doctor",
  NMT: "NMT",
  SCAN: "Scan",
  PATIENT: "Patient",
};

function stepDuration(step) {
  if (!step.startTime || !step.endTime) return null;
  return toMinutes(step.endTime) - toMinutes(step.startTime);
}

export function ScheduleDetailPage() {
  const { id } = useParams();

  const scheduleQuery = useQuery({
    queryKey: ["schedule", id],
    queryFn: async () => {
      const res = await api.get(`/schedules/${id}`);
      return res.data.data.schedule;
    },
  });

  const usersQuery = useAdminUsers();
  const userById = new Map((usersQuery.data ?? []).map((u) => [u.id, u]));

  if (scheduleQuery.isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (scheduleQuery.isError) {
    return (
      <ErrorState
        message={errorMessage(scheduleQuery.error)}
        onRetry={() => scheduleQuery.refetch()}
      />
    );
  }

  const schedule = scheduleQuery.data;

  return (
    <div>
      <PageHeader
        title={`Schedule · ${formatDateLabel(schedule.date)}`}
        description={`${schedule.startTime} – ${schedule.endTime} · step timeline as booked`}
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link to="/admin/schedules">
              <ArrowLeft /> Back to schedules
            </Link>
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Status
          </p>
          <div className="mt-2">
            <ScheduleStatusBadge status={schedule.status} />
          </div>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Patient
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-sm font-medium">
            <UserRound className="size-4 text-muted-foreground" />
            {schedule.patient?.name ?? schedule.patientId}
          </p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            KPass
          </p>
          <p className="mt-1 text-sm font-medium">
            {schedule.kpass?.name ?? schedule.kpassId}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {schedule.steps.length} steps
          </p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Booked
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-sm font-medium">
            <Clock className="size-4 text-muted-foreground" />
            {formatDateLabel(schedule.date)}
          </p>
        </div>
      </div>

      <h2 className="mt-5 text-sm font-semibold">Step timeline</h2>
      <div className="mt-2 overflow-x-auto rounded-xl border bg-card">
        <table className="w-full min-w-[40rem] text-sm">
          <thead>
            <tr className="border-b bg-muted/40 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase">
              <th className="px-4 py-2">#</th>
              <th className="px-4 py-2">Step</th>
              <th className="px-4 py-2">Resource</th>
              <th className="px-4 py-2">Assigned to</th>
              <th className="px-4 py-2">Time</th>
              <th className="px-4 py-2">Duration</th>
            </tr>
          </thead>
          <tbody>
            {schedule.steps.map((step, index) => {
              const resourceUser = step.resourceUserId
                ? userById.get(step.resourceUserId)
                : null;
              const duration = stepDuration(step);
              return (
                <tr
                  key={`${step.order}-${index}`}
                  className="border-b last:border-b-0"
                >
                  <td className="px-4 py-2 font-mono text-xs text-muted-foreground">
                    {step.order}
                  </td>
                  <td className="px-4 py-2">
                    <Badge variant={step.type === "GAP" ? "secondary" : "default"}>
                      {step.type === "GAP" ? "Gap" : "Service"}
                    </Badge>
                  </td>
                  <td className="px-4 py-2">
                    {step.resourceType
                      ? RESOURCE_LABELS[step.resourceType] ?? step.resourceType
                      : "—"}
                  </td>
                  <td className="px-4 py-2">
                    {resourceUser ? (
                      <span>
                        {resourceUser.name}{" "}
                        <span className="text-xs text-muted-foreground">
                          ({resourceUser.role})
                        </span>
                      </span>
                    ) : step.resourceType ? (
                      usersQuery.isLoading ? (
                        <Skeleton className="h-4 w-24" />
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          Unassigned
                        </span>
                      )
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 font-mono text-xs">
                    {step.startTime ?? "—"} – {step.endTime ?? "—"}
                  </td>
                  <td className="px-4 py-2 text-muted-foreground">
                    {duration !== null ? formatMinutes(duration) : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
