import { Settings } from "../models/Settings.js";

export async function getAppSettings() {
  const settings = await Settings.findOne({ key: "app" }).lean();

  if (settings) return settings;

  return new Settings().toObject();
}
