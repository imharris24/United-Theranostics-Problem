import { Fragment } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import { PageHeader } from "@/components/states";
import { formatMinutes, stepLabel, totalMinutes } from "@/lib/kpass";

const EXAMPLE_STEPS = [
  { type: "SERVICE", resourceType: "DOCTOR", durationMinutes: 45 },
  { type: "SERVICE", resourceType: "NMT", durationMinutes: 30 },
  { type: "GAP", durationMinutes: 30 },
  { type: "GAP", durationMinutes: 30 },
  { type: "SERVICE", resourceType: "SCAN", durationMinutes: 30 },
  { type: "SERVICE", resourceType: "SCAN", durationMinutes: 30 },
  { type: "SERVICE", resourceType: "DOCTOR", durationMinutes: 30 },
];

const EXAMPLE_AVAILABILITY = [
  { time: "09:00", values: [0, 1, 1, 0] },
  { time: "09:15", values: [0, 1, 1, 0] },
  { time: "09:30", values: [0, 1, 1, 0] },
  { time: "09:45", values: [1, 0, 1, 0] },
  { time: "10:00", values: [1, 0, 1, 0] },
  { time: "10:15", values: [1, 1, 1, 1] },
  { time: "10:30", values: [1, 1, 1, 1] },
  { time: "10:45", values: [1, 1, 1, 1] },
  { time: "11:00", values: [1, 1, 1, 1] },
  { time: "11:15", values: [1, 1, 0, 0] },
  { time: "11:30", values: [1, 1, 0, 0] },
  { time: "11:45", values: [1, 1, 0, 0] },
  { time: "12:00", values: [1, 1, 0, 0] },
  { time: "12:15", values: [0, 1, 1, 0] },
  { time: "12:30", values: [0, 1, 1, 0] },
];

const AVAILABILITY_COLUMNS = ["Doctor", "NMT", "Scan", "Patient"];

function binaryCell(value) {
  if (value === 0) {
    return (
      <td className="bg-emerald-50 px-3 py-1.5 text-center font-mono font-semibold text-emerald-700">
        0
      </td>
    );
  }
  return (
    <td className="bg-rose-50 px-3 py-1.5 text-center font-mono font-semibold text-rose-700">
      1
    </td>
  );
}

export function OverviewPage() {
  const kpassesQuery = useQuery({
    queryKey: ["kpasses"],
    queryFn: async () => {
      const res = await api.get("/kpasses");
      return res.data.data.kpasses;
    },
  });

  const kpass = (kpassesQuery.data ?? []).find((entry) => entry.isActive);
  const steps = kpass?.steps?.length ? kpass.steps : EXAMPLE_STEPS;
  const total = totalMinutes(steps);

  return (
    <div>
      <PageHeader
        title="Overview"
        description="The scheduling problem this application solves, explained in two tables."
      />

      <div className="space-y-4">
        <div className="rounded-xl border bg-card p-4">
          <h2 className="mb-2 text-sm font-semibold">The problem</h2>
          <div className="space-y-3 text-sm leading-6 text-muted-foreground">
            <p>
              Scheduling is currently done by hand in Excel. A patient visit is
              a <span className="font-medium text-foreground">KPass</span>: a
              fixed sequence of steps — for example{" "}
              <span className="font-mono text-xs">
                Doctor → NMT → Gap → Gap → Scan → Scan → Doctor
              </span>{" "}
              — that must happen in exactly that order on a single day. The
              sequence can never be reordered.
            </p>
            <p>
              The day is a 15-minute grid. Every resource and the patient has
              one value per slot:{" "}
              <span className="bg-emerald-50 px-1 font-mono font-semibold text-emerald-700">
                0 = available
              </span>{" "}
              and{" "}
              <span className="bg-rose-50 px-1 font-mono font-semibold text-rose-700">
                1 = unavailable
              </span>
              . The scheduler tries every possible start time and keeps only
              the ones where the entire sequence fits with a{" "}
              <span className="font-mono font-semibold">0</span> in every
              required cell. During gaps nobody is required, so a{" "}
              <span className="font-mono font-semibold">1</span> there is fine.
            </p>
          </div>
        </div>

        <div className="rounded-xl border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
            <h2 className="text-sm font-semibold">
              Availability example (0 = available, 1 = unavailable)
            </h2>
            <div className="flex items-center gap-3 text-xs">
              <span className="bg-emerald-50 px-1.5 py-0.5 font-mono font-semibold text-emerald-700">
                0 available
              </span>
              <span className="bg-rose-50 px-1.5 py-0.5 font-mono font-semibold text-rose-700">
                1 unavailable
              </span>
            </div>
          </div>
          <div className="overflow-x-auto p-4">
            <table className="w-full min-w-[32rem] text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  <th className="px-3 py-2">Time</th>
                  {AVAILABILITY_COLUMNS.map((column) => (
                    <th key={column} className="px-3 py-2 text-center">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {EXAMPLE_AVAILABILITY.map((row) => (
                  <tr key={row.time} className="border-b last:border-b-0">
                    <td className="px-3 py-1.5 font-mono text-xs text-muted-foreground">
                      {row.time}
                    </td>
                    {row.values.map((value, index) => (
                      <Fragment key={AVAILABILITY_COLUMNS[index]}>
                        {binaryCell(value)}
                      </Fragment>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-xs leading-5 text-muted-foreground">
              Example: the KPass below fits starting at 09:00 — Doctor, NMT,
              Scan and the patient are all 0 for every step that needs them. A
              start at 09:15 would fail because Doctor and NMT are busy (1)
              then. The patient is 1 during the gaps (10:15–11:15), which is
              allowed because gaps do not require the patient.
            </p>
          </div>
        </div>

        <div className="rounded-xl border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
            <h2 className="text-sm font-semibold">KPass</h2>
            {kpass?.name ? (
              <span className="text-xs text-muted-foreground">{kpass.name}</span>
            ) : null}
          </div>
          <div className="overflow-x-auto p-4">
            <table className="w-full min-w-[28rem] text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  <th className="px-3 py-2">Step</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2 text-right">Duration</th>
                </tr>
              </thead>
              <tbody>
                {steps.map((step, index) => (
                  <tr key={index} className="border-b">
                    <td className="px-3 py-1.5 font-mono text-muted-foreground">
                      {index + 1}
                    </td>
                    <td className="px-3 py-1.5 font-medium">
                      {stepLabel(step)}
                    </td>
                    <td className="px-3 py-1.5 text-right text-muted-foreground">
                      {step.durationMinutes} min
                    </td>
                  </tr>
                ))}
                <tr className="font-medium">
                  <td className="px-3 py-1.5" />
                  <td className="px-3 py-1.5">Total</td>
                  <td className="px-3 py-1.5 text-right">
                    {formatMinutes(total)}
                  </td>
                </tr>
              </tbody>
            </table>
            <p className="mt-3 text-xs leading-5 text-muted-foreground">
              The order is critical: the scheduler searches the day's
              15-minute grid for start times where this whole sequence fits.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
