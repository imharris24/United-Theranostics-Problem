import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarRange } from "lucide-react";
import { api, errorMessage } from "@/api/client";
import { useAuth } from "@/auth/useAuth";
import { StatCard } from "@/components/StatCard";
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
import { businessToday, formatDateCompact } from "@/lib/dates";
import { ROLE_LABELS } from "@/lib/roles";

const ACTIVE_STATUSES = ["REQUESTED", "CONFIRMED"];

export function StaffDashboardPage() {
  const { user } = useAuth();
  const role = user?.role;
  const settingsQuery = useSettings();
  const today = businessToday(settingsQuery.data?.timezone);

  const schedulesQuery = useSchedules();
  const availabilityQuery = useQuery({
    queryKey: ["availability", "self", today],
    queryFn: async () => {
      const res = await api.get("/availability", { params: { date: today } });
      return res.data.data;
    },
  });

  if (settingsQuery.isLoading || schedulesQuery.isLoading) {
    return (
      <div>
        <PageHeader title={`${ROLE_LABELS[role] ?? "Staff"} dashboard`} />
        <div className="grid gap-4 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <StatCard key={i} loading label="" value="" />
          ))}
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-56 w-full" />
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
  const active = schedules.filter((s) => ACTIVE_STATUSES.includes(s.status));
  const todays = active.filter((s) => s.date === today);
  const upcoming = active.filter((s) => s.date > today);

  const availability = availabilityQuery.data;
  const dayWindow = availability?.window;
  const totalSlots = availability?.slots?.length ?? 0;
  const openSlots =
    availability?.slots?.filter((slot) => slot.available).length ?? 0;

  return (
    <div>
      <PageHeader
        title={`${ROLE_LABELS[role] ?? "Staff"} dashboard`}
        description={`${todays.length} assignment${todays.length === 1 ? "" : "s"} today · ${upcoming.length} upcoming`}
        actions={
          <Button asChild>
            <Link to={`/${role}/availability`}>
              <CalendarRange /> Edit availability
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Today's schedule"
          value={todays.length}
          hint="Active assignments for this business day"
        />
        <StatCard
          label="Upcoming assignments"
          value={upcoming.length}
          hint="On future dates"
        />
        <StatCard
          label="Availability today"
          value={dayWindow ? `${openSlots}/${totalSlots}` : "Closed"}
          hint={
            dayWindow
              ? `${dayWindow.start} – ${dayWindow.end} · open slots`
              : "Working hours not configured"
          }
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border bg-card">
          <div className="border-b px-4 py-3">
            <h2 className="text-sm font-semibold">Today's schedule</h2>
          </div>
          <div className="p-4">
            {todays.length === 0 ? (
              <EmptyState
                title="Nothing scheduled today"
                description="You have no assignments for this business day."
              />
            ) : (
              <ul className="space-y-2">
                {todays.map((schedule) => (
                  <li
                    key={schedule.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm"
                  >
                    <span className="font-mono text-xs">
                      {schedule.startTime} – {schedule.endTime}
                    </span>
                    <span className="min-w-0 flex-1 truncate">
                      {schedule.kpass?.name ?? schedule.kpassId}
                    </span>
                    <ScheduleStatusBadge status={schedule.status} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="rounded-xl border bg-card">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h2 className="text-sm font-semibold">Upcoming assignments</h2>
            <Button variant="ghost" size="sm" asChild>
              <Link to={`/${role}/schedules`}>
                View all <ArrowRight />
              </Link>
            </Button>
          </div>
          <div className="p-4">
            {upcoming.length === 0 ? (
              <EmptyState
                title="No upcoming assignments"
                description="Future bookings will appear here."
              />
            ) : (
              <ul className="space-y-2">
                {upcoming.slice(0, 6).map((schedule) => (
                  <li
                    key={schedule.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm"
                  >
                    <span className="text-muted-foreground">
                      {formatDateCompact(schedule.date)}
                    </span>
                    <span className="font-mono text-xs">
                      {schedule.startTime} – {schedule.endTime}
                    </span>
                    <span className="min-w-0 flex-1 truncate">
                      {schedule.kpass?.name ?? schedule.kpassId}
                    </span>
                    <ScheduleStatusBadge status={schedule.status} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {availabilityQuery.isError ? (
        <div className="mt-4">
          <ErrorState
            message={errorMessage(availabilityQuery.error)}
            onRetry={() => availabilityQuery.refetch()}
          />
        </div>
      ) : null}
    </div>
  );
}
