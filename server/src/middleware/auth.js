import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { ERROR_CODES } from "../config/constants.js";
import { User } from "../models/User.js";
import { AppError } from "../utils/errors.js";

export function extractToken(req) {
  const cookieToken = req.cookies?.token;
  if (cookieToken) return cookieToken;

  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) return header.slice(7);

  return null;
}

export async function authenticate(req, _res, next) {
  try {
    const token = extractToken(req);

    if (!token) {
      throw AppError.unauthorized();
    }

    let payload;
    try {
      payload = jwt.verify(token, env.jwtSecret);
    } catch {
      throw AppError.unauthorized("Your session is invalid or has expired.");
    }

    if (!payload?.sub || !mongoose.isValidObjectId(payload.sub)) {
      throw AppError.unauthorized("Your session is invalid or has expired.");
    }

    const user = await User.findById(payload.sub)
      .select("name email role isActive")
      .lean();

    if (!user || !user.isActive) {
      throw AppError.unauthorized("Your session is invalid or has expired.");
    }

    req.user = {
      id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role,
    };

    next();
  } catch (err) {
    next(err);
  }
}
