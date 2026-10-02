import rateLimit from "express-rate-limit";
import { env } from "../config/env.js";
import { ERROR_CODES } from "../config/constants.js";

function limited() {
  return {
    success: false,
    error: {
      code: ERROR_CODES.RATE_LIMITED,
      message: "Too many requests. Please try again later.",
    },
  };
}

export const loginLimiter = rateLimit({
  windowMs: env.authRateLimit.windowMs,
  limit: env.authRateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json(limited());
  },
});

export const authLimiter = rateLimit({
  windowMs: env.authRateLimit.windowMs,
  limit: env.authRateLimit.groupMax,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json(limited());
  },
});
