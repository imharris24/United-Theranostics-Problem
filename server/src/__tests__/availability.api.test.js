import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import app from "../index.js";
import { env } from "../config/env.js";
import { AUDIT_ACTIONS } from "../config/constants.js";
import { fixDNSServers } from "../db.js";
import { AuditLog } from "../models/AuditLog.js";
import { Availability } from "../models/Availability.js";
import { User } from "../models/User.js";
import { getWorkingHoursWindow } from "../services/scheduling/scheduler.service.js";
import { getAppSettings } from "../services/settings.service.js";
import { generateSlots } from "../utils/time.js";

const PASSWORD = "AvailabilityTest123!";
const SELF_EMAIL = "avail-self@unitedtheranostics.test";
const OTHER_EMAIL = "avail-other@unitedtheranostics.test";
const ADMIN_EMAIL = "avail-admin@unitedtheranostics.test";
const TEST_EMAILS = [SELF_EMAIL, OTHER_EMAIL, ADMIN_EMAIL];
const GHOST_ID = "0123456789abcdef01234567";

let selfUser;
let otherUser;
let adminUser;
let selfCookie;
let otherCookie;
let adminCookie;
let date;
let dayWindow;

function loginAs(email, password) {
  return request(app).post("/api/auth/login").send({ email, password });
}

function cookieFrom(res) {
  return res.headers["set-cookie"][0].split(";")[0];
}

function slotKey(slots) {
  return slots.map((slot) => `${slot.time}:${slot.available}`).join(",");
}

