import {
  createKPass,
  deactivateKPass,
  getKPassById,
  listKPasses,
  updateKPass,
} from "../services/kpass.service.js";
import { sendData } from "../utils/response.js";

export async function listKPassesHandler(req, res, next) {
  try {
    const includeInactive = req.user.role === "admin";
    const kpasses = await listKPasses({ includeInactive });

    sendData(res, { kpasses });
  } catch (err) {
    next(err);
  }
}

export async function getKPassHandler(req, res, next) {
  try {
    const kpass = await getKPassById({ id: req.params.id });

    sendData(res, { kpass });
  } catch (err) {
    next(err);
  }
}

export async function createKPassHandler(req, res, next) {
  try {
    const { name, description, steps } = req.body;

    const kpass = await createKPass({
      name,
      description,
      steps,
      createdBy: req.user.id,
    });

    sendData(res, { kpass }, 201);
  } catch (err) {
    next(err);
  }
}

export async function updateKPassHandler(req, res, next) {
  try {
    const kpass = await updateKPass({
      id: req.params.id,
      patch: req.body,
      actorUserId: req.user.id,
    });

    sendData(res, { kpass });
  } catch (err) {
    next(err);
  }
}

export async function deleteKPassHandler(req, res, next) {
  try {
    await deactivateKPass({ id: req.params.id, actorUserId: req.user.id });

    sendData(res, { deleted: true });
  } catch (err) {
    next(err);
  }
}
