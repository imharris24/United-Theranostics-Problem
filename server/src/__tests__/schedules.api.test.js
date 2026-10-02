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
import { KPass } from "../models/KPass.js";
import { Schedule } from "../models/Schedule.js";
import { User } from "../models/User.js";
import { getWorkingHoursWindow } from "../services/scheduling/scheduler.service.js";
import { getAppSettings } from "../services/settings.service.js";
import { generateSlots, toMinutes, toTime } from "../utils/time.js";

const SEED_PASSWORD = "Theranostics123!";
const SEEDED_EMAILS = {
  admin: "admin@unitedtheranostics.com",
  doctor: "doctor@unitedtheranostics.com",
  nmt: "nmt@unitedtheranostics.com",
  patient: "patient@unitedtheranostics.com",
  scan: "scan@unitedtheranostics.com",
};
const OUTSIDER_EMAIL = "schedule-outsider@unitedtheranostics.test";
const GHOST_ID = "0123456789abcdef01234567";

let users;
let outsider;
let cookies;
let date;
let dayWindow;
let kpass;
let kpassId;
let durationMinutes;
let scheduleId;
let secondScheduleId;
let firstStartTime;
let bookingEndTime;

function loginAs(email, password) {
  return request(app).post("/api/auth/login").send({ email, password });
}

function cookieFrom(res) {
  return res.headers["set-cookie"][0].split(";")[0];
}

function expectedStarts(window, duration, fromMinutes) {
  const out = [];
  const start = fromMinutes ?? toMinutes(window.start);
  const end = toMinutes(window.end);

  for (let cursor = start; cursor + duration <= end; cursor += 15) {
    out.push(toTime(cursor));
  }

  return out;
}

function postSearch(cookie, body) {
  return request(app)
    .post("/api/schedules/search")
    .set("Cookie", cookie)
    .send(body);
}

function postBooking(cookie, body) {
  return request(app).post("/api/schedules").set("Cookie", cookie).send(body);
}

