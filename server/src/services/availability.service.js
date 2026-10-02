import { AUDIT_ACTIONS, ERROR_CODES } from "../config/constants.js";
import { Availability } from "../models/Availability.js";
import { AppError } from "../utils/errors.js";
import { generateSlots } from "../utils/time.js";
import { recordAudit } from "./audit.service.js";
import { getWorkingHoursWindow } from "./scheduling/scheduler.service.js";
import { buildAvailabilityMap } from "./scheduling/availability.service.js";
import { getAppSettings } from "./settings.service.js";

export async function loadAvailabilityMap({ date, userIds, window } = {}) {
  const ids = [...new Set((userIds ?? []).filter(Boolean).map(String))];

  if (ids.length === 0) return {};

  const records = await Availability.find({
    date,
    userId: { $in: ids },
  }).lean();

  return buildAvailabilityMap({ records, userIds: ids, window });
}

export async function getAvailabilityView({ userId, date }) {
  const [settings, record] = await Promise.all([
    getAppSettings(),
    Availability.findOne({ userId, date }).lean(),
  ]);

  const window = getWorkingHoursWindow(settings, date);

  if (!window) {
    return {
      date,
      userId: String(userId),
      window: null,
      slots: record?.slots ?? [],
    };
  }

  const stored = new Map(
    (record?.slots ?? []).map((slot) => [slot.time, slot.available === true])
  );

  const slots = generateSlots(window.start, window.end).map((time) => ({
    time,
    available: stored.get(time) === true,
  }));

  return { date, userId: String(userId), window, slots };
}

export async function updateAvailability({
  actorUserId,
  targetUserId,
  date,
  slots,
}) {
  const settings = await getAppSettings();
  const window = getWorkingHoursWindow(settings, date);

  if (slots.length > 0) {
    if (!window) {
      throw AppError.badRequest(
        ERROR_CODES.AVAILABILITY_INVALID,
        "This date is outside working hours."
      );
    }

    const allowed = new Set(generateSlots(window.start, window.end));
    const outside = slots.find((slot) => !allowed.has(slot.time));

    if (outside) {
      throw AppError.badRequest(
        ERROR_CODES.AVAILABILITY_INVALID,
        `Slot "${outside.time}" is outside working hours.`
      );
    }
  }

  const record = await Availability.findOneAndUpdate(
    { userId: targetUserId, date },
    { $set: { slots } },
    {
      upsert: true,
      new: true,
      runValidators: true,
      setDefaultsOnInsert: true,
    }
  );

  await recordAudit({
    actorUserId,
    action: AUDIT_ACTIONS.AVAILABILITY_UPDATED,
    entityType: "Availability",
    entityId: record._id,
    metadata: {
      date,
      userId: String(targetUserId),
      slotCount: slots.length,
    },
  });

  return {
    date,
    userId: String(targetUserId),
    slots: record.slots.map((slot) => ({
      time: slot.time,
      available: slot.available,
    })),
  };
}
