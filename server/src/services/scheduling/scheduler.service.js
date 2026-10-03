import { ERROR_CODES } from "../../config/constants.js";
import { AppError } from "../../utils/errors.js";
import {
  SLOT_MINUTES,
  isValidDate,
  toMinutes,
  toTime,
} from "../../utils/time.js";
import { expandKPassIntoSlots } from "./kpass.service.js";
import { validateCandidate } from "./schedule-validator.service.js";

const WEEKDAYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];

export function getWorkingHoursWindow(settings, date) {
  if (!isValidDate(date)) return null;

  const [year, month, day] = date.split("-").map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  const entry = settings?.workingHours?.[weekday];

  if (!entry || entry.closed) return null;
  if (!entry.start || !entry.end) return null;
  if (toMinutes(entry.start) >= toMinutes(entry.end)) return null;

  return { start: entry.start, end: entry.end };
}

function buildSteps(slots, startMinutes) {
  const steps = [];
  let cursor = startMinutes;

  for (const slot of slots) {
    steps.push({
      order: slot.stepOrder,
      type: slot.type,
      resourceType: slot.resourceType ?? null,
      requiresPatient: slot.requiresPatient,
      requiresResource: slot.requiresResource,
      startTime: toTime(cursor),
      endTime: toTime(cursor + SLOT_MINUTES),
    });
    cursor += SLOT_MINUTES;
  }

  return steps;
}

function safeTime(totalMinutes) {
  return totalMinutes <= 1439 ? toTime(totalMinutes) : null;
}

// return a result array of available slots
export function findAvailableSchedules({
  kpass,
  date,
  scheduleStart,
  scheduleEnd,
  availability = {},
  existingSchedules = [],
  patientId,
  includeRejected = false,
}) {

  if (!isValidDate(date)) {
    throw AppError.badRequest(ERROR_CODES.VALIDATION_ERROR, "A valid YYYY-MM-DD date is required.");
  }

  // convert the kPass into an array
  const slots = expandKPassIntoSlots(kpass);

  // get start time & end time
  const startMinutes = toMinutes(scheduleStart);
  const endMinutes = toMinutes(scheduleEnd);

  if (startMinutes % SLOT_MINUTES !== 0 || endMinutes % SLOT_MINUTES !== 0) {
    throw AppError.badRequest(
      ERROR_CODES.INVALID_TIME_RANGE,
      "The scheduling window must be on the 15-minute grid."
    );
  }

  if (startMinutes >= endMinutes) {
    throw AppError.badRequest(
      ERROR_CODES.INVALID_TIME_RANGE,
      "scheduleStart must be before scheduleEnd."
    );
  }

  // calculate total time
  const durationMinutes = slots.length * SLOT_MINUTES;

  const availabilityByUser = {
    DOCTOR: availability.DOCTOR,
    NMT: availability.NMT,
    SCAN: availability.SCAN,
  };
  const patientAvailability = availability.patient ?? {};

  const results = [];

  // slide the slots across the 2D array, by picking & iterating through each row seperately
  for (let cursor = startMinutes; cursor <= endMinutes; cursor += SLOT_MINUTES) {
    const candidateEnd = cursor + durationMinutes;
    const startTime = toTime(cursor);

    // if end time is beyond the window
    if (candidateEnd > endMinutes) {
      if (includeRejected) {
        results.push({
          startTime,
          endTime: safeTime(candidateEnd),
          durationMinutes,
          valid: false,
          reason: {
            type: "OUTSIDE_WORKING_HOURS",
            resource: null,
            time: startTime,
          },
        });
      }
      continue;
    }

    // validate the current set of slots
    const outcome = validateCandidate({
      slots,
      startMinutes: cursor,
      availabilityByUser,
      patientAvailability,
      existingSchedules,
      patientId,
    });

    // keep every start that passes (with its step timeline), or
    // record the failing reason when rejected candidates were requested.
    if (outcome.valid) {
      results.push({
        startTime,
        endTime: toTime(candidateEnd),
        durationMinutes,
        steps: buildSteps(slots, cursor),
        ...(includeRejected ? { valid: true } : {}),
      });
    } else if (includeRejected) {
      results.push({
        startTime,
        endTime: toTime(candidateEnd),
        durationMinutes,
        valid: false,
        reason: outcome.reason,
      });
    }
  }

  // return the results, earliest start first
  return results;
}
