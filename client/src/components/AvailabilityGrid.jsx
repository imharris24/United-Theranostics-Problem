import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronLeft, ChevronRight, Loader2, Save, X } from "lucide-react";
import { api, errorMessage } from "@/api/client";
import { useToast } from "@/components/useToast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { addDays, formatDateLabel } from "@/lib/dates";
import { cn } from "cn";

function isDirty(draft, saved) {
  if (!draft || !saved) return false;
  if (draft.length !== saved.length) return true;
  return draft.some(
    (slot, index) => slot.available !== saved[index]?.available
  );
}

export function AvailabilityGrid({ date, onDateChange, userId, canEdit = true }) {
  const queryClient = useQueryClient();
  const { success, error: showError } = useToast();

  const basePath = userId ? `/availability/${userId}` : "/availability";
  const queryKey = ["availability", userId ?? "self", date];

  const query = useQuery({
    queryKey,
    queryFn: async () => {
      const res = await api.get(basePath, { params: { date } });
      return res.data.data;
    },
  });

  const saved = query.data?.slots ?? null;
  const savedKey = saved
    ? saved.map((slot) => `${slot.time}:${slot.available}`).join(",")
    : "";
  const stateKey = `${userId ?? "self"}|${date}|${savedKey}`;
  const [editState, setEditState] = useState(null);

  const draft = editState && editState.key === stateKey ? editState.slots : saved;
  const dirty = Boolean(
    editState && editState.key === stateKey && saved && isDirty(editState.slots, saved)
  );

  const paintRef = useRef(false);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!dragging) return undefined;
    const stop = () => setDragging(false);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    return () => {
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
  }, [dragging]);

  const save = useMutation({
    mutationFn: async () => {
      const payload = { date, slots: draft };
      if (userId) payload.userId = userId;
      const res = await api.put("/availability", payload);
      return res.data.data;
    },
    onSuccess: () => {
      success(`Availability saved for ${formatDateLabel(date)}.`);
      queryClient.invalidateQueries({ queryKey: ["availability"] });
    },
    onError: (err) => showError(err),
  });

  function applySlots(next) {
    setEditState({ key: stateKey, slots: next });
  }

  function setSlot(index, value) {
    applySlots(
      draft.map((slot, i) => (i === index ? { ...slot, available: value } : slot))
    );
  }

  function handlePointerDown(index, event) {
    if (!canEdit || !draft) return;
    event.preventDefault();
    const value = !draft[index].available;
    paintRef.current = value;
    setDragging(true);
    setSlot(index, value);
  }

  function handlePointerEnter(index) {
    if (!dragging || !canEdit || !draft) return;
    if (draft[index].available !== paintRef.current) {
      setSlot(index, paintRef.current);
    }
  }

  function handleClick(index, event) {
    if (event.detail !== 0 || !canEdit || !draft) return;
    setSlot(index, !draft[index].available);
  }

  if (query.isLoading) return <LoadingState label="Loading availability..." />;
  if (query.isError) {
    return (
      <ErrorState
        message={errorMessage(query.error)}
        onRetry={() => query.refetch()}
      />
    );
  }

  const closed = !query.data?.window;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Previous day"
            onClick={() => onDateChange(addDays(date, -1))}
          >
            <ChevronLeft />
          </Button>
          <input
            type="date"
            aria-label="Select date"
            value={date}
            onChange={(event) => {
              if (event.target.value) onDateChange(event.target.value);
            }}
            className="h-7 rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Next day"
            onClick={() => onDateChange(addDays(date, 1))}
          >
            <ChevronRight />
          </Button>
        </div>
        <p className="text-sm font-medium">{formatDateLabel(date)}</p>
        {query.data?.window ? (
          <span className="text-xs text-muted-foreground">
            {query.data.window.start} – {query.data.window.end}
          </span>
        ) : null}
      </div>

      {closed ? (
        <EmptyState
          title="Closed on this date"
          description="Working hours are not configured for this date, so there are no slots to edit."
        />
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!canEdit || !draft}
              onClick={() =>
                applySlots(draft.map((slot) => ({ ...slot, available: true })))
              }
            >
              <Check /> Select all
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!canEdit || !draft}
              onClick={() =>
                applySlots(draft.map((slot) => ({ ...slot, available: false })))
              }
            >
              <X /> Clear all
            </Button>

            <div className="ml-auto flex items-center gap-2">
              {dirty ? <Badge variant="secondary">Unsaved changes</Badge> : null}
              <Button
                variant="outline"
                size="sm"
                disabled={!dirty || save.isPending}
                onClick={() => setEditState(null)}
              >
                Discard
              </Button>
              <Button
                size="sm"
                disabled={!dirty || !canEdit}
                onClick={() => save.mutate()}
              >
                {save.isPending ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <Save />
                )}
                Save changes
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border bg-card">
            <div className="min-w-[22rem]">
              <div className="grid grid-cols-[5rem_1fr] gap-2 border-b bg-muted/40 px-3 py-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                <span>Time</span>
                <span>Availability</span>
              </div>

              {(draft ?? []).map((slot, index) => (
                <div
                  key={slot.time}
                  className="grid grid-cols-[5rem_1fr] items-center gap-2 border-b px-3 py-1.5 last:border-b-0"
                >
                  <span className="font-mono text-sm tabular-nums">
                    {slot.time}
                  </span>
                  <button
                    type="button"
                    aria-label={`${slot.time}: ${slot.available ? "Available" : "Unavailable"}`}
                    aria-pressed={slot.available}
                    disabled={!canEdit}
                    onPointerDown={(event) => handlePointerDown(index, event)}
                    onPointerEnter={() => handlePointerEnter(index)}
                    onClick={(event) => handleClick(index, event)}
                    onDragStart={(event) => event.preventDefault()}
                    className={cn(
                      "flex h-8 w-full items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors",
                      slot.available
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-border bg-muted text-muted-foreground",
                      canEdit &&
                        "cursor-pointer hover:ring-2 hover:ring-ring/40"
                    )}
                  >
                    {slot.available ? (
                      <Check className="size-3.5" />
                    ) : (
                      <X className="size-3.5" />
                    )}
                    {slot.available ? "Available" : "Unavailable"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
