import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { ZodError } from "zod";
import { ERROR_CODES } from "../config/constants.js";
import { AppError } from "../utils/errors.js";
import { sendError } from "../utils/response.js";

export function attachRequestId(req, _res, next) {
  req.requestId = randomUUID();
  next();
}

export function notFoundHandler(req, _res, next) {
  next(AppError.notFound(`Cannot ${req.method} ${req.originalUrl}`));
}

function normalizeError(err) {
  if (err instanceof AppError) return err;

  if (err instanceof ZodError) {
    const [first] = err.issues;
    const where = first?.path?.length ? `${first.path.join(".")}: ` : "";
    return AppError.badRequest(
      ERROR_CODES.VALIDATION_ERROR,
      `${where}${first?.message ?? "Invalid request."}`
    );
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const [first] = Object.values(err.errors);
    return AppError.badRequest(
      ERROR_CODES.VALIDATION_ERROR,
      first?.message ?? "Invalid request."
    );
  }

  if (err instanceof mongoose.Error.CastError) {
    return AppError.badRequest(
      ERROR_CODES.VALIDATION_ERROR,
      `Invalid value for "${err.path}".`
    );
  }

  if (err?.code === 11000) {
    return AppError.conflict(ERROR_CODES.CONFLICT, "That value already exists.");
  }

  if (err?.type === "entity.too.large") {
    return new AppError(ERROR_CODES.PAYLOAD_TOO_LARGE, 413, "Request payload is too large.");
  }

  return null;
}

export function errorHandler(err, req, res, _next) {
  const normalized = normalizeError(err);
  const status = normalized?.status ?? err?.status ?? err?.statusCode ?? 500;
  const code = normalized?.code ?? ERROR_CODES.INTERNAL_ERROR;
  const message = normalized?.message ?? "Internal server error.";
  const requestId = req.requestId ?? "unknown";

  if (normalized) {
    console.warn(
      `[api] ${requestId} ${req.method} ${req.originalUrl} -> ${status} ${code}`
    );
  } else {
    console.error(
      `[api] ${requestId} ${req.method} ${req.originalUrl} -> ${status} ${code}: ${err?.stack || err}`
    );
  }

  return sendError(res, status, code, message);
}