describe("Scheduling API", () => {
  beforeAll(async () => {
    fixDNSServers();
    await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 5000 });

    const seeded = await User.find({
      email: { $in: Object.values(SEEDED_EMAILS) },
    }).lean();

    users = {};
    for (const [key, email] of Object.entries(SEEDED_EMAILS)) {
      users[key] = seeded.find((user) => user.email === email);
    }

    if (Object.values(users).some((user) => !user)) {
      throw new Error("Seeded accounts missing - run `npm run seed -w server` first");
    }

    kpass = await KPass.findOne({
      name: "Example Theranostics Pathway",
      isActive: true,
    }).lean();

    if (!kpass) {
      throw new Error("Seeded KPass missing - run `npm run seed -w server` first");
    }

    kpassId = String(kpass._id);
    durationMinutes = kpass.steps.reduce(
      (total, step) => total + step.durationMinutes,
      0
    );

    const settings = await getAppSettings();
    for (const day of [16, 17, 18, 19]) {
      const candidate = `2026-11-${String(day).padStart(2, "0")}`;
      const window = getWorkingHoursWindow(settings, candidate);
      if (window) {
        date = candidate;
        dayWindow = window;
        break;
      }
    }

    expect(dayWindow).toBeTruthy();

    const resourceAndPatientIds = [
      users.doctor._id,
      users.nmt._id,
      users.scan._id,
      users.patient._id,
    ];

    await Schedule.deleteMany({ date });
    await Availability.deleteMany({ userId: { $in: resourceAndPatientIds }, date });
    await User.deleteMany({ email: OUTSIDER_EMAIL });

    outsider = await User.create({
      name: "Scheduling Outsider",
      email: OUTSIDER_EMAIL,
      passwordHash: bcrypt.hashSync(SEED_PASSWORD, 10),
      role: "patient",
    });

    cookies = {};
    for (const [key, user] of Object.entries(users)) {
      cookies[key] = cookieFrom(await loginAs(user.email, SEED_PASSWORD));
    }
    cookies.outsider = cookieFrom(await loginAs(OUTSIDER_EMAIL, SEED_PASSWORD));

    const slots = generateSlots(dayWindow.start, dayWindow.end).map((time) => ({
      time,
      available: true,
    }));

    for (const key of ["doctor", "nmt", "scan", "patient"]) {
      const res = await request(app)
        .put("/api/availability")
        .set("Cookie", cookies[key])
        .send({ date, slots });

      expect(res.status).toBe(200);
    }

    firstStartTime = expectedStarts(dayWindow, durationMinutes)[0];
    bookingEndTime = toTime(toMinutes(firstStartTime) + durationMinutes);
  });

  afterAll(async () => {
    if (mongoose.connection.readyState === 1) {
      const seededIds = Object.values(users).map((user) => user._id);
      const allIds = [...seededIds, outsider?._id].filter(Boolean);
      const resourceAndPatientIds = [
        users.doctor._id,
        users.nmt._id,
        users.scan._id,
        users.patient._id,
      ];

      await Schedule.deleteMany({ date });
      await Availability.deleteMany({
        userId: { $in: resourceAndPatientIds },
        date,
      });
      await AuditLog.deleteMany({
        actorUserId: { $in: allIds },
        action: {
          $in: [
            AUDIT_ACTIONS.SCHEDULE_CREATED,
            AUDIT_ACTIONS.SCHEDULE_CANCELLED,
            AUDIT_ACTIONS.AVAILABILITY_UPDATED,
          ],
        },
        "metadata.date": date,
      });
      await User.deleteMany({ email: OUTSIDER_EMAIL });
    }
    await mongoose.disconnect();
  });

  it("rejects unauthenticated search and booking", async () => {
    const search = await request(app)
      .post("/api/schedules/search")
      .send({ kpassId, date });
    const booking = await request(app)
      .post("/api/schedules")
      .send({ kpassId, date, startTime: firstStartTime });

    for (const res of [search, booking]) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("AUTH_UNAUTHORIZED");
    }
  });

  it("rejects search and booking from non-patient roles", async () => {
    const search = await postSearch(cookies.doctor, { kpassId, date });
    const booking = await postBooking(cookies.doctor, {
      kpassId,
      date,
      startTime: firstStartTime,
    });

    for (const res of [search, booking]) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("AUTH_FORBIDDEN");
    }
  });

  it("returns the expected slots from seeded data", async () => {
    const expected = expectedStarts(dayWindow, durationMinutes);

    const asPatient = await postSearch(cookies.patient, { kpassId, date });

    expect(asPatient.status).toBe(200);
    expect(asPatient.body.data.date).toBe(date);
    expect(asPatient.body.data.kpass).toEqual({ id: kpassId, name: kpass.name });
    expect(asPatient.body.data.slots.map((slot) => slot.startTime)).toEqual(
      expected
    );
    expect(asPatient.body.data.slots[0]).toEqual({
      startTime: firstStartTime,
      endTime: bookingEndTime,
      durationMinutes,
    });
    expect(
      asPatient.body.data.slots.every(
        (slot) => slot.durationMinutes === durationMinutes
      )
    ).toBe(true);

    const asAdmin = await postSearch(cookies.admin, {
      kpassId,
      date,
      patientId: String(users.patient._id),
    });

    expect(asAdmin.status).toBe(200);
    expect(asAdmin.body.data.slots.map((slot) => slot.startTime)).toEqual(
      expected
    );
  });

  it("rejects searching or booking for another patient", async () => {
    const search = await postSearch(cookies.outsider, {
      kpassId,
      date,
      patientId: String(users.patient._id),
    });
    const booking = await postBooking(cookies.outsider, {
      kpassId,
      date,
      startTime: firstStartTime,
      patientId: String(users.patient._id),
    });

    for (const res of [search, booking]) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("AUTH_FORBIDDEN");
    }
  });

  it("books a valid slot with a full snapshot", async () => {
    const res = await postBooking(cookies.patient, {
      kpassId,
      date,
      startTime: firstStartTime,
    });

    expect(res.status).toBe(201);

    const schedule = res.body.data.schedule;
    scheduleId = schedule.id;

    expect(schedule.date).toBe(date);
    expect(schedule.status).toBe("CONFIRMED");
    expect(schedule.startTime).toBe(firstStartTime);
    expect(schedule.endTime).toBe(bookingEndTime);
    expect(schedule.patientId).toBe(String(users.patient._id));
    expect(schedule.kpassId).toBe(kpassId);
    expect(schedule.patient).toEqual({
      id: String(users.patient._id),
      name: users.patient.name,
    });
    expect(schedule.kpass).toEqual({ id: kpassId, name: kpass.name });
    expect(schedule.steps).toHaveLength(durationMinutes / 15);

    expect(schedule.steps[0]).toEqual({
      order: 1,
      type: "SERVICE",
      resourceType: "DOCTOR",
      resourceUserId: String(users.doctor._id),
      startTime: firstStartTime,
      endTime: toTime(toMinutes(firstStartTime) + 15),
    });

    expect(schedule.steps[5]).toMatchObject({
      order: 3,
      type: "GAP",
      resourceType: null,
      resourceUserId: null,
      startTime: toTime(toMinutes(firstStartTime) + 75),
      endTime: toTime(toMinutes(firstStartTime) + 90),
    });

    expect(schedule.steps[14]).toMatchObject({
      order: 7,
      resourceType: "DOCTOR",
      resourceUserId: String(users.doctor._id),
      endTime: bookingEndTime,
    });

    const audit = await AuditLog.findOne({
      actorUserId: users.patient._id,
      action: AUDIT_ACTIONS.SCHEDULE_CREATED,
      entityId: scheduleId,
      "metadata.date": date,
    }).lean();

    expect(audit).toBeTruthy();
  });

  it("returns SCHEDULE_CONFLICT when booking an already-booked slot", async () => {
    const res = await postBooking(cookies.patient, {
      kpassId,
      date,
      startTime: firstStartTime,
    });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("SCHEDULE_CONFLICT");
  });

  it("stops offering overlapping slots after a booking", async () => {
    const remaining = expectedStarts(
      dayWindow,
      durationMinutes,
      toMinutes(bookingEndTime)
    );

    const res = await postSearch(cookies.patient, { kpassId, date });

    expect(res.status).toBe(200);
    expect(res.body.data.slots.map((slot) => slot.startTime)).toEqual(
      remaining
    );
    expect(remaining.length).toBeLessThan(
      expectedStarts(dayWindow, durationMinutes).length
    );
  });

  it("role-scopes lists and detail views", async () => {
    const asPatient = await request(app)
      .get(`/api/schedules?date=${date}`)
      .set("Cookie", cookies.patient);

    expect(asPatient.status).toBe(200);
    expect(asPatient.body.data.schedules.length).toBeGreaterThan(0);
    expect(
      asPatient.body.data.schedules.every(
        (schedule) => schedule.patientId === String(users.patient._id)
      )
    ).toBe(true);

    const asDoctor = await request(app)
      .get(`/api/schedules?date=${date}`)
      .set("Cookie", cookies.doctor);

    expect(asDoctor.status).toBe(200);
    expect(asDoctor.body.data.schedules.length).toBeGreaterThan(0);
    expect(
      asDoctor.body.data.schedules.every((schedule) =>
        schedule.steps.some(
          (step) => step.resourceUserId === String(users.doctor._id)
        )
      )
    ).toBe(true);

    const asOutsider = await request(app)
      .get(`/api/schedules?date=${date}`)
      .set("Cookie", cookies.outsider);

    expect(asOutsider.status).toBe(200);
    expect(asOutsider.body.data.schedules).toHaveLength(0);

    const own = await request(app)
      .get(`/api/schedules/${scheduleId}`)
      .set("Cookie", cookies.patient);

    expect(own.status).toBe(200);
    expect(own.body.data.schedule.id).toBe(scheduleId);

    const forbidden = await request(app)
      .get(`/api/schedules/${scheduleId}`)
      .set("Cookie", cookies.outsider);

    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe("AUTH_FORBIDDEN");

    const missing = await request(app)
      .get(`/api/schedules/${GHOST_ID}`)
      .set("Cookie", cookies.patient);

    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("SCHEDULE_NOT_FOUND");
  });

  it("cancels own schedule, frees the slot, and blocks non-owners", async () => {
    const byResourceUser = await request(app)
      .patch(`/api/schedules/${scheduleId}/cancel`)
      .set("Cookie", cookies.doctor);

    expect(byResourceUser.status).toBe(403);
    expect(byResourceUser.body.error.code).toBe("AUTH_FORBIDDEN");

    const cancelled = await request(app)
      .patch(`/api/schedules/${scheduleId}/cancel`)
      .set("Cookie", cookies.patient);

    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.schedule.status).toBe("CANCELLED");

    const audit = await AuditLog.findOne({
      actorUserId: users.patient._id,
      action: AUDIT_ACTIONS.SCHEDULE_CANCELLED,
      entityId: scheduleId,
    }).lean();

    expect(audit).toBeTruthy();

    const rebooked = await postBooking(cookies.patient, {
      kpassId,
      date,
      startTime: firstStartTime,
    });

    expect(rebooked.status).toBe(201);
    secondScheduleId = rebooked.body.data.schedule.id;

    const byAdmin = await request(app)
      .patch(`/api/schedules/${secondScheduleId}/cancel`)
      .set("Cookie", cookies.admin);

    expect(byAdmin.status).toBe(200);
    expect(byAdmin.body.data.schedule.status).toBe("CANCELLED");

    const again = await request(app)
      .patch(`/api/schedules/${secondScheduleId}/cancel`)
      .set("Cookie", cookies.admin);

    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("CONFLICT");
  });
});
