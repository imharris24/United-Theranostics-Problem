import { listAuditEntries } from "../services/audit.service.js";
import { sendData } from "../utils/response.js";

export async function listAuditHandler(req, res, next) {
  try {
    const { page, limit, action } = req.query;

    const result = await listAuditEntries({ page, limit, action });

    sendData(res, result);
  } catch (err) {
    next(err);
  }
}
