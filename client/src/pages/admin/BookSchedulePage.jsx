import { Fragment, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertTriangle, LayoutGrid, Loader2, Play, Search } from "lucide-react";
import { api, errorMessage } from "@/api/client";
import { useToast } from "@/components/useToast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
} from "@/components/states";
import { useAdminUsers } from "@/hooks/useAdminUsers";
import { useSettings } from "@/hooks/useSettings";
import { businessToday, formatDateLabel } from "@/lib/dates";
import {
  explainSteps,
  formatMinutes,
  kpassId,
  stepLabel,
  totalMinutes,
} from "@/lib/kpass";
import { generateSlots, SLOT_MINUTES, toMinutes, toTime } from "@/lib/time";

const REASON_LABELS = {
  OUTSIDE_WORKING_HOURS: "Outside working hours",
  DOUBLE_BOOKING: "Double booking",
  RESOURCE_UNAVAILABLE: "Resource unavailable",
};

const RESOURCE_LABELS = {
  DOCTOR: "Doctor",
  NMT: "NMT",
  SCAN: "Scan",
  PATIENT: "Patient",
};

function formatReason(reason) {
  if (!reason) return "Rejected";
  const label = REASON_LABELS[reason.type] ?? reason.type ?? "Rejected";
  const resource = reason.resource
    ? RESOURCE_LABELS[reason.resource] ?? reason.resource
    : null;
  const parts = [label];
  if (resource) parts.push(resource);
  if (reason.time) parts.push(reason.time);
  return parts.join(" · ");
}

function buildCoverage({ steps, times, accepted, rejected }) {
  const coverage = new Map(
    times.map((time) => [time, new Array(steps.length).fill(null)])
  );

  const paint = (candidate, state) => {
    for (const [index, segment] of explainSteps(
      steps,
      candidate.startTime
    ).entries()) {
      let cursor = toMinutes(segment.startTime);
      const end = toMinutes(segment.endTime);
      while (cursor < end) {
        const row = coverage.get(toTime(cursor));
        if (row && (state === "accepted" || row[index] === null)) {
          row[index] = state;
        }
        cursor += SLOT_MINUTES;
      }
    }
  };

  for (const candidate of rejected) paint(candidate, "rejected");
  for (const candidate of accepted) paint(candidate, "accepted");

  return coverage;
}

function coverageCellClass(state) {
  if (state === "accepted") return "bg-emerald-100 text-emerald-700";
  if (state === "rejected") return "bg-amber-100 text-amber-700";
  return "text-muted-foreground/40";
}

