import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import app from "../index.js";
import { env } from "../config/env.js";
import { fixDNSServers } from "../db.js";
import { AuditLog } from "../models/AuditLog.js";
import { User } from "../models/User.js";

const PASSWORD = "FlowTest123!";
const NEW_PASSWORD = "FlowTest456!";
const ACTIVE_EMAIL = "auth-flow-active@unitedtheranostics.test";
const INACTIVE_EMAIL = "auth-flow-inactive@unitedtheranostics.test";
const GHOST_EMAIL = "auth-flow-ghost@unitedtheranostics.test";

let activeUser;
let inactiveUser;
let cookie;

function loginAs(email, password) {
  return request(app).post("/api/auth/login").send({ email, password });
}

describe("Auth flow", () => {
  beforeAll(async () => {
    fixDNSServers();
    await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 5000 });

    await User.deleteMany({ email: { $in: [ACTIVE_EMAIL, INACTIVE_EMAIL] } });

    activeUser = await User.create({
      name: "Flow Test Doctor",
      email: ACTIVE_EMAIL,
      passwordHash: bcrypt.hashSync(PASSWORD, 10),
      role: "doctor",
    });

    inactiveUser = await User.create({
      name: "Flow Test Patient",
      email: INACTIVE_EMAIL,
      passwordHash: bcrypt.hashSync(PASSWORD, 10),
      role: "patient",
      isActive: false,
    });
  });

  afterAll(async () => {
    if (mongoose.connection.readyState === 1) {
      await AuditLog.deleteMany({
        $or: [
          { actorUserId: { $in: [activeUser?._id, inactiveUser?._id] } },
          { "metadata.email": { $in: [ACTIVE_EMAIL, INACTIVE_EMAIL, GHOST_EMAIL] } },
        ],
      });
      await User.deleteMany({ email: { $in: [ACTIVE_EMAIL, INACTIVE_EMAIL] } });
    }
    await mongoose.disconnect();
  });

  it("logs in with valid credentials, sets an HTTP-only cookie, and returns the safe user shape", async () => {
    const res = await loginAs(ACTIVE_EMAIL, PASSWORD);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user).toEqual({
      id: String(activeUser._id),
      name: "Flow Test Doctor",
      role: "doctor",
    });
    expect(JSON.stringify(res.body)).not.toContain("passwordHash");

    const cookies = res.headers["set-cookie"];
    expect(cookies).toHaveLength(1);
    expect(cookies[0]).toMatch(/^token=/);
    expect(cookies[0]).toMatch(/HttpOnly/i);
    expect(cookies[0]).toMatch(/SameSite=Lax/i);
    expect(cookies[0]).toMatch(/Path=\/api/i);

    cookie = cookies[0].split(";")[0];
  });

  it("returns the same AUTH_INVALID_CREDENTIALS for a wrong password and an unknown email", async () => {
    const wrongPassword = await loginAs(ACTIVE_EMAIL, "nope-nope");
    const unknownEmail = await loginAs(GHOST_EMAIL, "nope-nope");

    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body.success).toBe(false);
    expect(wrongPassword.body.error.code).toBe("AUTH_INVALID_CREDENTIALS");

    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body.error.code).toBe("AUTH_INVALID_CREDENTIALS");
    expect(unknownEmail.body.error.message).toBe(wrongPassword.body.error.message);
  });

  it("rejects an inactive account with AUTH_FORBIDDEN", async () => {
    const res = await loginAs(INACTIVE_EMAIL, PASSWORD);

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("AUTH_FORBIDDEN");
  });

  it("rejects malformed login bodies with VALIDATION_ERROR without touching the database", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "not-an-email", password: "" });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("returns the current user from GET /api/auth/me with the cookie", async () => {
    const res = await request(app).get("/api/auth/me").set("Cookie", cookie);

    expect(res.status).toBe(200);
    expect(res.body.data.user).toEqual({
      id: String(activeUser._id),
      name: "Flow Test Doctor",
      email: ACTIVE_EMAIL,
      role: "doctor",
    });
    expect(JSON.stringify(res.body)).not.toContain("passwordHash");
  });

  it("rejects GET /api/auth/me without a token with AUTH_UNAUTHORIZED", async () => {
    const res = await request(app).get("/api/auth/me");

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("AUTH_UNAUTHORIZED");
  });

  it("rejects a protected route without a token with AUTH_UNAUTHORIZED", async () => {
    const res = await request(app).get("/api/kpasses");

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("AUTH_UNAUTHORIZED");
  });

  it("changes the password, rejects the old one, and accepts the new one", async () => {
    const badCurrent = await request(app)
      .post("/api/auth/change-password")
      .set("Cookie", cookie)
      .send({ currentPassword: "wrong", newPassword: NEW_PASSWORD });

    expect(badCurrent.status).toBe(400);
    expect(badCurrent.body.error.code).toBe("VALIDATION_ERROR");

    const changed = await request(app)
      .post("/api/auth/change-password")
      .set("Cookie", cookie)
      .send({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD });

    expect(changed.status).toBe(200);
    expect(changed.body.data.changed).toBe(true);

    const oldLogin = await loginAs(ACTIVE_EMAIL, PASSWORD);
    expect(oldLogin.status).toBe(401);
    expect(oldLogin.body.error.code).toBe("AUTH_INVALID_CREDENTIALS");

    const newLogin = await loginAs(ACTIVE_EMAIL, NEW_PASSWORD);
    expect(newLogin.status).toBe(200);
  });

  it("clears the cookie on logout", async () => {
    const res = await request(app).post("/api/auth/logout").set("Cookie", cookie);

    expect(res.status).toBe(200);
    expect(res.body.data.loggedOut).toBe(true);

    const cleared = res.headers["set-cookie"].join(";");
    expect(cleared).toMatch(/token=;/i);
    expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/i);
  });
});
