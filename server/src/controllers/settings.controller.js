import {
  getAppSettings,
  serializeSettings,
} from "../services/settings.service.js";
import { sendData } from "../utils/response.js";

export async function getSettingsHandler(_req, res, next) {
  try {
    const settings = await getAppSettings();
    sendData(res, { settings: serializeSettings(settings) });
  } catch (err) {
    next(err);
  }
}
