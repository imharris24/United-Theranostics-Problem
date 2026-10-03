import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Save } from "lucide-react";
import { api, errorMessage } from "@/api/client";
import { useToast } from "@/components/useToast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader, ErrorState, Skeleton } from "@/components/states";
import { useSettings } from "@/hooks/useSettings";

const DAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];

const DAY_LABELS = {
  monday: "Monday",
  tuesday: "Tuesday",
  wednesday: "Wednesday",
  thursday: "Thursday",
  friday: "Friday",
  saturday: "Saturday",
  sunday: "Sunday",
};

const TIMEZONE_HINTS = [
  "Asia/Karachi",
  "UTC",
  "Asia/Dubai",
  "Europe/London",
  "America/New_York",
  "Asia/Tokyo",
];

function validate(form) {
  if (!form.timezone || !form.timezone.trim()) {
    return "Timezone is required.";
  }
  for (const day of DAYS) {
    const entry = form.workingHours?.[day];
    if (!entry) return `${DAY_LABELS[day]}: start and end are required.`;
    if (!entry.start || !entry.end) {
      if (entry.closed === true) continue;
      return `${DAY_LABELS[day]}: start and end are required.`;
    }
    if (entry.start >= entry.end) {
      return `${DAY_LABELS[day]}: end must be after start.`;
    }
  }
  if (!form.defaultWindow) {
    return "Default window is required.";
  }
  if (form.defaultWindow.start >= form.defaultWindow.end) {
    return "Default window: end must be after start.";
  }
  return null;
}

