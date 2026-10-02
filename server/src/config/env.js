import "dotenv/config";

const nodeEnv = process.env.NODE_ENV || "development";

function readJwtSecret() {
  const value = process.env.JWT_SECRET;
  if (value) return value;
  if (nodeEnv === "production") {
    throw new Error("JWT_SECRET must be set when NODE_ENV=production");
  }
  console.warn("[env] JWT_SECRET is not set; using an insecure development-only secret");
  return "development-only-insecure-jwt-secret";
}

export const env = Object.freeze({
  nodeEnv,
  isProduction: nodeEnv === "production",
  isTest: nodeEnv === "test",
  port: Number(process.env.PORT || 5000),
  mongodbUri:
    process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/united_theranostics",
  clientOrigin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
  jwtSecret: readJwtSecret(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "8h",
  businessTimezone: process.env.BUSINESS_TIMEZONE || "Asia/Karachi",
  workingHours: Object.freeze({
    start: process.env.WORKING_HOURS_START || "09:00",
    end: process.env.WORKING_HOURS_END || "17:00",
  }),
  authRateLimit: Object.freeze({
    windowMs: 15 * 60 * 1000,
    max: Number(process.env.AUTH_RATE_LIMIT_MAX || 10),
    groupMax: Number(process.env.AUTH_GROUP_RATE_LIMIT_MAX || 300),
  }),
});
