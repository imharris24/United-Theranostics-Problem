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

// Adds clock times to every slot of a valid start (used for the schedule
// snapshot and for the explanation shown in the UI).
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

// This file computes the solution: it returns every start time where the
// whole KPass fits on the chosen day. The steps are always the same:
//   1) expand the KPass into 15-minute slots (the pattern),
//   2) slide that pattern across the working window, 15 minutes at a time,
//   3) validate each start against the day (availability, bookings, patient),
//   4) collect every start that passes.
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
  // Step 1 - check the date is a real day in YYYY-MM-DD format.
  if (!isValidDate(date)) {
    throw AppError.badRequest(ERROR_CODES.VALIDATION_ERROR, "A valid YYYY-MM-DD date is required.");
  }

  // Step 2 - expand the KPass into a row of 15-minute slots; each slot knows
  // which column(s) it needs (resource and/or patient).
  const slots = expandKPassIntoSlots(kpass);

  // Step 3 - read the search window; both ends must sit on the 15-minute grid.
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

  // Step 4 - how long the whole visit takes: slots x 15 minutes.
  const durationMinutes = slots.length * SLOT_MINUTES;

  // Step 5 - the day's columns: one availability map per role plus the patient.
  const availabilityByUser = {
    DOCTOR: availability.DOCTOR,
    NMT: availability.NMT,
    SCAN: availability.SCAN,
  };
  const patientAvailability = availability.patient ?? {};

  const results = [];

  // Step 6 - slide the pattern across the window, trying one start time every
  // 15 minutes (09:00, 09:15, 09:30, ...).
  for (let cursor = startMinutes; cursor <= endMinutes; cursor += SLOT_MINUTES) {
    const candidateEnd = cursor + durationMinutes;
    const startTime = toTime(cursor);

    // Step 6a - this start would end after the window -> impossible (outside
    // working hours); keep it only when the caller wants rejected reasons.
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

    // Step 6b - match the pattern against the day: every required cell must be
    // free (availability, not already booked, patient free). The validator
    // stops at the first busy cell and says which resource failed and when.
    const outcome = validateCandidate({
      slots,
      startMinutes: cursor,
      availabilityByUser,
      patientAvailability,
      existingSchedules,
      patientId,
    });

    // Step 6c - keep every start that passes (with its step timeline), or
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

  // Step 7 - return all possibilities, earliest start first.
  return results;
}