describe("Availability API", () => {
  beforeAll(async () => {
    fixDNSServers();
    await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 5000 });

    await User.deleteMany({ email: { $in: TEST_EMAILS } });

    selfUser = await User.create({
      name: "Availability Self",
      email: SELF_EMAIL,
      passwordHash: bcrypt.hashSync(PASSWORD, 10),
      role: "doctor",
    });
    otherUser = await User.create({
      name: "Availability Other",
      email: OTHER_EMAIL,
      passwordHash: bcrypt.hashSync(PASSWORD, 10),
      role: "nmt",
    });
    adminUser = await User.create({
      name: "Availability Admin",
      email: ADMIN_EMAIL,
      passwordHash: bcrypt.hashSync(PASSWORD, 10),
      role: "admin",
    });

    selfCookie = cookieFrom(await loginAs(SELF_EMAIL, PASSWORD));
    otherCookie = cookieFrom(await loginAs(OTHER_EMAIL, PASSWORD));
    adminCookie = cookieFrom(await loginAs(ADMIN_EMAIL, PASSWORD));

    const settings = await getAppSettings();
    for (let day = 16; day <= 30; day += 1) {
      const candidate = `2026-11-${String(day).padStart(2, "0")}`;
      const window = getWorkingHoursWindow(settings, candidate);
      if (window) {
        date = candidate;
        dayWindow = window;
        break;
      }
    }

    expect(dayWindow).toBeTruthy();
  });

  afterAll(async () => {
    if (mongoose.connection.readyState === 1) {
      const users = await User.find({ email: { $in: TEST_EMAILS } }).select("_id");
      const ids = users.map((user) => user._id);

      await Availability.deleteMany({ userId: { $in: ids } });
      await AuditLog.deleteMany({ actorUserId: { $in: ids } });
      await User.deleteMany({ email: { $in: TEST_EMAILS } });
    }
    await mongoose.disconnect();
  });

  it("rejects requests without a token", async () => {
    const res = await request(app).get(`/api/availability?date=${date}`);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("AUTH_UNAUTHORIZED");
  });

  it("returns the working-hours grid with everything unavailable when nothing is stored", async () => {
    const res = await request(app)
      .get(`/api/availability?date=${date}`)
      .set("Cookie", selfCookie);

    expect(res.status).toBe(200);
    expect(res.body.data.date).toBe(date);
    expect(res.body.data.userId).toBe(String(selfUser._id));
    expect(res.body.data.window).toEqual(dayWindow);

    const expectedTimes = generateSlots(dayWindow.start, dayWindow.end);
    expect(res.body.data.slots).toHaveLength(expectedTimes.length);
    expect(res.body.data.slots.map((slot) => slot.time)).toEqual(expectedTimes);
    expect(res.body.data.slots.every((slot) => slot.available === false)).toBe(
      true
    );
  });

  it("persists a full-slot PUT and round-trips it through GET", async () => {
    const expectedTimes = generateSlots(dayWindow.start, dayWindow.end);
    const slots = expectedTimes.map((time, index) => ({
      time,
      available: index % 2 === 0,
    }));

    const put = await request(app)
      .put("/api/availability")
      .set("Cookie", selfCookie)
      .send({ date, slots });

    expect(put.status).toBe(200);
    expect(slotKey(put.body.data.slots)).toBe(slotKey(slots));

    const get = await request(app)
      .get(`/api/availability?date=${date}`)
      .set("Cookie", selfCookie);

    expect(get.status).toBe(200);
    expect(slotKey(get.body.data.slots)).toBe(slotKey(slots));

    const audit = await AuditLog.findOne({
      actorUserId: selfUser._id,
      action: AUDIT_ACTIONS.AVAILABILITY_UPDATED,
      "metadata.date": date,
    }).lean();

    expect(audit).toBeTruthy();
    expect(audit.entityType).toBe("Availability");
  });

  it("rejects a cross-user write with AUTH_FORBIDDEN", async () => {
    const res = await request(app)
      .put("/api/availability")
      .set("Cookie", selfCookie)
      .send({
        date,
        userId: String(otherUser._id),
        slots: [{ time: dayWindow.start, available: true }],
      });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("AUTH_FORBIDDEN");

    const record = await Availability.findOne({
      userId: otherUser._id,
      date,
    }).lean();

    expect(record).toBeNull();
  });

  it("lets an admin modify and read another user's availability", async () => {
    const put = await request(app)
      .put("/api/availability")
      .set("Cookie", adminCookie)
      .send({
        date,
        userId: String(otherUser._id),
        slots: [{ time: dayWindow.start, available: true }],
      });

    expect(put.status).toBe(200);
    expect(put.body.data.userId).toBe(String(otherUser._id));

    const res = await request(app)
      .get(`/api/availability/${otherUser._id}?date=${date}`)
      .set("Cookie", adminCookie);

    expect(res.status).toBe(200);
    expect(res.body.data.userId).toBe(String(otherUser._id));
    expect(res.body.data.window).toEqual(dayWindow);

    const first = res.body.data.slots[0];
    expect(first).toEqual({ time: dayWindow.start, available: true });
    expect(
      res.body.data.slots.slice(1).every((slot) => slot.available === false)
    ).toBe(true);
  });

  it("rejects reading another user's availability without admin rights", async () => {
    const res = await request(app)
      .get(`/api/availability/${otherUser._id}?date=${date}`)
      .set("Cookie", selfCookie);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("AUTH_FORBIDDEN");
  });

  it("rejects slots outside working hours with AVAILABILITY_INVALID", async () => {
    const res = await request(app)
      .put("/api/availability")
      .set("Cookie", selfCookie)
      .send({ date, slots: [{ time: "05:00", available: true }] });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("AVAILABILITY_INVALID");

    const record = await Availability.findOne({
      userId: selfUser._id,
      date,
    }).lean();

    expect(
      record.slots.every((slot) => slot.time >= dayWindow.start)
    ).toBe(true);
  });

  it("rejects off-grid slot times with VALIDATION_ERROR", async () => {
    const res = await request(app)
      .put("/api/availability")
      .set("Cookie", selfCookie)
      .send({ date, slots: [{ time: "09:07", available: true }] });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("returns USER_NOT_FOUND when reading a missing user as admin", async () => {
    const res = await request(app)
      .get(`/api/availability/${GHOST_ID}?date=${date}`)
      .set("Cookie", adminCookie);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("USER_NOT_FOUND");
  });
});
