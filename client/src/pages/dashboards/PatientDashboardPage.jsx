import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CalendarPlus, CalendarRange, Search } from "lucide-react";
import { api, errorMessage } from "@/api/client";
import { ScheduleStatusBadge } from "@/components/ScheduleStatusBadge";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
} from "@/components/states";
import { useSchedules } from "@/hooks/useSchedules";
import { useSettings } from "@/hooks/useSettings";
import { businessToday, formatDateLabel } from "@/lib/dates";
import { formatMinutes, totalMinutes } from "@/lib/kpass";

const ACTIVE_STATUSES = ["REQUESTED", "CONFIRMED"];

function ScheduleSummary({ schedule, emptyTitle, emptyDescription, action }) {
  if (!schedule) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={action}
      />
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">
          {schedule.kpass?.name ?? schedule.kpassId}
        </p>
        <ScheduleStatusBadge status={schedule.status} />
      </div>
      <div className="rounded-lg border px-3 py-2 text-sm">
        <p className="font-medium">{formatDateLabel(schedule.date)}</p>
        <p className="mt-1 font-mono text-xs text-muted-foreground">
          {schedule.startTime} – {schedule.endTime}
        </p>
      </div>
      <p className="text-xs text-muted-foreground">
        {schedule.steps.length} × 15-minute step
        {schedule.steps.length === 1 ? "" : "s"} in this pathway.
      </p>
    </div>
  );
}

export function PatientDashboardPage() {
  const settingsQuery = useSettings();
  const today = businessToday(settingsQuery.data?.timezone);
  const schedulesQuery = useSchedules();
  const kpassesQuery = useQuery({
    queryKey: ["kpasses"],
    queryFn: async () => {
      const res = await api.get("/kpasses");
      return res.data.data.kpasses;
    },
  });

  if (settingsQuery.isLoading || schedulesQuery.isLoading) {
    return (
      <div>
        <PageHeader title="Patient dashboard" />
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
        <div className="mt-4">
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    );
  }

  if (schedulesQuery.isError) {
    return (
      <ErrorState
        message={errorMessage(schedulesQuery.error)}
        onRetry={() => schedulesQuery.refetch()}
      />
    );
  }

  const schedules = schedulesQuery.data ?? [];
  const upcoming =
    schedules.find(
      (s) => s.date >= today && ACTIVE_STATUSES.includes(s.status)
    ) ?? null;
  const recent =
    [...schedules]
      .reverse()
      .find((s) => s.date < today || s.status === "CANCELLED") ?? null;

  const selectedKpass =
    upcoming?.kpass ??
    kpassesQuery.data?.[0] ??
    null;

  const findAction = (
    <Button asChild>
      <Link to="/patient/find-schedule">
        <Search /> Find a new schedule
      </Link>
    </Button>
  );

  return (
    <div>
      <PageHeader
        title="Patient dashboard"
        description="Your upcoming treatment, recent activity and personal availability."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/patient/availability">
                <CalendarRange /> My availability
              </Link>
            </Button>
            {findAction}
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border bg-card">
          <div className="border-b px-4 py-3">
            <h2 className="text-sm font-semibold">Upcoming schedule</h2>
          </div>
          <div className="p-4">
            <ScheduleSummary
              schedule={upcoming}
              emptyTitle="No upcoming schedule"
              emptyDescription="Find an open slot that works for you."
              action={findAction}
            />
          </div>
        </div>

        <div className="rounded-xl border bg-card">
          <div className="border-b px-4 py-3">
            <h2 className="text-sm font-semibold">Recent schedule</h2>
          </div>
          <div className="p-4">
            <ScheduleSummary
              schedule={recent}
              emptyTitle="No past schedules"
              emptyDescription="Your completed and cancelled schedules will appear here."
            />
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border bg-card p-4">
          <h2 className="text-sm font-semibold">Selected KPass</h2>
          {kpassesQuery.isLoading ? (
            <Skeleton className="mt-3 h-14 w-full" />
          ) : kpassesQuery.isError ? (
            <p className="mt-2 text-sm text-destructive">
              Couldn&apos;t load KPasses.{" "}
              <button
                type="button"
                className="underline"
                onClick={() => kpassesQuery.refetch()}
              >
                Retry
              </button>
            </p>
          ) : selectedKpass ? (
            <>
              <p className="mt-2 font-medium">
                {selectedKpass.name ?? selectedKpass.kpass?.name}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {selectedKpass.steps
                  ? `${selectedKpass.steps.length} steps · ${formatMinutes(totalMinutes(selectedKpass.steps))}`
                  : "From your upcoming schedule"}
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              No KPasses are currently available.
            </p>
          )}
        </div>

        <div className="rounded-xl border bg-card p-4">
          <h2 className="text-sm font-semibold">Personal availability</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Mark the days and times you can attend treatment.
          </p>
          <div className="mt-3">
            <Button variant="outline" size="sm" asChild>
              <Link to="/patient/availability">
                <CalendarPlus /> Edit availability
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
