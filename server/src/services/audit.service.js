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

export async function listAuditEntries({ page = 1, limit = 20, action } = {}) {
  const filter = {};
  if (action) filter.action = action;

  const [total, entries] = await Promise.all([
    AuditLog.countDocuments(filter),
    AuditLog.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("actorUserId", "name email role")
      .lean(),
  ]);

  return {
    entries: entries.map((entry) => ({
      id: String(entry._id),
      actor: entry.actorUserId
        ? {
            id: String(entry.actorUserId._id),
            name: entry.actorUserId.name,
            email: entry.actorUserId.email,
            role: entry.actorUserId.role,
          }
        : null,
      action: entry.action,
      entityType: entry.entityType ?? null,
      entityId: entry.entityId ? String(entry.entityId) : null,
      metadata: entry.metadata ?? {},
      createdAt: entry.createdAt,
    })),
    page,
    limit,
    total,
  };
}
