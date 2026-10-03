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

export async function listKPasses() {
  return KPass.find().sort({ createdAt: 1 });
}

export async function getKPassById({ id }) {
  if (!mongoose.isValidObjectId(id)) throw kpassNotFound();

  const kpass = await KPass.findById(id);

  if (!kpass) throw kpassNotFound();

  return kpass;
}

export async function createKPass({ name, steps, createdBy }) {
  const kpass = await KPass.create({ name, steps, createdBy });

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
  if (patch.steps !== undefined) kpass.steps = patch.steps;

  await kpass.save();

  await recordAudit({
    actorUserId,
    action: AUDIT_ACTIONS.ADMIN_UPDATED_KPASS,
    entityType: "KPass",
    entityId: kpass._id,
    metadata: {
      name: kpass.name,
      fields: Object.keys(patch).filter((key) => patch[key] !== undefined),
    },
  });

  return kpass;
}

export async function deleteKPass({ id, actorUserId }) {
  if (!mongoose.isValidObjectId(id)) throw kpassNotFound();

  const kpass = await KPass.findById(id);
  if (!kpass) throw kpassNotFound();

  const { name, _id } = kpass;
  await kpass.deleteOne();

  await recordAudit({
    actorUserId,
    action: AUDIT_ACTIONS.ADMIN_DELETED_KPASS,
    entityType: "KPass",
    entityId: _id,
    metadata: { name },
  });

  return kpass;
}
