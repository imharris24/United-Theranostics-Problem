import { getAdminDashboard } from "../services/dashboard.service.js";
import { diagnoseSchedules } from "../services/schedule.service.js";
import { sendData } from "../utils/response.js";

export async function dashboardHandler(_req, res, next) {
  try {
    const dashboard = await getAdminDashboard();
    sendData(res, { dashboard });
  } catch (err) {
    next(err);
  }
}

export async function diagnosticsHandler(req, res, next) {
  try {
    const { kpassId, date, startTime, endTime, patientId } = req.body;

    const result = await diagnoseSchedules({
      kpassId,
      date,
      startTime,
      endTime,
      patientId,
      requester: req.user,
    });

    sendData(res, { diagnostics: result });
  } catch (err) {
    next(err);
  }
}
