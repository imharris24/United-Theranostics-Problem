import { generateSlots } from "../../utils/time.js";

export function buildAvailabilityMap({ records = [], userIds = [], window } = {}) {
  const map = {};
  const windowTimes = window ? generateSlots(window.start, window.end) : null;

  for (const userId of userIds) {
    const day = {};
    if (windowTimes) {
      for (const time of windowTimes) {
        day[time] = { available: false };
      }
    }
    map[String(userId)] = day;
  }

  for (const record of records) {
    const userId = String(record.userId);
    const day = map[userId] ?? (map[userId] = {});

    for (const slot of record.slots ?? []) {
      if (typeof slot?.time !== "string") continue;
      day[slot.time] = { available: slot.available === true };
    }
  }

  return map;
}
