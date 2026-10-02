import { ERROR_CODES } from "../../config/constants.js";
import { AppError } from "../../utils/errors.js";
import { isSchedulableDuration, slotCount } from "../../utils/time.js";

export function expandKPassIntoSlots(kpass) {
  const steps = kpass?.steps;

  if (!Array.isArray(steps) || steps.length === 0) {
    throw AppError.badRequest(
      ERROR_CODES.INVALID_DURATION,
      "A KPass must contain at least one step."
    );
  }

  const slots = [];
  let offset = 0;

  steps.forEach((step, index) => {
    if (!isSchedulableDuration(step.durationMinutes)) {
      throw AppError.badRequest(
        ERROR_CODES.INVALID_DURATION,
        `Step ${step.order ?? index + 1}: duration must be a positive multiple of 15 minutes.`
      );
    }

    const requiresResource =
      step.type === "SERVICE" ? true : step.requiresResource === true;
    const requiresPatient =
      step.type === "SERVICE"
        ? step.requiresPatient !== false
        : step.requiresPatient === true;

    const count = slotCount(step.durationMinutes);

    for (let i = 0; i < count; i++) {
      slots.push({
        stepOrder: step.order ?? index + 1,
        type: step.type,
        resourceType: step.resourceType ?? null,
        requiresPatient,
        requiresResource,
        offset,
      });
      offset += 1;
    }
  });

  return slots;
}
