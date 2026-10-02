import { SLOT_MINUTES, toMinutes, toTime } from "../../utils/time.js";

function addBusyRange(set, startTime, endTime) {
  const start = toMinutes(startTime);
  const end = toMinutes(endTime);

  for (let cursor = start; cursor < end; cursor += SLOT_MINUTES) {
    set.add(cursor);
  }
}

function buildBusyMap(existingSchedules) {
  const busy = {};

  for (const schedule of existingSchedules) {
    if (schedule.status === "CANCELLED") continue;

    for (const step of schedule.steps ?? []) {
      if (!step.resourceType) continue;
      const set = busy[step.resourceType] ?? (busy[step.resourceType] = new Set());
      addBusyRange(set, step.startTime, step.endTime);
    }
  }

  return busy;
}

function findPatientConflict({ patientId, existingSchedules, startMinutes, endMinutes }) {
  if (!patientId) return null;

  const pid = String(patientId);

  for (const schedule of existingSchedules) {
    if (schedule.status === "CANCELLED") continue;
    if (!schedule.patientId || String(schedule.patientId) !== pid) continue;

    const existingStart = toMinutes(schedule.startTime);
    const existingEnd = toMinutes(schedule.endTime);

    if (startMinutes < existingEnd && existingStart < endMinutes) {
      const time = Math.max(existingStart, startMinutes);
      return {
        valid: false,
        reason: { type: "DOUBLE_BOOKING", resource: "PATIENT", time: toTime(time) },
      };
    }
  }

  return null;
}

export function validateCandidate({
  slots,
  startMinutes,
  availabilityByUser = {},
  patientAvailability = {},
  existingSchedules = [],
  patientId,
}) {
  const endMinutes = startMinutes + slots.length * SLOT_MINUTES;

  const patientConflict = findPatientConflict({
    patientId,
    existingSchedules,
    startMinutes,
    endMinutes,
  });
  if (patientConflict) return patientConflict;

  const busy = buildBusyMap(existingSchedules);
  let cursor = startMinutes;

  for (const slot of slots) {
    const time = toTime(cursor);

    if (slot.requiresResource) {
      const resourceType = slot.resourceType ?? null;

      if (!resourceType) {
        return {
          valid: false,
          reason: { type: "RESOURCE_UNAVAILABLE", resource: null, time },
        };
      }

      if (availabilityByUser[resourceType]?.[time]?.available !== true) {
        return {
          valid: false,
          reason: { type: "RESOURCE_UNAVAILABLE", resource: resourceType, time },
        };
      }

      if (busy[resourceType]?.has(cursor)) {
        return {
          valid: false,
          reason: { type: "DOUBLE_BOOKING", resource: resourceType, time },
        };
      }
    }

    if (slot.requiresPatient && patientAvailability?.[time]?.available !== true) {
      return {
        valid: false,
        reason: { type: "RESOURCE_UNAVAILABLE", resource: "PATIENT", time },
      };
    }

    cursor += SLOT_MINUTES;
  }

  return { valid: true };
}
