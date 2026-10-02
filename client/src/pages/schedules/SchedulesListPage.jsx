import { useState } from "react";
import { X } from "lucide-react";
import { errorMessage } from "@/api/client";
import { useAuth } from "@/auth/useAuth";
import { ScheduleStatusBadge } from "@/components/ScheduleStatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
} from "@/components/states";
import { useSchedules } from "@/hooks/useSchedules";
import { formatDateLabel } from "@/lib/dates";
import { ROLE_LABELS } from "@/lib/roles";

const STATUS_OPTIONS = [
  { value: "", label: "Any status" },
  { value: "REQUESTED", label: "Requested" },
  { value: "CONFIRMED", label: "Confirmed" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
];

export function SchedulesListPage() {
  const { user } = useAuth();
  const role = user?.role;
  const [date, setDate] = useState("");
  const [status, setStatus] = useState("");

  const query = useSchedules({ date, status });
  const hasFilters = Boolean(date || status);

  const title = role === "admin" ? "All schedules" : "My schedules";
  const description =
    role === "admin"
      ? "Every schedule in the system, scoped to the active filters."
      : role === "patient"
        ? "Your booked, past and cancelled schedules."
        : "Schedules you participate in as an assigned resource.";

  function clearFilters() {
    setDate("");
    setStatus("");
  }

  return (
    <div>
      <PageHeader
        title={title}
        description={description}
        actions={
          hasFilters ? (
            <Button variant="outline" size="sm" onClick={clearFilters}>
              <X /> Clear filters
            </Button>
          ) : null
        }
      />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div>
          <label
            htmlFor="schedule-date"
            className="mb-1 block text-xs font-medium text-muted-foreground"
          >
            Date
          </label>
          <Input
            id="schedule-date"
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className="w-40"
          />
        </div>
        <div>
          <label
            htmlFor="schedule-status"
            className="mb-1 block text-xs font-medium text-muted-foreground"
          >
            Status
          </label>
          <Select
            id="schedule-status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="w-40"
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {query.isLoading ? (
        <div className="space-y-2 rounded-xl border bg-card p-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState
          message={errorMessage(query.error)}
          onRetry={() => query.refetch()}
        />
      ) : (query.data ?? []).length === 0 ? (
        <EmptyState
          title={hasFilters ? "No schedules match" : "No schedules yet"}
          description={
            hasFilters
              ? "Try a different date or status filter."
              : role === "patient"
                ? "Booked schedules will appear here."
                : "Assigned schedules will appear here."
          }
          action={
            hasFilters ? (
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full min-w-[44rem] text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase">
                <th className="px-4 py-2">Date</th>
                <th className="px-4 py-2">Time</th>
                <th className="px-4 py-2">Patient</th>
                <th className="px-4 py-2">KPass</th>
                <th className="px-4 py-2">Steps</th>
                <th className="px-4 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {(query.data ?? []).map((schedule) => (
                <tr key={schedule.id} className="border-b last:border-b-0">
                  <td className="whitespace-nowrap px-4 py-2">
                    {formatDateLabel(schedule.date)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 font-mono text-xs">
                    {schedule.startTime} – {schedule.endTime}
                  </td>
                  <td className="px-4 py-2">
                    {schedule.patient?.name ?? schedule.patientId}
                  </td>
                  <td className="px-4 py-2">
                    {schedule.kpass?.name ?? schedule.kpassId}
                  </td>
                  <td className="px-4 py-2 text-muted-foreground">
                    {schedule.steps.length}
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

      {query.data && query.data.length > 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">
          {query.data.length} schedule{query.data.length === 1 ? "" : "s"}
          {hasFilters ? " matching filters" : ""} · {ROLE_LABELS[role]} view
        </p>
      ) : null}
    </div>
  );
}
