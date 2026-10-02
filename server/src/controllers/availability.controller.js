import { ERROR_CODES } from "../config/constants.js";
import { User } from "../models/User.js";
import {
  getAvailabilityView,
  updateAvailability,
} from "../services/availability.service.js";
import { AppError } from "../utils/errors.js";
import { sendData } from "../utils/response.js";

function resolveTargetUserId(req, requestedUserId) {
  const targetUserId = requestedUserId ?? req.user.id;
  const isAdmin = req.user.role === "admin";

  if (targetUserId !== req.user.id && !isAdmin) {
    throw AppError.forbidden(
      "You may only view or modify your own availability."
    );
  }

  return targetUserId;
}

export async function getOwnAvailabilityHandler(req, res, next) {
  try {
    const view = await getAvailabilityView({
      userId: req.user.id,
      date: req.query.date,
    });

    sendData(res, view);
  } catch (err) {
    next(err);
  }
}

export async function getUserAvailabilityHandler(req, res, next) {
  try {
    const { userId } = req.params;
    resolveTargetUserId(req, userId);

    const user = await User.exists({ _id: userId });
    if (!user) {
      throw new AppError(ERROR_CODES.USER_NOT_FOUND, 404, "User not found.");
    }

    const view = await getAvailabilityView({ userId, date: req.query.date });

    sendData(res, view);
  } catch (err) {
    next(err);
  }
}

export async function putAvailabilityHandler(req, res, next) {
  try {
    const { date, slots, userId } = req.body;
    const targetUserId = resolveTargetUserId(req, userId);

    const user = await User.exists({ _id: targetUserId });
    if (!user) {
      throw new AppError(ERROR_CODES.USER_NOT_FOUND, 404, "User not found.");
    }

    const result = await updateAvailability({
      actorUserId: req.user.id,
      targetUserId,
      date,
      slots,
    });

    sendData(res, result);
  } catch (err) {
    next(err);
  }
}
