import { AUDIT_ACTIONS } from "../config/constants.js";
import { Settings } from "../models/Settings.js";
import { recordAudit } from "./audit.service.js";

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

export async function updateAppSettings({ patch, actorUserId }) {
  const settings = (await Settings.findOne({ key: "app" })) ?? new Settings();

  const fields = [];

  if (patch.timezone !== undefined) {
    settings.timezone = patch.timezone;
    fields.push("timezone");
  }

  if (patch.defaultWindow !== undefined) {
    settings.defaultWindow = patch.defaultWindow;
    fields.push("defaultWindow");
  }

  if (patch.workingHours !== undefined) {
    for (const day of WEEKDAYS) {
      const value = patch.workingHours[day];
      if (value === undefined) continue;
      settings.workingHours[day] = value;
      fields.push(`workingHours.${day}`);
    }
  }

  await settings.save();

  await recordAudit({
    actorUserId,
    action: AUDIT_ACTIONS.ADMIN_UPDATED_SETTINGS,
    entityType: "Settings",
    entityId: settings._id,
    metadata: { fields },
  });

  return settings;
}
