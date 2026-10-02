import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { AUDIT_ACTIONS } from "../config/constants.js";
import { env } from "../config/env.js";
import { User } from "../models/User.js";
import { AppError } from "../utils/errors.js";
import { recordAudit } from "./audit.service.js";

const BCRYPT_ROUNDS = 10;

const DUMMY_HASH = "$2b$10$daHszlTlNfnDN8T7eYv5Cey/O6vQxnt1TVcsU/tIDalrbwrzIxUDa";

function toPublicUser(user) {
  return { id: String(user._id), name: user.name, role: user.role };
}

export async function login({ email, password, ip }) {
  const normalizedEmail = email.toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select("+passwordHash");

  if (!user) {
    await bcrypt.compare(password, DUMMY_HASH);
    await recordAudit({
      action: AUDIT_ACTIONS.LOGIN_FAILED,
      metadata: { email: normalizedEmail, ip, reason: "unknown_email" },
    });
    throw AppError.invalidCredentials();
  }

  const matches = await bcrypt.compare(password, user.passwordHash);

  if (!matches) {
    await recordAudit({
      actorUserId: user._id,
      action: AUDIT_ACTIONS.LOGIN_FAILED,
      entityType: "User",
      entityId: user._id,
      metadata: { email: normalizedEmail, ip, reason: "bad_password" },
    });
    throw AppError.invalidCredentials();
  }

  if (!user.isActive) {
    await recordAudit({
      actorUserId: user._id,
      action: AUDIT_ACTIONS.LOGIN_FAILED,
      entityType: "User",
      entityId: user._id,
      metadata: { email: normalizedEmail, ip, reason: "inactive" },
    });
    throw AppError.forbidden("This account is deactivated. Contact an administrator.");
  }

  const token = jwt.sign({ sub: String(user._id) }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });

  await recordAudit({
    actorUserId: user._id,
    action: AUDIT_ACTIONS.LOGIN_SUCCESS,
    entityType: "User",
    entityId: user._id,
    metadata: { ip },
  });

  return { token, user: toPublicUser(user) };
}

export async function changePassword({ userId, currentPassword, newPassword }) {
  const user = await User.findById(userId).select("+passwordHash");

  if (!user || !user.isActive) {
    throw AppError.unauthorized("Your session is invalid or has expired.");
  }

  const matches = await bcrypt.compare(currentPassword, user.passwordHash);

  if (!matches) {
    throw AppError.badRequest(undefined, "Current password is incorrect.");
  }

  user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await user.save();
}
