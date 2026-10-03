import { Settings } from "../models/Settings.js";

export const WEEKDAYS = Object.freeze([
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
]);

export async function getAppSettings() {
  const settings = await Settings.findOne({ key: "app" }).lean();

  if (settings) return settings;

  return new Settings().toObject();
}

export function serializeSettings(settings) {
  const json = settings?.toJSON ? settings.toJSON() : settings;

  const workingHours = {};
  for (const day of WEEKDAYS) {
    const entry = json?.workingHours?.[day];
    workingHours[day] = {
      start: entry?.start ?? null,
      end: entry?.end ?? null,
      closed: entry?.closed === true,
    };
  }

  return {
    timezone: json.timezone,
    workingHours,
    defaultWindow: json.defaultWindow
      ? {
          start: json.defaultWindow.start,
          end: json.defaultWindow.end,
        }
      : null,
  };
}

