import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import app from "../index.js";
import { env } from "../config/env.js";
import { AUDIT_ACTIONS } from "../config/constants.js";
import { fixDNSServers } from "../db.js";
import { AuditLog } from "../models/AuditLog.js";
import { KPass } from "../models/KPass.js";
import { Schedule } from "../models/Schedule.js";
import { User } from "../models/User.js";

const PASSWORD = "KPassTest123!";
const ADMIN_EMAIL = "kpass-admin@unitedtheranostics.test";
const USER_EMAIL = "kpass-doctor@unitedtheranostics.test";
const TEST_EMAILS = [ADMIN_EMAIL, USER_EMAIL];
const GHOST_ID = "0123456789abcdef01234567";

const VALID_STEPS = [
  { type: "SERVICE", resourceType: "DOCTOR", durationMinutes: 45, order: 9 },
  { type: "GAP", durationMinutes: 30, order: 3 },
  {
    type: "SERVICE",
    resourceType: "NMT",
    durationMinutes: 30,
    requiresPatient: false,
  },
];

let adminUser;
let doctorUser;
let adminCookie;
let doctorCookie;
let kpassId;
let inactiveKpassId;

function loginAs(email, password) {
  return request(app).post("/api/auth/login").send({ email, password });
}

function cookieFrom(res) {
  return res.headers["set-cookie"][0].split(";")[0];
}

function kpassPayload(overrides = {}) {
  return {
    name: "KP API Test Pathway",
    description: "Fixture for KPass API tests",
    steps: VALID_STEPS,
    ...overrides,
  };
}

