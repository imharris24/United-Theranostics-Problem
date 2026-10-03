import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Ban, Eye, X } from "lucide-react";
import { api, errorMessage } from "@/api/client";
import { useAuth } from "@/auth/useAuth";
import { useToast } from "@/components/useToast";
import { ConfirmDialog } from "@/components/ConfirmDialog";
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
import { useSettings } from "@/hooks/useSettings";
import { businessToday, formatDateLabel } from "@/lib/dates";
import { ROLE_LABELS } from "@/lib/roles";

const STATUS_OPTIONS = [
  { value: "", label: "Any status" },
  { value: "REQUESTED", label: "Requested" },
  { value: "CONFIRMED", label: "Confirmed" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
];

const PARTICIPANT_OPTIONS = [
  { value: "", label: "Any participant" },
  { value: "DOCTOR", label: "Doctor" },
  { value: "NMT", label: "NMT" },
  { value: "SCAN", label: "Scan" },
];

const PENDING_STATUSES = ["REQUESTED", "CONFIRMED"];

export function SchedulesListPage() {
  const { user } = useAuth();
  const role = user?.role;
  const location = useLocation();
  const queryClient = useQueryClient();
  const { success, error: showError } = useToast();
  const settingsQuery = useSettings();

  const [date, setDate] = useState("");
  const [status, setStatus] = useState("");
  const [participant, setParticipant] = useState("");
  const [cancelTarget, setCancelTarget] = useState(null);

  const query = useSchedules({ date, status });
  const hasFilters = Boolean(date || status || (role === "admin" && participant));
  const highlightId = location.state?.highlightId ?? null;

  const cancel = useMutation({
    mutationFn: async (schedule) => {
      const res = await api.patch(`/schedules/${schedule.id}/cancel`);
      return res.data.data.schedule;
    },
    onSuccess: () => {
      success("Schedule cancelled.");
      setCancelTarget(null);
      queryClient.invalidateQueries({ queryKey: ["schedules"] });
    },
    onError: (err) => showError(err),
  });

  const title = role === "admin" ? "All schedules" : "My schedules";
  const description =
    role === "admin"
      ? "Every schedule in the system, scoped to the active filters."
      : role === "patient"
        ? "Your upcoming and past schedules with status and cancellation."
        : "Schedules you participate in as an assigned resource.";

  function clearFilters() {
    setDate("");
    setStatus("");
    setParticipant("");
  }

  const today = businessToday(settingsQuery.data?.timezone);
  const rawSchedules = query.data ?? [];
  const orderedSchedules =
    role === "patient" && !hasFilters && !settingsQuery.isLoading
      ? [
          ...rawSchedules.filter(
            (s) => s.date >= today && PENDING_STATUSES.includes(s.status)
          ),
          ...rawSchedules
            .filter(
              (s) =>
                !(s.date >= today && PENDING_STATUSES.includes(s.status))
            )
            .reverse(),
        ]
      : rawSchedules;

  const visibleSchedules = orderedSchedules.filter(
    (s) =>
      role !== "admin" ||
      !participant ||
      (s.steps ?? []).some((step) => step.resourceType === participant)
  );

  const showActions = role === "patient" || role === "admin";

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
        {role === "admin" ? (
          <div>
            <label
              htmlFor="schedule-participant"
              className="mb-1 block text-xs font-medium text-muted-foreground"
            >
              Participant role
            </label>
            <Select
              id="schedule-participant"
              value={participant}
              onChange={(event) => setParticipant(event.target.value)}
              className="w-44"
            >
              {PARTICIPANT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>
        ) : null}
      </div>

      {query.isLoading || settingsQuery.isLoading ? (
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
      ) : visibleSchedules.length === 0 ? (
        <EmptyState
          title={hasFilters ? "No schedules match" : "No schedules yet"}
          description={
            hasFilters
              ? "Try a different date, status, or participant filter."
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
          <table className="w-full min-w-[46rem] text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase">
                <th className="px-4 py-2">Date</th>
                <th className="px-4 py-2">Time</th>
                <th className="px-4 py-2">Patient</th>
                <th className="px-4 py-2">KPass</th>
                <th className="px-4 py-2">Steps</th>
                <th className="px-4 py-2">Status</th>
                {showActions ? (
                  <th className="px-4 py-2 text-right">Actions</th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {visibleSchedules.map((schedule) => {
                const canCancel =
                  role === "patient" &&
                  PENDING_STATUSES.includes(schedule.status);
                const highlighted = schedule.id === highlightId;
                return (
                  <tr
                    key={schedule.id}
                    className={
                      highlighted
                        ? "border-b bg-primary/5 shadow-[inset_0_0_0_1px_var(--color-primary)] last:border-b-0"
                        : "border-b last:border-b-0"
                    }
                  >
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
                    {showActions ? (
                      <td className="px-4 py-2">
                        <div className="flex justify-end gap-2">
                          {role === "admin" ? (
                            <Button
                              variant="outline"
                              size="sm"
                              asChild
                            >
                              <Link to={`/admin/schedules/${schedule.id}`}>
                                <Eye /> View
                              </Link>
                            </Button>
                          ) : null}
                          {canCancel ? (
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => setCancelTarget(schedule)}
                            >
                              <Ban /> Cancel
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {visibleSchedules.length > 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">
          {visibleSchedules.length} schedule
          {visibleSchedules.length === 1 ? "" : "s"}
          {hasFilters ? " matching filters" : ""} · {ROLE_LABELS[role]} view
        </p>
      ) : null}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel schedule?"
        description={
          cancelTarget
            ? `${cancelTarget.kpass?.name ?? "This schedule"} on ${formatDateLabel(cancelTarget.date)} at ${cancelTarget.startTime} will be cancelled. This cannot be undone.`
            : ""
        }
        confirmLabel="Cancel schedule"
        destructive
        pending={cancel.isPending}
        onCancel={() => setCancelTarget(null)}
        onConfirm={() => cancel.mutate(cancelTarget)}
      />
    </div>
  );
}
