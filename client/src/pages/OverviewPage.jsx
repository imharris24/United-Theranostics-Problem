import { Fragment } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import { PageHeader } from "@/components/states";
import {
  explainSteps,
  formatMinutes,
  stepLabel,
  totalMinutes,
} from "@/lib/kpass";
import { SLOT_MINUTES, toMinutes, toTime } from "@/lib/time";

const EXAMPLE_STEPS = [
  { type: "SERVICE", resourceType: "DOCTOR", durationMinutes: 45 },
  { type: "SERVICE", resourceType: "NMT", durationMinutes: 30 },
  { type: "GAP", durationMinutes: 30 },
  { type: "GAP", durationMinutes: 30 },
  { type: "SERVICE", resourceType: "SCAN", durationMinutes: 30 },
  { type: "SERVICE", resourceType: "SCAN", durationMinutes: 30 },
  { type: "SERVICE", resourceType: "DOCTOR", durationMinutes: 30 },
];

const EXAMPLE_DAY = { start: "09:00", end: "13:00" };

const EXAMPLE_AVAILABILITY = [
  { time: "09:00", values: [0, 1, 0, 0, 0] },
  { time: "09:15", values: [0, 1, 0, 0, 0] },
  { time: "09:30", values: [0, 1, 0, 0, 0] },
  { time: "09:45", values: [1, 0, 1, 0, 0] },
  { time: "10:00", values: [1, 0, 1, 0, 0] },
  { time: "10:15", values: [1, 1, 1, 1, 0] },
  { time: "10:30", values: [1, 1, 1, 1, 0] },
  { time: "10:45", values: [1, 1, 1, 1, 0] },
  { time: "11:00", values: [1, 1, 1, 1, 0] },
  { time: "11:15", values: [1, 0, 0, 0, 0] },
  { time: "11:30", values: [1, 0, 0, 0, 0] },
  { time: "11:45", values: [1, 0, 0, 0, 0] },
  { time: "12:00", values: [1, 0, 0, 0, 0] },
  { time: "12:15", values: [0, 1, 1, 0, 0] },
  { time: "12:30", values: [0, 1, 1, 0, 0] },
  { time: "12:45", values: [1, 1, 1, 0, 0] },
];

const AVAILABILITY_COLUMNS = ["Doctor", "NMT", "Scan", "Patient", "Gap"];

const RESOURCE_COLUMN = { DOCTOR: 0, NMT: 1, SCAN: 2 };
const PATIENT_COLUMN = 3;
const GAP_COLUMN = 4;

function binaryCell(value, isSolution) {
  const ring = isSolution ? " ring-2 ring-inset ring-emerald-600" : "";
  if (value === 0) {
    return (
      <td
        className={`px-3 py-1.5 text-center font-mono font-semibold text-emerald-700 ${isSolution ? "bg-emerald-100" : "bg-emerald-50"}${ring}`}
      >
        0
      </td>
    );
  }
  return (
    <td
      className={`px-3 py-1.5 text-center font-mono font-semibold text-rose-700 ${isSolution ? "bg-rose-100" : "bg-rose-50"}${ring}`}
    >
      1
    </td>
  );
}

// How the solution is found (a compact version of the real scheduler):
// 1. evaluateDay walks every start time on the 15-minute grid inside the day
//    window (09:00 -> 13:00). A start whose end (start + total KPass minutes)
//    would pass the day end is rejected up front as a window failure
//    (e.g. 09:30 + 225 min = 13:15 > 13:00, so "09:30 and later" fail).
// 2. Each remaining start is expanded by explainSteps into contiguous step
//    segments (segments tile back to back, gaps included) and findFirstFailure
//    walks every segment slot by slot in 15-minute steps:
//      - GAP segments need nobody, so they always pass (a 1 anywhere is fine);
//      - SERVICE segments need their resource column AND the Patient column
//        to show 0 in that time row — the first 1 found fails the start with
//        a reason like "Doctor unavailable at 09:45".
// 3. Starts with no failure collect into valid; valid[0] (the earliest one) is
//    the solution shown at the bottom. The rings in the availability table
//    mark exactly the cells that walk touches for that winning start:
//    resource + Patient for every service slot, Gap column for every gap slot.
function findFirstFailure(steps, start, rowByTime) {
  for (const [index, segment] of explainSteps(steps, start).entries()) {
    const step = steps[index];
    if (step.type === "GAP") continue;
    const required = [
      { column: RESOURCE_COLUMN[step.resourceType], label: stepLabel(step) },
      { column: PATIENT_COLUMN, label: "Patient" },
    ];
    let cursor = toMinutes(segment.startTime);
    const end = toMinutes(segment.endTime);
    while (cursor < end) {
      const time = toTime(cursor);
      const values = rowByTime.get(time);
      if (!values) return `No availability data at ${time}`;
      for (const entry of required) {
        if (values[entry.column] !== 0) {
          return `${entry.label} unavailable at ${time}`;
        }
      }
      cursor += SLOT_MINUTES;
    }
  }
  return null;
}

