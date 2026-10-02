import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Loader2,
  Search,
} from "lucide-react";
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
import { useSettings } from "@/hooks/useSettings";
import { businessToday, formatDateLabel } from "@/lib/dates";
import { explainSteps, formatMinutes, kpassId, totalMinutes } from "@/lib/kpass";

export function FindSchedulePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { success, error: showError } = useToast();
  const settingsQuery = useSettings();

  const [date, setDate] = useState(null);
  const [kpassIdSelection, setKpassIdSelection] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [selected, setSelected] = useState(null);
  const [expanded, setExpanded] = useState({});
  const [bookingError, setBookingError] = useState(null);

  const today = businessToday(settingsQuery.data?.timezone);
  const effectiveDate = date ?? today;

  const kpassesQuery = useQuery({
    queryKey: ["kpasses"],
    queryFn: async () => {
      const res = await api.get("/kpasses");
      return res.data.data.kpasses;
    },
  });

  const searchQuery = useQuery({
    queryKey: ["slot-search", { date: effectiveDate, kpassId: kpassIdSelection }],
    enabled: submitted && Boolean(kpassIdSelection),
    queryFn: async () => {
      const res = await api.post("/schedules/search", {
        kpassId: kpassIdSelection,
        date: effectiveDate,
      });
      return res.data.data;
    },
  });

  const booking = useMutation({
    mutationFn: async () => {
      const res = await api.post("/schedules", {
        kpassId: kpassIdSelection,
        date: effectiveDate,
        startTime: selected.startTime,
      });
      return res.data.data.schedule;
    },
    onSuccess: (schedule) => {
      success("Schedule booked.");
      navigate("/patient/schedules", {
        state: { highlightId: schedule.id },
      });
    },
    onError: (err) => {
      const message = errorMessage(err);
      setBookingError(message);
      showError(err);
      setSelected(null);
      queryClient.invalidateQueries({ queryKey: ["slot-search"] });
    },
  });

  const selectedKpass = (kpassesQuery.data ?? []).find(
    (kpass) => kpassId(kpass) === kpassIdSelection
  );
  const slots = searchQuery.data?.slots ?? [];

  function handleSearch() {
    setSubmitted(true);
    setSelected(null);
    setBookingError(null);
  }

  function handleDateChange(value) {
    if (!value) return;
    setDate(value);
    setSubmitted(false);
    setSelected(null);
    setBookingError(null);
    setExpanded({});
  }

  function handleKpassChange(value) {
    setKpassIdSelection(value);
    setSubmitted(false);
    setSelected(null);
    setBookingError(null);
    setExpanded({});
  }

  const steps13 = (
    <div className="grid gap-4 md:grid-cols-3">
      <div className="rounded-xl border bg-card p-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <CalendarDays className="size-4" /> 1 · Select date
        </div>
        <div className="mt-3">
          <Input
            type="date"
            aria-label="Select date"
            value={effectiveDate}
            onChange={(event) => handleDateChange(event.target.value)}
          />
          <p className="mt-2 text-xs text-muted-foreground">
            {formatDateLabel(effectiveDate)}
          </p>
        </div>
      </div>

      <div className="rounded-xl border bg-card p-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <ClipboardList className="size-4" /> 2 · Select KPass
        </div>
        <div className="mt-3">
          {kpassesQuery.isLoading ? (
            <Skeleton className="h-8 w-full" />
          ) : (
            <Select
              aria-label="Select KPass"
              value={kpassIdSelection}
              onChange={(event) => handleKpassChange(event.target.value)}
            >
              <option value="">Select a KPass…</option>
              {(kpassesQuery.data ?? []).map((kpass) => (
                <option key={kpassId(kpass)} value={kpassId(kpass)}>
                  {kpass.name}
                </option>
              ))}
            </Select>
          )}
          {selectedKpass ? (
            <p className="mt-2 text-xs text-muted-foreground">
              {selectedKpass.steps?.length ?? 0} steps ·{" "}
              {formatMinutes(totalMinutes(selectedKpass.steps))}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col justify-between rounded-xl border bg-card p-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Search className="size-4" /> 3 · Find slots
        </div>
        <Button
          className="mt-3 w-full"
          onClick={handleSearch}
          disabled={!kpassIdSelection || settingsQuery.isLoading}
        >
          <Search /> Find Available Slots
        </Button>
      </div>
    </div>
  );

  let results = null;

  if (submitted && kpassIdSelection) {
    if (searchQuery.isLoading) {
      results = (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      );
    } else if (searchQuery.isError) {
      results = (
        <div className="mt-4">
          <ErrorState
            message={errorMessage(searchQuery.error)}
            onRetry={() => searchQuery.refetch()}
          />
        </div>
      );
    } else if (slots.length === 0) {
      results = (
        <div className="mt-4">
          <EmptyState
            title="No available slots"
            description="No open slots matched this date and KPass. Try another date or pathway."
          />
        </div>
      );
    } else {
      results = (
        <div className="mt-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">
              Available schedules · {slots.length} slot
              {slots.length === 1 ? "" : "s"}
            </h2>
            <Button
              variant="outline"
              size="sm"
              onClick={() => searchQuery.refetch()}
              disabled={searchQuery.isFetching}
            >
              {searchQuery.isFetching ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Search />
              )}
              Refresh
            </Button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {slots.map((slot) => {
              const isSelected = selected?.startTime === slot.startTime;
              const isExpanded = Boolean(expanded[slot.startTime]);
              return (
                <div
                  key={slot.startTime}
                  className={
                    isSelected
                      ? "rounded-xl border-2 border-primary bg-primary/5"
                      : "rounded-xl border bg-card"
                  }
                >
                  <div className="flex items-start justify-between gap-2 p-3">
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        setBookingError(null);
                        setSelected(slot);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="flex items-center gap-2 font-mono text-sm font-semibold">
                        {isSelected ? (
                          <Check className="size-4 text-primary" />
                        ) : null}
                        {slot.startTime} → {slot.endTime}
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {formatMinutes(slot.durationMinutes)}
                      </span>
                    </button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={
                        isExpanded
                          ? `Hide explanation for ${slot.startTime}`
                          : `Explain ${slot.startTime}`
                      }
                      aria-expanded={isExpanded}
                      onClick={() =>
                        setExpanded((current) => ({
                          ...current,
                          [slot.startTime]: !current[slot.startTime],
                        }))
                      }
                    >
                      {isExpanded ? <ChevronUp /> : <ChevronDown />}
                    </Button>
                  </div>

                  {isExpanded ? (
                    <ul className="border-t px-3 py-2 text-xs">
                      {selectedKpass ? (
                        explainSteps(selectedKpass.steps, slot.startTime).map(
                          (step, index) => (
                            <li
                              key={`${step.startTime}-${index}`}
                              className="flex items-center justify-between gap-2 py-0.5"
                            >
                              <span className="font-medium">{step.label}</span>
                              <span className="flex items-center gap-1 font-mono text-muted-foreground">
                                <Check className="size-3 text-emerald-600" />
                                {step.startTime}–{step.endTime}
                              </span>
                            </li>
                          )
                        )
                      ) : (
                        <li className="text-muted-foreground">
                          KPass details unavailable.
                        </li>
                      )}
                    </ul>
                  ) : null}
                </div>
              );
            })}
          </div>

          {selected ? (
            <div className="mt-4 rounded-xl border bg-card p-4">
              <h3 className="text-sm font-semibold">Confirm your booking</h3>
              <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <dt className="text-xs text-muted-foreground">Date</dt>
                  <dd className="font-medium">
                    {formatDateLabel(effectiveDate)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">KPass</dt>
                  <dd className="font-medium">
                    {selectedKpass?.name ?? "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Start</dt>
                  <dd className="font-mono font-medium">
                    {selected.startTime}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">End</dt>
                  <dd className="font-mono font-medium">{selected.endTime}</dd>
                </div>
              </dl>
              <p className="mt-2 text-xs text-muted-foreground">
                Duration {formatMinutes(selected.durationMinutes)} ·{" "}
                {selected.durationMinutes / 15} slots
              </p>

              {bookingError ? (
                <p
                  role="alert"
                  className="mt-3 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
                >
                  {bookingError}
                </p>
              ) : null}

              <div className="mt-3 flex justify-end">
                <Button
                  onClick={() => booking.mutate()}
                  disabled={booking.isPending}
                >
                  {booking.isPending ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <Check />
                  )}
                  Confirm booking
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      );
    }
  }

  return (
    <div>
      <PageHeader
        title="Find a schedule"
        description="Pick a date and pathway, then choose one of the available slots. The server re-checks availability before booking."
      />
      {steps13}
      {results}
    </div>
  );
}
