import mongoose from "mongoose";
import { AUDIT_ACTIONS, ERROR_CODES } from "../config/constants.js";
import { KPass } from "../models/KPass.js";
import { AppError } from "../utils/errors.js";
import { recordAudit } from "./audit.service.js";

function kpassNotFound() {
  return new AppError(
    ERROR_CODES.KPASS_NOT_FOUND,
    404,
    "The requested KPass was not found."
  );
}

export async function listKPasses({ includeInactive = false } = {}) {
  const filter = includeInactive ? {} : { isActive: true };

  return KPass.find(filter).sort({ createdAt: 1 });
}

export async function getKPassById({ id }) {
  if (!mongoose.isValidObjectId(id)) throw kpassNotFound();

  const kpass = await KPass.findOne({ _id: id, isActive: true });

  if (!kpass) throw kpassNotFound();

  return kpass;
}

export async function createKPass({ name, description, steps, createdBy }) {
  const kpass = await KPass.create({ name, description, steps, createdBy });

  await recordAudit({
    actorUserId: createdBy,
    action: AUDIT_ACTIONS.ADMIN_CREATED_KPASS,
    entityType: "KPass",
    entityId: kpass._id,
    metadata: { name: kpass.name },
  });

  return kpass;
}

export async function updateKPass({ id, patch, actorUserId }) {
  if (!mongoose.isValidObjectId(id)) throw kpassNotFound();

  const kpass = await KPass.findById(id);
  if (!kpass) throw kpassNotFound();

  if (patch.name !== undefined) kpass.name = patch.name;
  if (patch.description !== undefined) kpass.description = patch.description;
  if (patch.steps !== undefined) kpass.steps = patch.steps;
  if (patch.isActive !== undefined) kpass.isActive = patch.isActive;

  await kpass.save();

  await recordAudit({
    actorUserId,
    action: AUDIT_ACTIONS.ADMIN_UPDATED_KPASS,
    entityType: "KPass",
    entityId: kpass._id,
    metadata: {
      name: kpass.name,
      isActive: kpass.isActive,
      fields: Object.keys(patch).filter((key) => patch[key] !== undefined),
    },
  });

  return kpass;
}

export async function deactivateKPass({ id, actorUserId }) {
  if (!mongoose.isValidObjectId(id)) throw kpassNotFound();

  const kpass = await KPass.findById(id);
  if (!kpass) throw kpassNotFound();

  if (kpass.isActive) {
    kpass.isActive = false;
    await kpass.save();

    await recordAudit({
      actorUserId,
      action: AUDIT_ACTIONS.ADMIN_UPDATED_KPASS,
      entityType: "KPass",
      entityId: kpass._id,
      metadata: { name: kpass.name, isActive: false, fields: ["isActive"] },
    });
  }

  return kpass;
}