describe("KPass API", () => {
  beforeAll(async () => {
    fixDNSServers();
    await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 5000 });

    await User.deleteMany({ email: { $in: TEST_EMAILS } });
    await KPass.deleteMany({ name: { $regex: "^KP API Test" } });

    adminUser = await User.create({
      name: "KPass Test Admin",
      email: ADMIN_EMAIL,
      passwordHash: bcrypt.hashSync(PASSWORD, 10),
      role: "admin",
    });
    doctorUser = await User.create({
      name: "KPass Test Doctor",
      email: USER_EMAIL,
      passwordHash: bcrypt.hashSync(PASSWORD, 10),
      role: "doctor",
    });

    adminCookie = cookieFrom(await loginAs(ADMIN_EMAIL, PASSWORD));
    doctorCookie = cookieFrom(await loginAs(USER_EMAIL, PASSWORD));
  });

  afterAll(async () => {
    if (mongoose.connection.readyState === 1) {
      const users = await User.find({ email: { $in: TEST_EMAILS } }).select("_id");
      const ids = users.map((user) => user._id);
      const kpasses = await KPass.find({
        $or: [{ createdBy: { $in: ids } }, { name: { $regex: "^KP API Test" } }],
      }).select("_id");
      const kpassIds = kpasses.map((kpass) => kpass._id);

      await Schedule.deleteMany({
        $or: [{ kpassId: { $in: kpassIds } }, { patientId: { $in: ids } }],
      });
      await KPass.deleteMany({
        $or: [{ createdBy: { $in: ids } }, { name: { $regex: "^KP API Test" } }],
      });
      await AuditLog.deleteMany({ actorUserId: { $in: ids } });
      await User.deleteMany({ email: { $in: TEST_EMAILS } });
    }
    await mongoose.disconnect();
  });

  it("rejects non-admin writes with AUTH_FORBIDDEN", async () => {
    const post = await request(app)
      .post("/api/kpasses")
      .set("Cookie", doctorCookie)
      .send(kpassPayload());
    const patch = await request(app)
      .patch(`/api/kpasses/${GHOST_ID}`)
      .set("Cookie", doctorCookie)
      .send({ name: "Nope" });
    const remove = await request(app)
      .delete(`/api/kpasses/${GHOST_ID}`)
      .set("Cookie", doctorCookie);

    for (const res of [post, patch, remove]) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("AUTH_FORBIDDEN");
    }
  });

  it("creates a KPass with server-side normalization and totals", async () => {
    const res = await request(app)
      .post("/api/kpasses")
      .set("Cookie", adminCookie)
      .send(kpassPayload());

    expect(res.status).toBe(201);
    const kpass = res.body.data.kpass;
    kpassId = kpass.id;

    expect(kpass.name).toBe("KP API Test Pathway");
    expect(kpass.steps.map((step) => step.order)).toEqual([1, 2, 3]);

    const [doctorStep, gapStep, nmtStep] = kpass.steps;
    expect(doctorStep).toMatchObject({
      type: "SERVICE",
      resourceType: "DOCTOR",
      requiresPatient: true,
      requiresResource: true,
    });
    expect(gapStep).toMatchObject({
      type: "GAP",
      resourceType: null,
      requiresPatient: false,
      requiresResource: false,
    });
    expect(nmtStep).toMatchObject({
      type: "SERVICE",
      resourceType: "NMT",
      requiresPatient: false,
      requiresResource: true,
    });

    expect(kpass.totalDurationMinutes).toBe(105);
    expect(kpass.totalSlots).toBe(7);
    expect(kpass.isActive).toBe(true);

    const audit = await AuditLog.findOne({
      actorUserId: adminUser._id,
      action: AUDIT_ACTIONS.ADMIN_CREATED_KPASS,
      entityId: kpassId,
    }).lean();

    expect(audit).toBeTruthy();
    expect(audit.entityType).toBe("KPass");
  });

  it("rejects a 20-minute duration even though the frontend may have sent it", async () => {
    const res = await request(app)
      .post("/api/kpasses")
      .set("Cookie", adminCookie)
      .send(
        kpassPayload({
          name: "KP API Test Bad Duration",
          steps: [{ type: "SERVICE", resourceType: "DOCTOR", durationMinutes: 20 }],
        })
      );

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.message).toContain("multiple of 15");
  });

  it("rejects malformed step payloads", async () => {
    const noResource = await request(app)
      .post("/api/kpasses")
      .set("Cookie", adminCookie)
      .send(
        kpassPayload({
          name: "KP API Test No Resource",
          steps: [{ type: "SERVICE", durationMinutes: 30 }],
        })
      );

    const gapWithResource = await request(app)
      .post("/api/kpasses")
      .set("Cookie", adminCookie)
      .send(
        kpassPayload({
          name: "KP API Test Gap Resource",
          steps: [
            { type: "GAP", resourceType: "DOCTOR", durationMinutes: 30 },
          ],
        })
      );

    const noSteps = await request(app)
      .post("/api/kpasses")
      .set("Cookie", adminCookie)
      .send(kpassPayload({ name: "KP API Test No Steps", steps: [] }));

    for (const res of [noResource, gapWithResource, noSteps]) {
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    }

    const saved = await KPass.find({ name: { $regex: "^KP API Test" } }).countDocuments();
    expect(saved).toBe(1);
  });

  it("lists active KPasses for users and everything for admins", async () => {
    const inactive = await KPass.create({
      name: "KP API Test Inactive",
      steps: [{ type: "GAP", durationMinutes: 15 }],
      createdBy: adminUser._id,
      isActive: false,
    });
    inactiveKpassId = String(inactive._id);

    const asUser = await request(app)
      .get("/api/kpasses")
      .set("Cookie", doctorCookie);
    expect(asUser.status).toBe(200);
    const userIds = asUser.body.data.kpasses.map((kpass) => kpass.id);
    expect(userIds).toContain(kpassId);
    expect(userIds).not.toContain(inactiveKpassId);
    expect(
      asUser.body.data.kpasses.every((kpass) => kpass.isActive === true)
    ).toBe(true);
    expect(
      asUser.body.data.kpasses.every(
        (kpass) => typeof kpass.totalDurationMinutes === "number"
      )
    ).toBe(true);

    const asAdmin = await request(app)
      .get("/api/kpasses")
      .set("Cookie", adminCookie);
    expect(asAdmin.status).toBe(200);
    const adminIds = asAdmin.body.data.kpasses.map((kpass) => kpass.id);
    expect(adminIds).toContain(kpassId);
    expect(adminIds).toContain(inactiveKpassId);
  });

  it("returns KPASS_NOT_FOUND for missing and inactive ids", async () => {
    const active = await request(app)
      .get(`/api/kpasses/${kpassId}`)
      .set("Cookie", doctorCookie);
    expect(active.status).toBe(200);
    expect(active.body.data.kpass.id).toBe(kpassId);

    const missing = await request(app)
      .get(`/api/kpasses/${GHOST_ID}`)
      .set("Cookie", doctorCookie);
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("KPASS_NOT_FOUND");

    const inactive = await request(app)
      .get(`/api/kpasses/${inactiveKpassId}`)
      .set("Cookie", adminCookie);
    expect(inactive.status).toBe(404);
    expect(inactive.body.error.code).toBe("KPASS_NOT_FOUND");
  });

  it("updates via PATCH with recomputed totals and an audit entry", async () => {
    const res = await request(app)
      .patch(`/api/kpasses/${kpassId}`)
      .set("Cookie", adminCookie)
      .send({
        name: "KP API Test Renamed",
        steps: [{ type: "SERVICE", resourceType: "SCAN", durationMinutes: 60 }],
      });

    expect(res.status).toBe(200);
    expect(res.body.data.kpass.name).toBe("KP API Test Renamed");
    expect(res.body.data.kpass.totalDurationMinutes).toBe(60);
    expect(res.body.data.kpass.totalSlots).toBe(4);
    expect(res.body.data.kpass.steps).toHaveLength(1);

    const audit = await AuditLog.findOne({
      actorUserId: adminUser._id,
      action: AUDIT_ACTIONS.ADMIN_UPDATED_KPASS,
      entityId: kpassId,
    }).lean();

    expect(audit).toBeTruthy();

    const empty = await request(app)
      .patch(`/api/kpasses/${kpassId}`)
      .set("Cookie", adminCookie)
      .send({});

    expect(empty.status).toBe(400);
    expect(empty.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("leaves existing schedule snapshots untouched by edits and deletion", async () => {
    const schedule = await Schedule.create({
      patientId: doctorUser._id,
      kpassId,
      date: "2026-11-20",
      startTime: "09:00",
      endTime: "10:15",
      status: "CONFIRMED",
      steps: [
        {
          order: 1,
          type: "SERVICE",
          resourceType: "DOCTOR",
          startTime: "09:00",
          endTime: "10:15",
        },
      ],
    });
    const before = JSON.parse(JSON.stringify(schedule.steps));

    const patch = await request(app)
      .patch(`/api/kpasses/${kpassId}`)
      .set("Cookie", adminCookie)
      .send({
        steps: [
          { type: "SERVICE", resourceType: "DOCTOR", durationMinutes: 30 },
          { type: "GAP", durationMinutes: 15 },
        ],
      });
    expect(patch.status).toBe(200);

    const afterPatch = await Schedule.findById(schedule._id).lean();
    expect(JSON.parse(JSON.stringify(afterPatch.steps))).toEqual(before);
    expect(afterPatch.status).toBe("CONFIRMED");

    const remove = await request(app)
      .delete(`/api/kpasses/${kpassId}`)
      .set("Cookie", adminCookie);
    expect(remove.status).toBe(200);
    expect(remove.body.data.deleted).toBe(true);

    const afterDelete = await Schedule.findById(schedule._id).lean();
    expect(afterDelete).toBeTruthy();
    expect(JSON.parse(JSON.stringify(afterDelete.steps))).toEqual(before);
  });

  it("hides a deactivated KPass from users while admins still see it", async () => {
    const asUser = await request(app)
      .get("/api/kpasses")
      .set("Cookie", doctorCookie);
    expect(asUser.body.data.kpasses.map((kpass) => kpass.id)).not.toContain(
      kpassId
    );

    const asAdmin = await request(app)
      .get("/api/kpasses")
      .set("Cookie", adminCookie);
    const listed = asAdmin.body.data.kpasses.find(
      (kpass) => kpass.id === kpassId
    );
    expect(listed).toBeTruthy();
    expect(listed.isActive).toBe(false);

    const direct = await request(app)
      .get(`/api/kpasses/${kpassId}`)
      .set("Cookie", adminCookie);
    expect(direct.status).toBe(404);
    expect(direct.body.error.code).toBe("KPASS_NOT_FOUND");
  });
});
