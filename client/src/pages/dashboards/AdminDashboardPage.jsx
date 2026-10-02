import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { api, errorMessage } from "@/api/client";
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
import { businessToday, formatDateLabel } from "@/lib/dates";

export function AdminDashboardPage() {
  const settingsQuery = useSettings();
  const today = businessToday(settingsQuery.data?.timezone);

  const dashboardQuery = useQuery({
    queryKey: ["admin-dashboard"],
    queryFn: async () => {
      const res = await api.get("/admin/dashboard");
      return res.data.data.dashboard;
    },
  });

  const todayQuery = useSchedules({ date: today });

  if (dashboardQuery.isLoading || settingsQuery.isLoading) {
    return (
      <div>
        <PageHeader title="Admin dashboard" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <StatCard key={i} loading label="" value="" />
          ))}
        </div>
        <div className="mt-4">
          <Skeleton className="h-40 w-full" />
        </div>
      </div>
    );
  }

  if (dashboardQuery.isError) {
    return (
      <ErrorState
        message={errorMessage(dashboardQuery.error)}
        onRetry={() => dashboardQuery.refetch()}
      />
    );
  }

  const dashboard = dashboardQuery.data;
  const todaySchedules = todayQuery.data ?? [];

  return (
    <div>
      <PageHeader
        title="Admin dashboard"
        description={`Business day ${formatDateLabel(dashboard.date)} (${dashboard.timezone}).`}
        actions={
          <Button variant="outline" asChild>
            <Link to="/admin/schedules">
              All schedules <ArrowRight />
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Active KPasses"
          value={dashboard.activeKpasses}
          hint="Pathways available for scheduling"
        />
        <StatCard
          label="Today's schedules"
          value={dashboard.todaySchedules}
          hint="Requested or confirmed today"
        />
        <StatCard
          label="Upcoming appointments"
          value={dashboard.upcomingAppointments}
          hint="On future dates"
        />
        <StatCard
          label="Scheduling conflicts"
          value={dashboard.conflicts}
          hint={
            dashboard.conflicts > 0
              ? "Overlapping patients or resources"
              : "No overlaps detected"
          }
          tone="danger"
        />
      </div>

      <div className="mt-4 rounded-xl border bg-card">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h2 className="text-sm font-semibold">Today's schedules</h2>
          <Button variant="ghost" size="sm" asChild>
            <Link to="/admin/schedules">
              View all <ArrowRight />
            </Link>
          </Button>
        </div>

        {todayQuery.isLoading ? (
          <div className="space-y-2 p-4">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        ) : todayQuery.isError ? (
          <div className="p-4">
            <ErrorState
              message={errorMessage(todayQuery.error)}
              onRetry={() => todayQuery.refetch()}
            />
          </div>
        ) : todaySchedules.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="No schedules today"
              description="Nothing is booked for this business day yet."
              action={
                <Button variant="outline" size="sm" asChild>
                  <Link to="/admin/kpasses">View KPasses</Link>
                </Button>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[32rem] text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  <th className="px-4 py-2">Time</th>
                  <th className="px-4 py-2">Patient</th>
                  <th className="px-4 py-2">KPass</th>
                  <th className="px-4 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {todaySchedules.map((schedule) => (
                  <tr key={schedule.id} className="border-b last:border-b-0">
                    <td className="px-4 py-2 font-mono text-xs">
                      {schedule.startTime} – {schedule.endTime}
                    </td>
                    <td className="px-4 py-2">
                      {schedule.patient?.name ?? schedule.patientId}
                    </td>
                    <td className="px-4 py-2">
                      {schedule.kpass?.name ?? schedule.kpassId}
                    </td>
                    <td className="px-4 py-2">
                      <ScheduleStatusBadge status={schedule.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
