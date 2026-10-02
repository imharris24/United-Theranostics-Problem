import { Availability } from "../models/Availability.js";
import { buildAvailabilityMap } from "./scheduling/availability.service.js";

export async function loadAvailabilityMap({ date, userIds, window } = {}) {
  const ids = [...new Set((userIds ?? []).filter(Boolean).map(String))];

  if (ids.length === 0) return {};

  const records = await Availability.find({
    date,
    userId: { $in: ids },
  }).lean();

  return buildAvailabilityMap({ records, userIds: ids, window });
}