function evaluateDay(steps, rows, day) {
  const rowByTime = new Map(rows.map((row) => [row.time, row.values]));
  const total = totalMinutes(steps);
  const dayStart = toMinutes(day.start);
  const dayEnd = toMinutes(day.end);
  const valid = [];
  const cellsRejected = [];
  const windowRejected = [];
  for (
    let start = dayStart;
    start + SLOT_MINUTES <= dayEnd;
    start += SLOT_MINUTES
  ) {
    const time = toTime(start);
    if (start + total > dayEnd) {
      windowRejected.push(time);
      continue;
    }
    const failure = findFirstFailure(steps, time, rowByTime);
    if (failure) cellsRejected.push({ time, reason: failure });
    else valid.push(time);
  }
  return { valid, cellsRejected, windowRejected };
}

export function OverviewPage() {
  const kpassesQuery = useQuery({
    queryKey: ["kpasses"],
    queryFn: async () => {
      const res = await api.get("/kpasses");
      return res.data.data.kpasses;
    },
  });

  const kpass = (kpassesQuery.data ?? [])[0];
  const steps = kpass?.steps?.length ? kpass.steps : EXAMPLE_STEPS;
  const total = totalMinutes(steps);

  const { valid, cellsRejected, windowRejected } = evaluateDay(
    steps,
    EXAMPLE_AVAILABILITY,
    EXAMPLE_DAY
  );
  const solution = valid[0] ?? null;
  const solutionSegments = solution ? explainSteps(steps, solution) : [];
  const solutionEnd = solutionSegments.at(-1)?.endTime ?? null;

  const solutionCells = new Set();
  if (solution) {
    for (const [index, segment] of solutionSegments.entries()) {
      const step = steps[index];
      let cursor = toMinutes(segment.startTime);
      const end = toMinutes(segment.endTime);
      while (cursor < end) {
        const time = toTime(cursor);
        if (step.type === "GAP") {
          solutionCells.add(`${time}:${GAP_COLUMN}`);
        } else {
          solutionCells.add(`${time}:${RESOURCE_COLUMN[step.resourceType]}`);
          solutionCells.add(`${time}:${PATIENT_COLUMN}`);
        }
        cursor += SLOT_MINUTES;
      }
    }
  }

  return (
    <div>
      <PageHeader
        title="Overview"
        description="The scheduling problem: an availability table, a KPass, and the worked solution."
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
              The two tables below are the full input: the KPass, and every
              availability value for an example day that runs{" "}
              <span className="font-mono text-xs">09:00 – 13:00</span>, where{" "}
              <span className="bg-emerald-50 px-1 font-mono font-semibold text-emerald-700">
                0 = available
              </span>{" "}
              and{" "}
              <span className="bg-rose-50 px-1 font-mono font-semibold text-rose-700">
                1 = unavailable
              </span>
              . The problem: find every start time on the 15-minute grid where
              the whole pathway finishes by 13:00 and every cell it needs shows{" "}
              <span className="font-mono font-semibold">0</span> — service
              steps need their resource <em>and</em> the patient, while gaps
              need nobody (the Gap column is always 0, and a 1 in the patient
              column during a gap is fine). The worked solution is at the
              bottom.
            </p>
          </div>
        </div>

        <div className="rounded-xl border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
            <h2 className="text-sm font-semibold">
              KPass — the fixed sequence
            </h2>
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

        <div className="rounded-xl border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
            <h2 className="text-sm font-semibold">
              Availability for the example day (0 = available, 1 = unavailable)
            </h2>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="bg-emerald-50 px-1.5 py-0.5 font-mono font-semibold text-emerald-700">
                0 available
              </span>
              <span className="bg-rose-50 px-1.5 py-0.5 font-mono font-semibold text-rose-700">
                1 unavailable
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-3 rounded-sm bg-emerald-100 ring-2 ring-inset ring-emerald-600" />
                Solution cells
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
                {EXAMPLE_AVAILABILITY.map((row) => {
                  const rowSolution = row.values.some((_, index) =>
                    solutionCells.has(`${row.time}:${index}`)
                  );
                  return (
                    <tr key={row.time} className="border-b last:border-b-0">
                      <td
                        className={`px-3 py-1.5 font-mono text-xs ${
                          rowSolution
                            ? "font-semibold text-emerald-700"
                            : "text-muted-foreground"
                        }`}
                      >
                        {row.time}
                      </td>
                      {row.values.map((value, index) => (
                        <Fragment key={AVAILABILITY_COLUMNS[index]}>
                          {binaryCell(
                            value,
                            solutionCells.has(`${row.time}:${index}`)
                          )}
                        </Fragment>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="mt-3 text-xs leading-5 text-muted-foreground">
              The whole example day, 09:00–13:00, in 15-minute slots. Ringed
              cells are exactly the ones the solution below occupies — service
              steps check their resource and the patient, and the Gap column
              marks its rests, where nobody is required. Other green 0s are
              available at times it doesn't need.
            </p>
          </div>
        </div>

        <div className="rounded-xl border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
            <h2 className="text-sm font-semibold">The solution</h2>
            <span className="text-xs text-muted-foreground">
              {EXAMPLE_DAY.start} – {EXAMPLE_DAY.end} · {formatMinutes(total)}
            </span>
          </div>
          <div className="space-y-4 p-4">
            {solution ? (
              <Fragment>
                <p className="text-sm leading-6">
                  <span className="font-medium text-foreground">
                    Start at {solution}.
                  </span>{" "}
                  The pathway runs {solution}–{solutionEnd} and every cell it
                  needs is 0.{" "}
                  {valid.length === 1
                    ? "It is the only start time that works."
                    : `${valid.length} start times work — this is the earliest.`}
                </p>

                <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono">
                  {solutionSegments.map((segment, index) => (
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

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[36rem] text-sm">
                    <thead>
                      <tr className="border-b bg-muted/40 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        <th className="px-3 py-2">Step</th>
                        <th className="px-3 py-2">Time</th>
                        <th className="px-3 py-2">Requirement</th>
                        <th className="px-3 py-2">Result</th>
                      </tr>
                    </thead>
                    <tbody>
                      {solutionSegments.map((segment, index) => {
                        const isGap = steps[index].type === "GAP";
                        return (
                          <tr key={index} className="border-b">
                            <td className="px-3 py-1.5 font-medium">
                              {index + 1}. {segment.label}
                            </td>
                            <td className="px-3 py-1.5 font-mono text-xs">
                              {segment.startTime}–{segment.endTime}
                            </td>
                            <td className="px-3 py-1.5 text-muted-foreground">
                              {isGap
                                ? "nobody required"
                                : `${segment.label} + Patient = 0`}
                            </td>
                            <td className="px-3 py-1.5">
                              <span className="font-medium text-emerald-700">
                                ✓ {isGap ? "patient may be 1" : "all cells 0"}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                      <tr className="border-t font-medium">
                        <td className="px-3 py-1.5">Total</td>
                        <td className="px-3 py-1.5 font-mono text-xs">
                          {solution} – {solutionEnd}
                        </td>
                        <td className="px-3 py-1.5 text-muted-foreground">
                          {formatMinutes(total)}
                        </td>
                        <td className="px-3 py-1.5 text-muted-foreground">
                          ends by {EXAMPLE_DAY.end}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {cellsRejected.length > 0 || windowRejected.length > 0 ? (
                  <div>
                    <p className="text-sm font-medium">
                      Why the other starts fail
                    </p>
                    <ul className="mt-1 space-y-1 font-mono text-xs text-muted-foreground">
                      {cellsRejected.map((item) => (
                        <li key={item.time}>
                          {item.time} → ✕ {item.reason}
                        </li>
                      ))}
                      {windowRejected.length > 0 ? (
                        <li>
                          {windowRejected[0]} and later → ✕ would end after{" "}
                          {EXAMPLE_DAY.end}
                        </li>
                      ) : null}
                    </ul>
                  </div>
                ) : null}

                <p className="text-xs leading-5 text-muted-foreground">
                  The scheduler repeats exactly this check for every start
                  time in the working window and returns only the starts that
                  pass — on this example day, that is {solution}.
                </p>
              </Fragment>
            ) : (
              <p className="text-sm text-muted-foreground">
                No start time on this day fits the KPass — the pathway is
                longer than the example day.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
