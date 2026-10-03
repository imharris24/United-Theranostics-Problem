import { addMinutes } from "@/lib/time";

export const STEP_TYPE_OPTIONS = [
  { value: "SERVICE", label: "Service" },
  { value: "GAP", label: "Gap" },
];

export const RESOURCE_TYPE_OPTIONS = [
  { value: "DOCTOR", label: "Doctor" },
  { value: "NMT", label: "NMT" },
  { value: "SCAN", label: "Scan" },
];

export const DURATION_OPTIONS = Array.from({ length: 12 }, (_, i) => (i + 1) * 15);

export function totalMinutes(steps) {
  return (steps ?? []).reduce(
    (total, step) => total + Number(step?.durationMinutes ?? 0),
    0
  );
}

export function formatMinutes(total) {
  if (!total) return "0 min";
  if (total < 60) return `${total} min`;
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  const hoursLabel = `${hours}h`;
  const minutesLabel = minutes ? ` ${minutes}m` : "";
  return `${total} min / ${hoursLabel}${minutesLabel}`;
}

export function stepLabel(step) {
  if (step?.type === "GAP") return "Gap";
  return (
    RESOURCE_TYPE_OPTIONS.find((r) => r.value === step?.resourceType)?.label ??
    "Service"
  );
}

export function stepFlow(steps) {
  return (steps ?? [])
    .map(
      (step) => `${stepLabel(step)} (${Number(step?.durationMinutes ?? 0)}m)`
    )
    .join(" → ");
}

export function slotLabels(steps) {
  const labels = [];
  for (const step of steps ?? []) {
    const slots = Math.max(
      1,
      Math.ceil(Number(step?.durationMinutes ?? 0) / 15)
    );
    const label = stepLabel(step);
    for (let i = 0; i < slots; i += 1) labels.push(label);
  }
  return labels;
}

export function kpassId(kpass) {
  return kpass?.id ?? kpass?._id;
}

export function explainSteps(steps, startTime) {
  let cursor = startTime;
  return (steps ?? []).map((step) => {
    const rangeStart = cursor;
    cursor = addMinutes(cursor, Number(step.durationMinutes ?? 0));
    return {
      label: stepLabel(step),
      startTime: rangeStart,
      endTime: cursor,
    };
  });
}

export function toStepPayload(step) {
  const payload = {
    type: step.type,
    durationMinutes: Number(step.durationMinutes),
    requiresPatient: step.type === "SERVICE",
  };
  if (step.type === "SERVICE" && step.resourceType) {
    payload.resourceType = step.resourceType;
  }
  return payload;
}