export function BookSchedulePage() {
  const { error: showError } = useToast();
  const settingsQuery = useSettings();
  const usersQuery = useAdminUsers();

  const [date, setDate] = useState(null);
  const [kpassIdSelection, setKpassIdSelection] = useState("");
  const [patientId, setPatientId] = useState("");
  const [runKey, setRunKey] = useState(null);
  const [formError, setFormError] = useState(null);
  const [selectedSlot, setSelectedSlot] = useState(null);

  const today = businessToday(settingsQuery.data?.timezone);
  const effectiveDate = date ?? today;

  const kpassesQuery = useQuery({
    queryKey: ["kpasses"],
    queryFn: async () => {
      const res = await api.get("/kpasses");
      return res.data.data.kpasses;
    },
  });

  const patients = (usersQuery.data ?? []).filter(
    (user) => user.role === "patient"
  );

  const diagnostics = useMutation({
    mutationFn: async (input) => {
      const res = await api.post("/admin/diagnostics", input);
      return res.data.data.diagnostics;
    },
    onSuccess: (result, input) => {
      setRunKey(input);
      setFormError(null);
    },
    onError: (err) => {
      setRunKey(null);
      setFormError(errorMessage(err));
      showError(err);
    },
  });

  function handleRun() {
    if (!kpassIdSelection) {
      setFormError("Select a KPass first.");
      return;
    }
    setFormError(null);
    diagnostics.mutate({
      kpassId: kpassIdSelection,
      date: effectiveDate,
      ...(patientId ? { patientId } : {}),
    });
  }

  const result = diagnostics.data;
  const runInput = runKey;
  const selectedKpass = (kpassesQuery.data ?? []).find(
    (kpass) => kpassId(kpass) === kpassIdSelection
  );

  const gridSteps = selectedKpass?.steps ?? [];
  const gridTimes =
    result?.window && gridSteps.length > 0
      ? generateSlots(result.window.start, result.window.end)
      : [];
  const coverage =
    result && gridTimes.length > 0
      ? buildCoverage({
          steps: gridSteps,
          times: gridTimes,
          accepted: result.slots,
          rejected: result.rejected,
        })
      : null;

  const flowSteps = selectedKpass?.steps ?? [];
  const flowTotal = totalMinutes(flowSteps);
  const selectedSlotStart =
    runInput && result && selectedSlot
      ? (result.slots.find(
          (slot) => slot.startTime === selectedSlot
        )?.startTime ?? null)
      : null;
  const firstPossibleStart =
    runInput && result?.slots?.length ? result.slots[0].startTime : null;
  const flowStart =
    selectedSlotStart ??
    firstPossibleStart ??
    settingsQuery.data?.defaultWindow?.start ??
    "09:00";
  const flowSourceLabel = selectedSlotStart
    ? "selected slot"
    : firstPossibleStart
      ? "first possible slot"
      : "working window start";
  const flowSegments =
    flowSteps.length > 0 && toMinutes(flowStart) + flowTotal <= 1439
      ? explainSteps(flowSteps, flowStart)
      : null;

  const selectedBand = new Set();
  if (selectedSlotStart && gridSteps.length > 0) {
    for (const [index, segment] of explainSteps(
      gridSteps,
      selectedSlotStart
    ).entries()) {
      let cursor = toMinutes(segment.startTime);
      const end = toMinutes(segment.endTime);
      while (cursor < end) {
        selectedBand.add(`${toTime(cursor)}:${index}`);
        cursor += SLOT_MINUTES;
      }
    }
  }

  return (
    <div>
      <PageHeader
        title="Book Schedule"
        description="Run a search without booking anything and inspect every possible slot and rejection with its reason."
      />

      <div className="rounded-xl border bg-card p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="diag-date"
              className="mb-1 block text-xs font-medium text-muted-foreground"
            >
              Date
            </label>
            <Input
              id="diag-date"
              type="date"
              value={effectiveDate}
              onChange={(event) => {
                if (event.target.value) {
                  setDate(event.target.value);
                  setRunKey(null);
                }
              }}
            />
          </div>
          <div>
            <label
              htmlFor="diag-kpass"
              className="mb-1 block text-xs font-medium text-muted-foreground"
            >
              KPass
            </label>
            {kpassesQuery.isLoading ? (
              <Skeleton className="h-8 w-full" />
            ) : (
              <Select
                id="diag-kpass"
                value={kpassIdSelection}
                onChange={(event) => {
                  setKpassIdSelection(event.target.value);
                  setRunKey(null);
                }}
              >
                <option value="">Select a KPass…</option>
                {(kpassesQuery.data ?? []).map((kpass) => (
                  <option key={kpassId(kpass)} value={kpassId(kpass)}>
                    {kpass.name}
                  </option>
                ))}
              </Select>
            )}
          </div>
          <div>
            <label
              htmlFor="diag-patient"
              className="mb-1 block text-xs font-medium text-muted-foreground"
            >
              Patient (optional)
            </label>
            <Select
              id="diag-patient"
              value={patientId}
              onChange={(event) => {
                setPatientId(event.target.value);
                setRunKey(null);
              }}
            >
              <option value="">Any patient</option>
              {patients.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex items-end">
            <Button
              className="w-full"
              onClick={handleRun}
              disabled={!kpassIdSelection || diagnostics.isPending}
            >
              {diagnostics.isPending ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Play />
              )}
              Run search
            </Button>
          </div>
        </div>

        {formError ? (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
          >
            {formError}
          </p>
        ) : null}
      </div>

      {flowSteps.length > 0 ? (
        <div className="mt-4 rounded-xl border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">KPass flow</h2>
            <p className="text-xs text-muted-foreground">
              {selectedKpass.name} · {formatMinutes(flowTotal)} · starts at{" "}
              {flowStart} ({flowSourceLabel})
            </p>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs font-mono">
            {flowSteps.map((step, index) => (
              <Fragment key={index}>
                {index > 0 ? (
                  <span className="text-muted-foreground">→</span>
                ) : null}
                <span className="rounded-md border bg-muted/40 px-2 py-1 font-medium">
                  {stepLabel(step)} ({step.durationMinutes}m)
                </span>
              </Fragment>
            ))}
          </div>
          {flowSegments ? (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-mono">
              {flowSegments.map((segment, index) => (
                <Fragment key={segment.startTime}>
                  {index > 0 ? (
                    <span className="text-muted-foreground">→</span>
                  ) : null}
                  <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 font-medium text-emerald-700">
                    {segment.startTime}–{segment.endTime} {segment.label}
                  </span>
                </Fragment>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">
              This KPass is longer than one day, so a time flow cannot be
              shown.
            </p>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            The order never changes. Click a possible slot to move the time
            flow to that start.
          </p>
        </div>
      ) : null}

      {diagnostics.isPending ? (
        <div className="mt-4 space-y-3">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : result && runInput ? (
        <div className="mt-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border bg-card p-4">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Date
              </p>
              <p className="mt-1 text-sm font-medium">
                {formatDateLabel(result.date)}
              </p>
            </div>
            <div className="rounded-xl border bg-card p-4">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Working window
              </p>
              <p className="mt-1 font-mono text-sm font-medium">
                {result.window
                  ? `${result.window.start} – ${result.window.end}`
                  : "Closed"}
              </p>
            </div>
            <div className="rounded-xl border bg-card p-4">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Possible Slots
              </p>
              <p className="mt-1 text-sm font-medium">
                {result.slots.length}
              </p>
            </div>
            <div className="rounded-xl border bg-card p-4">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Rejected Slots
              </p>
              <p className="mt-1 text-sm font-medium">
                {result.rejected.length}
              </p>
            </div>
          </div>

          <div className="mt-4 rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold">
                <Search className="size-4" /> Possible Slots
              </h2>
              <p className="text-xs text-muted-foreground">
                {result.kpass.name}
                {selectedKpass
                  ? ` · ${formatMinutes(totalMinutes(selectedKpass.steps))}`
                  : ""}
                {" · "}searched for {formatDateLabel(runInput.date)}
                {runInput.patientId ? " · specific patient" : ""}
              </p>
            </div>
            {result.slots.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">
                No possible slots passed validation for this input.
              </p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                {result.slots.map((slot) => {
                  const isSelected = selectedSlot === slot.startTime;
                  return (
                    <button
                      key={slot.startTime}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() =>
                        setSelectedSlot((prev) =>
                          prev === slot.startTime ? null : slot.startTime
                        )
                      }
                      className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-medium transition-colors ${
                        isSelected
                          ? "border-emerald-600 bg-emerald-100 text-emerald-800 ring-2 ring-emerald-500/40"
                          : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:border-emerald-400 hover:bg-emerald-100"
                      }`}
                    >
                      {slot.startTime} → {slot.endTime}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-4 rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold">
                <LayoutGrid className="size-4" /> Coverage grid
              </h2>
              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span className="size-3 rounded-sm bg-emerald-200" />
                  Placed by possible slots
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-3 rounded-sm bg-amber-200" />
                  Placed by rejected slots
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-3 rounded-sm ring-2 ring-inset ring-emerald-600" />
                  Selected slot
                </span>
              </div>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Time slots down the left, KPass steps across the top — every
              cell a possible slot can occupy is highlighted.
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[44rem] text-xs">
                <thead>
                  <tr className="border-b bg-muted/40 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    <th className="px-2 py-2">Time</th>
                    {gridSteps.map((step, index) => (
                      <th key={index} className="px-2 py-2">
                        {index + 1}. {stepLabel(step)} (
                        {step.durationMinutes}m)
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {gridTimes.map((time) => {
                    const rowSelected = gridSteps.some((_, index) =>
                      selectedBand.has(`${time}:${index}`)
                    );
                    return (
                      <tr key={time} className="border-b last:border-b-0">
                        <td
                          className={`whitespace-nowrap px-2 py-1 font-mono ${
                            rowSelected
                              ? "font-semibold text-emerald-700"
                              : "text-muted-foreground"
                          }`}
                        >
                          {time}
                        </td>
                        {(coverage?.get(time) ?? []).map((state, index) => (
                          <td
                            key={index}
                            className={`px-2 py-1 text-center ${coverageCellClass(
                              state
                            )}${
                              selectedBand.has(`${time}:${index}`)
                                ? " ring-2 ring-inset ring-emerald-600"
                                : ""
                            }`}
                          >
                            {state === "accepted"
                              ? "✓"
                              : state === "rejected"
                                ? "✕"
                                : ""}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto rounded-xl border bg-card">
            <div className="border-b bg-muted/40 px-4 py-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Rejected slots with reasons
            </div>
            {result.rejected.length === 0 ? (
              <div className="px-4 py-6">
                <EmptyState
                  title="No rejected slots"
                  description="Every generated start time either passed or fell outside the search window."
                />
              </div>
            ) : (
              <table className="w-full min-w-[36rem] text-sm">
                <thead>
                  <tr className="border-b text-left text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    <th className="px-4 py-2">Slot</th>
                    <th className="px-4 py-2">Duration</th>
                    <th className="px-4 py-2">Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {result.rejected.map((candidate) => (
                    <tr
                      key={`${candidate.startTime}-${candidate.reason?.type ?? "x"}-${candidate.reason?.resource ?? "x"}-${candidate.reason?.time ?? "x"}`}
                      className="border-b last:border-b-0"
                    >
                      <td className="whitespace-nowrap px-4 py-2 font-mono text-xs">
                        {candidate.startTime} → {candidate.endTime}
                      </td>
                      <td className="px-4 py-2 text-muted-foreground">
                        {formatMinutes(candidate.durationMinutes)}
                      </td>
                      <td className="px-4 py-2">
                        <span className="inline-flex items-center gap-1.5 text-xs">
                          <AlertTriangle className="size-3.5 text-amber-600" />
                          {formatReason(candidate.reason)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : diagnostics.isError && runInput === null ? (
        <div className="mt-4">
          <ErrorState
            message={errorMessage(diagnostics.error)}
            onRetry={handleRun}
          />
        </div>
      ) : runInput === null ? (
        <div className="mt-4">
          <EmptyState
            title="No search run yet"
            description="Pick a date and KPass, then run the search to see possible slots and rejected slots with reasons."
          />
        </div>
      ) : null}
    </div>
  );
}
