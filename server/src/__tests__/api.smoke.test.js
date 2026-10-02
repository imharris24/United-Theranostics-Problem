import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import app from "../index.js";
import { env } from "../config/env.js";
import { fixDNSServers } from "../db.js";
import { AuditLog } from "../models/AuditLog.js";

const RATE_LIMIT_EMAIL = "nobody@example.com";

describe("API smoke", () => {
  beforeAll(async () => {
    fixDNSServers();
    await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 5000 });
  });

  afterAll(async () => {
    if (mongoose.connection.readyState === 1) {
      await AuditLog.deleteMany({ "metadata.email": RATE_LIMIT_EMAIL });
    }
    await mongoose.disconnect();
  });

  it("GET /api/health returns 200 in the standard success shape", async () => {
    const res = await request(app).get("/api/health");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe("ok");
    expect(res.body.data.db).toBeTruthy();
    expect(res.body.data.env).toBeTruthy();
    expect(res.body.data.version).toBeTruthy();
  });

  it("does not require authentication for /api/health", async () => {
    const res = await request(app).get("/api/health");

    expect(res.status).toBe(200);
    expect(res.body.error).toBeUndefined();
  });

  it("rejects protected routes without a token with AUTH_UNAUTHORIZED", async () => {
    const res = await request(app).get("/api/kpasses");

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("AUTH_UNAUTHORIZED");
  });

  it("rejects a bad token with AUTH_UNAUTHORIZED", async () => {
    const res = await request(app)
      .get("/api/kpasses")
      .set("Authorization", "Bearer not-a-real-token");

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("AUTH_UNAUTHORIZED");
  });

  it("returns the standard 404 error shape for unknown routes on any method", async () => {
    const res = await request(app).patch("/no-such-route");

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("NOT_FOUND");
    expect(typeof res.body.error.message).toBe("string");
  });

  it("applies security headers from helmet", async () => {
    const res = await request(app).get("/api/health");

    expect(res.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("survives MongoDB operator keys in the query string", async () => {
    const res = await request(app).get("/api/health?filter[$ne]=1");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it("strips MongoDB operator keys from the body and rejects cleanly", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: { $gt: "" }, password: { $ne: null } });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rate limits login attempts with RATE_LIMITED", async () => {
    let last;

    for (let attempt = 0; attempt < 11; attempt++) {
      last = await request(app)
        .post("/api/auth/login")
        .send({ email: "nobody@example.com", password: "wrong" });

      if (last.status === 429) break;
    }

    expect(last.status).toBe(429);
    expect(last.body.success).toBe(false);
    expect(last.body.error.code).toBe("RATE_LIMITED");
  });
});
