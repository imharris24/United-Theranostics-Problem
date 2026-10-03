import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import app from "../index.js";
import { env } from "../config/env.js";
import { AUDIT_ACTIONS } from "../config/constants.js";
import { fixDNSServers } from "../db.js";
import { AuditLog } from "../models/AuditLog.js";
import { Availability } from "../models/Availability.js";
import { KPass } from "../models/KPass.js";
import { Schedule } from "../models/Schedule.js";
import { Settings } from "../models/Settings.js";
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
let originalSettings;

function loginAs(email, password) {
  return request(app).post("/api/auth/login").send({ email, password });
}

function cookieFrom(res) {
  return res.headers["set-cookie"][0].split(";")[0];
}

describe("Settings, admin dashboard, diagnostics and audit API", () => {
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

    originalSettings = await Settings.findOne({ key: "app" }).lean();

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

    cookies = {};
    for (const key of ["admin", "doctor", "patient"]) {
      cookies[key] = cookieFrom(await loginAs(users[key].email, SEED_PASSWORD));
    }
  });

  afterAll(async () => {
    if (mongoose.connection.readyState === 1) {
      await Schedule.deleteMany({ date: { $in: [DIAG_DATE, FAR_DATE] } });

      for (const key of ["doctor", "nmt", "scan"]) {
        await Availability.deleteMany({ userId: users[key]._id, date: DIAG_DATE });
      }

      await AuditLog.deleteMany({ action: AUDIT_ACTIONS.ADMIN_UPDATED_SETTINGS });

      if (originalSettings) {
        await Settings.updateOne(
          { key: "app" },
          {
            $set: {
              timezone: originalSettings.timezone,
              workingHours: originalSettings.workingHours,
            },
          }
        );
      } else {
        await Settings.deleteMany({ key: "app" });
      }
    }
    await mongoose.disconnect();
  });

  it("rejects unauthenticated settings, dashboard, diagnostics and audit requests", async () => {
    const settings = await request(app).get("/api/settings");
    const dashboard = await request(app).get("/api/admin/dashboard");
    const diagnostics = await request(app)
      .post("/api/admin/diagnostics")
      .send({ kpassId, date: DIAG_DATE });
    const audit = await request(app).get("/api/audit");

    for (const res of [settings, dashboard, diagnostics, audit]) {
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

  it("rejects settings writes from non-admin users", async () => {
    const res = await request(app)
      .put("/api/settings")
      .set("Cookie", cookies.doctor)
      .send({ timezone: "UTC" });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("AUTH_FORBIDDEN");
  });

  it("rejects empty or malformed settings updates", async () => {
    const empty = await request(app)
      .put("/api/settings")
      .set("Cookie", cookies.admin)
      .send({});

    expect(empty.status).toBe(400);
    expect(empty.body.error.code).toBe("VALIDATION_ERROR");

    const inverted = await request(app)
      .put("/api/settings")
      .set("Cookie", cookies.admin)
      .send({
        workingHours: {
          monday: { start: "10:00", end: "09:00", closed: false },
        },
      });

    expect(inverted.status).toBe(400);
    expect(inverted.body.error.message).toContain("end must be after start");

    const badTimezone = await request(app)
      .put("/api/settings")
      .set("Cookie", cookies.admin)
      .send({ timezone: "Not/AZone" });

    expect(badTimezone.status).toBe(400);
    expect(badTimezone.body.error.message).toContain("valid IANA timezone");

    const offGrid = await request(app)
      .put("/api/settings")
      .set("Cookie", cookies.admin)
      .send({
        defaultWindow: { start: "09:07", end: "17:00" },
      });

    expect(offGrid.status).toBe(400);
    expect(offGrid.body.error.code).toBe("VALIDATION_ERROR");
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

  it("lets an admin update working hours and timezone with an audit entry", async () => {
    const res = await request(app)
      .put("/api/settings")
      .set("Cookie", cookies.admin)
      .send({
        timezone: "UTC",
        workingHours: {
          saturday: { start: "10:00", end: "14:00", closed: false },
        },
      });

    expect(res.status).toBe(200);
    expect(res.body.data.settings.timezone).toBe("UTC");
    expect(res.body.data.settings.workingHours.saturday).toEqual({
      start: "10:00",
      end: "14:00",
      closed: false,
    });

    const reread = await request(app)
      .get("/api/settings")
      .set("Cookie", cookies.admin);

    expect(reread.status).toBe(200);
    expect(reread.body.data.settings.timezone).toBe("UTC");
    expect(reread.body.data.settings.workingHours.saturday).toEqual({
      start: "10:00",
      end: "14:00",
      closed: false,
    });

    const audit = await AuditLog.findOne({
      actorUserId: users.admin._id,
      action: AUDIT_ACTIONS.ADMIN_UPDATED_SETTINGS,
    }).lean();

    expect(audit).toBeTruthy();
    expect(audit.metadata.fields).toEqual(
      expect.arrayContaining(["timezone", "workingHours.saturday"])
    );
  });

  it("lists audit entries for admins only", async () => {
    const forbidden = await request(app)
      .get("/api/audit")
      .set("Cookie", cookies.patient);

    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe("AUTH_FORBIDDEN");

    const res = await request(app)
      .get("/api/audit")
      .set("Cookie", cookies.admin);

    expect(res.status).toBe(200);
    expect(res.body.data.page).toBe(1);
    expect(res.body.data.limit).toBe(20);
    expect(res.body.data.total).toBeGreaterThanOrEqual(1);
    expect(res.body.data.entries.length).toBeGreaterThanOrEqual(1);

    const [first] = res.body.data.entries;
    expect(first.id).toMatch(/^[0-9a-fA-F]{24}$/);
    expect(typeof first.action).toBe("string");
    expect(first.createdAt).toBeTruthy();

    const filtered = await request(app)
      .get(`/api/audit?action=${AUDIT_ACTIONS.ADMIN_UPDATED_SETTINGS}`)
      .set("Cookie", cookies.admin);

    expect(filtered.status).toBe(200);
    expect(filtered.body.data.entries.length).toBeGreaterThanOrEqual(1);
    expect(
      filtered.body.data.entries.every(
        (entry) => entry.action === AUDIT_ACTIONS.ADMIN_UPDATED_SETTINGS
      )
    ).toBe(true);
    expect(
      filtered.body.data.entries.every((entry) => entry.actor?.role === "admin")
    ).toBe(true);
  });

  it("paginates audit entries and validates query parameters", async () => {
    const paged = await request(app)
      .get("/api/audit?page=1&limit=1")
      .set("Cookie", cookies.admin);

    expect(paged.status).toBe(200);
    expect(paged.body.data.entries.length).toBeLessThanOrEqual(1);

    if (paged.body.data.total >= 2) {
      const next = await request(app)
        .get("/api/audit?page=2&limit=1")
        .set("Cookie", cookies.admin);

      expect(next.status).toBe(200);

      const firstId = paged.body.data.entries[0]?.id;
      const secondId = next.body.data.entries[0]?.id;
      if (firstId && secondId) {
        expect(secondId).not.toBe(firstId);
      }
    }

    const badPage = await request(app)
      .get("/api/audit?page=0")
      .set("Cookie", cookies.admin);

    expect(badPage.status).toBe(400);
    expect(badPage.body.error.code).toBe("VALIDATION_ERROR");

    const badLimit = await request(app)
      .get("/api/audit?limit=101")
      .set("Cookie", cookies.admin);

    expect(badLimit.status).toBe(400);

    const badAction = await request(app)
      .get("/api/audit?action=NOT_AN_ACTION")
      .set("Cookie", cookies.admin);

    expect(badAction.status).toBe(400);
  });
});