export function AdminSettingsPage() {
  const settingsQuery = useSettings();
  const queryClient = useQueryClient();
  const { success, error: showError } = useToast();
  const [editState, setEditState] = useState(null);
  const [formError, setFormError] = useState(null);

  const settings = settingsQuery.data;
  const settingsKey = JSON.stringify(settings ?? null);
  const form =
    editState && editState.key === settingsKey ? editState.value : settings;
  const dirty = Boolean(
    editState && editState.key === settingsKey && JSON.stringify(form) !== settingsKey
  );

  const save = useMutation({
    mutationFn: async (payload) => {
      const res = await api.put("/settings", payload);
      return res.data.data.settings;
    },
    onSuccess: () => {
      success("Settings saved.");
      setEditState(null);
      setFormError(null);
      queryClient.invalidateQueries({ queryKey: ["settings"] });
    },
    onError: (err) => {
      setFormError(errorMessage(err));
      showError(err);
    },
  });

  function update(updater) {
    setFormError(null);
    setEditState({ key: settingsKey, value: updater(form) });
  }

  function updateDay(day, patch) {
    update((current) => ({
      ...current,
      workingHours: {
        ...current.workingHours,
        [day]: { ...current.workingHours[day], ...patch },
      },
    }));
  }

  function handleSave() {
    const problem = validate(form);
    if (problem) {
      setFormError(problem);
      return;
    }
    setFormError(null);
    save.mutate({
      timezone: form.timezone.trim(),
      workingHours: Object.fromEntries(
        DAYS.filter((day) => {
          const entry = form.workingHours?.[day];
          return entry?.start && entry?.end;
        }).map((day) => [day, form.workingHours[day]])
      ),
      defaultWindow: form.defaultWindow,
    });
  }

  if (settingsQuery.isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (settingsQuery.isError) {
    return (
      <ErrorState
        message={errorMessage(settingsQuery.error)}
        onRetry={() => settingsQuery.refetch()}
      />
    );
  }

  return (
    <div>
      <PageHeader
        title="Settings"
        description="Business timezone, default working window, and per-day working hours used by the scheduler."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={!dirty || save.isPending}
              onClick={() => {
                setEditState(null);
                setFormError(null);
              }}
            >
              Discard
            </Button>
            <Button
              size="sm"
              disabled={!dirty || save.isPending}
              onClick={handleSave}
            >
              {save.isPending ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Save />
              )}
              Save changes
            </Button>
          </>
        }
      />

      <div className="rounded-xl border bg-card p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label
              htmlFor="settings-timezone"
              className="mb-1 block text-xs font-medium text-muted-foreground"
            >
              Business timezone (IANA)
            </label>
            <Input
              id="settings-timezone"
              list="timezone-hints"
              value={form.timezone ?? ""}
              onChange={(event) =>
                update((current) => ({
                  ...current,
                  timezone: event.target.value,
                }))
              }
            />
            <datalist id="timezone-hints">
              {TIMEZONE_HINTS.map((zone) => (
                <option key={zone} value={zone} />
              ))}
            </datalist>
          </div>
          <div>
            <label
              htmlFor="default-window-start"
              className="mb-1 block text-xs font-medium text-muted-foreground"
            >
              Default window start
            </label>
            <Input
              id="default-window-start"
              type="time"
              step={900}
              value={form.defaultWindow?.start ?? ""}
              onChange={(event) =>
                update((current) => ({
                  ...current,
                  defaultWindow: {
                    ...current.defaultWindow,
                    start: event.target.value,
                  },
                }))
              }
            />
          </div>
          <div>
            <label
              htmlFor="default-window-end"
              className="mb-1 block text-xs font-medium text-muted-foreground"
            >
              Default window end
            </label>
            <Input
              id="default-window-end"
              type="time"
              step={900}
              value={form.defaultWindow?.end ?? ""}
              onChange={(event) =>
                update((current) => ({
                  ...current,
                  defaultWindow: {
                    ...current.defaultWindow,
                    end: event.target.value,
                  },
                }))
              }
            />
          </div>
        </div>
      </div>

      <h2 className="mt-5 text-sm font-semibold">Working hours</h2>
      <div className="mt-2 overflow-x-auto rounded-xl border bg-card">
        <table className="w-full min-w-[36rem] text-sm">
          <thead>
            <tr className="border-b bg-muted/40 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase">
              <th className="px-4 py-2">Day</th>
              <th className="px-4 py-2">Closed</th>
              <th className="px-4 py-2">Start</th>
              <th className="px-4 py-2">End</th>
            </tr>
          </thead>
          <tbody>
            {DAYS.map((day) => {
              const entry = form.workingHours?.[day] ?? {
                start: "",
                end: "",
                closed: false,
              };
              return (
                <tr key={day} className="border-b last:border-b-0">
                  <td className="px-4 py-2 font-medium">
                    {DAY_LABELS[day]}
                  </td>
                  <td className="px-4 py-2">
                    <input
                      type="checkbox"
                      aria-label={`${DAY_LABELS[day]} closed`}
                      checked={entry.closed === true}
                      onChange={(event) =>
                        updateDay(day, { closed: event.target.checked })
                      }
                      className="size-4 accent-primary"
                    />
                  </td>
                  <td className="px-4 py-2">
                    <Input
                      type="time"
                      step={900}
                      aria-label={`${DAY_LABELS[day]} start`}
                      value={entry.start ?? ""}
                      disabled={entry.closed === true}
                      onChange={(event) =>
                        updateDay(day, { start: event.target.value })
                      }
                      className="w-32"
                    />
                  </td>
                  <td className="px-4 py-2">
                    <Input
                      type="time"
                      step={900}
                      aria-label={`${DAY_LABELS[day]} end`}
                      value={entry.end ?? ""}
                      disabled={entry.closed === true}
                      onChange={(event) =>
                        updateDay(day, { end: event.target.value })
                      }
                      className="w-32"
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {formError ? (
        <p
          role="alert"
          className="mt-3 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
        >
          {formError}
        </p>
      ) : null}

      <p className="mt-2 text-xs text-muted-foreground">
        {dirty ? "Unsaved changes." : "All changes saved."}
      </p>
    </div>
  );
}
