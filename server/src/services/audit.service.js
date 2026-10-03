import { AuditLog } from "../models/AuditLog.js";

export async function recordAudit({
  actorUserId = null,
  action,
  entityType = null,
  entityId = null,
  metadata = {},
} = {}) {
  try {
    return await AuditLog.create({ actorUserId, action, entityType, entityId, metadata });
  } catch (err) {
    console.error(`[audit] failed to record ${action}: ${err.message}`);
    return null;
  }
}

