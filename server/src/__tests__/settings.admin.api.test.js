import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import app from "../index.js";
import { env } from "../config/env.js";
import { fixDNSServers } from "../db.js";
import { Availability } from "../models/Availability.js";
import { KPass } from "../models/KPass.js";
import { Schedule } from "../models/Schedule.js";
import { User } from "../models/User.js";
import { generateSlots } from "../utils/time.js";

const SEED_PASSWORD = "Theranostics123!";
const SEEDED_EMAILS = {
  admin: "admin@unitedtheranostics.com",
  doctor: "doctor@unitedtheranostics.com",
  patient: "patient@unitedtheranostics.com",
  nmt: "nmt@unitedtheranostics.com",
  scan: "scan@unitedtheranostics.com",
};
const DIAG_DATE = "2026-11-17";
const FAR_DATE = "2030-01-07";
const GHOST_ID = "0123456789abcdef01234567";

let users;
let cookies;
let kpassId;

function loginAs(email, password) {
  return request(app).post("/api/auth/login").send({ email, password });
}

function cookieFrom(res) {
  return res.headers["set-cookie"][0].split(";")[0];
}

describe("Settings, admin dashboard and diagnostics API", () => {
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

    const kpass = await KPass.findOne({
      name: "Example Theranostics Pathway",
      isActive: true,
    }).lean();

    if (!kpass) {
      throw new Error("Seeded KPass missing - run `npm run seed -w server` first");
    }

    kpassId = String(kpass._id);

    await Schedule.deleteMany({ date: { $in: [DIAG_DATE, FAR_DATE] } });

    for (const key of ["doctor", "nmt", "scan"]) {
      await Availability.deleteMany({ userId: users[key]._id, date: DIAG_DATE });
      await Availability.create({
        userId: users[key]._id,
        date: DIAG_DATE,
        slots: generateSlots("09:00", "17:00").map((time) => ({
          time,
          available: true,
        })),
      });
    }

    await Availability.deleteMany({ userId: users.patient._id, date: DIAG_DATE });
    await Availability.create({
      userId: users.patient._id,
      date: DIAG_DATE,
      slots: generateSlots("09:00", "17:00").map((time) => ({
        time,
        available: false,
      })),
    });

    cookies = {};
    for (const key of ["admin", "doctor", "patient"]) {
      cookies[key] = cookieFrom(await loginAs(users[key].email, SEED_PASSWORD));
    }
  });

  afterAll(async () => {
    if (mongoose.connection.readyState === 1) {
      await Schedule.deleteMany({ date: { $in: [DIAG_DATE, FAR_DATE] } });

      for (const key of ["doctor", "nmt", "scan", "patient"]) {
        await Availability.deleteMany({ userId: users[key]._id, date: DIAG_DATE });
      }
    }
    await mongoose.disconnect();
  });

  it("rejects unauthenticated settings, dashboard and diagnostics requests", async () => {
    const settings = await request(app).get("/api/settings");
    const dashboard = await request(app).get("/api/admin/dashboard");
    const diagnostics = await request(app)
      .post("/api/admin/diagnostics")
      .send({ kpassId, date: DIAG_DATE });

    for (const res of [settings, dashboard, diagnostics]) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("AUTH_UNAUTHORIZED");
    }
  });

  it("lets admins list active users for availability and diagnostics pickers", async () => {
    const res = await request(app)
      .get("/api/admin/users")
      .set("Cookie", cookies.admin);

    expect(res.status).toBe(200);

    const list = res.body.data.users;
    expect(Array.isArray(list)).toBe(true);
    expect(list.length).toBeGreaterThanOrEqual(5);
    expect(list.map((user) => user.role)).toContain("admin");
    expect(list.map((user) => user.role)).toContain("patient");

    for (const user of list) {
      expect(user).toMatchObject({
        id: expect.any(String),
        name: expect.any(String),
        email: expect.any(String),
        role: expect.any(String),
      });
    }
  });

  it("rejects user listing from non-admin users", async () => {
    const res = await request(app)
      .get("/api/admin/users")
      .set("Cookie", cookies.doctor);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("AUTH_FORBIDDEN");
  });

  it("returns working hours and timezone to any authenticated user", async () => {
    const res = await request(app)
      .get("/api/settings")
      .set("Cookie", cookies.patient);

    expect(res.status).toBe(200);

    const { settings } = res.body.data;
    const days = [
      "monday",
      "tuesday",
      "wednesday",
      "thursday",
      "friday",
      "saturday",
      "sunday",
    ];

    expect(typeof settings.timezone).toBe("string");
    for (const day of days) {
      expect(settings.workingHours[day]).toMatchObject({
        start: expect.stringMatching(/^\d{2}:\d{2}$/),
        end: expect.stringMatching(/^\d{2}:\d{2}$/),
        closed: expect.any(Boolean),
      });
    }
  });

  it("has no settings write endpoint", async () => {
    const res = await request(app)
      .put("/api/settings")
      .set("Cookie", cookies.admin)
      .send({ timezone: "UTC" });

    expect(res.status).toBe(404);
  });

  it("aggregates admin dashboard counters", async () => {
    const forbidden = await request(app)
      .get("/api/admin/dashboard")
      .set("Cookie", cookies.patient);

    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe("AUTH_FORBIDDEN");

    const res = await request(app)
      .get("/api/admin/dashboard")
      .set("Cookie", cookies.admin);

    expect(res.status).toBe(200);

    const { dashboard } = res.body.data;
    expect(dashboard.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(typeof dashboard.timezone).toBe("string");
    expect(dashboard.activeKpasses).toBeGreaterThanOrEqual(1);
    expect(dashboard.todaySchedules).toBeGreaterThanOrEqual(0);
    expect(dashboard.upcomingAppointments).toBeGreaterThanOrEqual(0);
    expect(dashboard.conflicts).toBeGreaterThanOrEqual(0);
  });

  it("counts resource conflicts on the dashboard", async () => {
    const doctorId = users.doctor._id;
    const mk = (start, end) =>
      Schedule.create({
        patientId: new mongoose.Types.ObjectId(),
        kpassId: new mongoose.Types.ObjectId(),
        date: FAR_DATE,
        startTime: start,
        endTime: end,
        status: "CONFIRMED",
        steps: [
          {
            order: 1,
            type: "SERVICE",
            resourceType: "DOCTOR",
            resourceUserId: doctorId,
            startTime: start,
            endTime: end,
          },
        ],
      });

    await mk("09:00", "12:45");
    await mk("09:15", "13:00");

    try {
      const res = await request(app)
        .get("/api/admin/dashboard")
        .set("Cookie", cookies.admin);

      expect(res.status).toBe(200);
      expect(res.body.data.dashboard.conflicts).toBeGreaterThanOrEqual(1);
    } finally {
      await Schedule.deleteMany({ date: FAR_DATE });
    }
  });

  it("runs diagnostics with rejected candidates and reasons", async () => {
    const forbidden = await request(app)
      .post("/api/admin/diagnostics")
      .set("Cookie", cookies.patient)
      .send({ kpassId, date: DIAG_DATE });

    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe("AUTH_FORBIDDEN");

    const missing = await request(app)
      .post("/api/admin/diagnostics")
      .set("Cookie", cookies.admin)
      .send({ kpassId: GHOST_ID, date: DIAG_DATE });

    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("KPASS_NOT_FOUND");

    const res = await request(app)
      .post("/api/admin/diagnostics")
      .set("Cookie", cookies.admin)
      .send({ kpassId, date: DIAG_DATE });

    expect(res.status).toBe(200);

    const { diagnostics } = res.body.data;
    expect(diagnostics.date).toBe(DIAG_DATE);
    expect(diagnostics.window).toEqual({ start: "09:00", end: "17:00" });
    expect(diagnostics.kpass).toEqual({ id: kpassId, name: expect.any(String) });
    expect(diagnostics.slots).toHaveLength(18);
    expect(diagnostics.rejected).toHaveLength(15);
    expect(
      diagnostics.rejected.every(
        (candidate) =>
          candidate.valid === false && candidate.reason?.type !== undefined
      )
    ).toBe(true);
    expect(
      diagnostics.rejected.some(
        (candidate) => candidate.reason.type === "OUTSIDE_WORKING_HOURS"
      )
    ).toBe(true);
  });

  it("explains patient unavailability in diagnostics", async () => {
    const res = await request(app)
      .post("/api/admin/diagnostics")
      .set("Cookie", cookies.admin)
      .send({ kpassId, date: DIAG_DATE, patientId: String(users.patient._id) });

    expect(res.status).toBe(200);

    const { diagnostics } = res.body.data;
    expect(diagnostics.slots).toHaveLength(0);
    expect(diagnostics.rejected).toHaveLength(33);
    expect(
      diagnostics.rejected.some(
        (candidate) =>
          candidate.reason.type === "RESOURCE_UNAVAILABLE" &&
          candidate.reason.resource === "PATIENT"
      )
    ).toBe(true);
  });
});
