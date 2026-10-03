import { describe, expect, it } from "vitest";
import mongoose from "mongoose";
import { z } from "zod";
import { validate } from "../../middleware/validate.js";
import { env } from "../../config/env.js";
import { AuditLog } from "../AuditLog.js";
import { Availability } from "../Availability.js";
import { KPass } from "../KPass.js";
import { Schedule } from "../Schedule.js";
import { Settings } from "../Settings.js";
import { User } from "../User.js";

const MODELS = [User, KPass, Availability, Schedule, Settings, AuditLog];
const oid = () => new mongoose.Types.ObjectId();

describe("model integrity (strict mode, 2.8)", () => {
  it("declares strict: true on every schema", () => {
    for (const model of MODELS) {
      expect(model.schema.options.strict).toBe(true);
    }
  });

  it("drops unknown keys instead of persisting them", () => {
    for (const model of MODELS) {
      const doc = new model({ injectedField: "should not persist" });
      expect(doc.injectedField).toBeUndefined();
    }
  });

  it("keeps _id, role and timestamps out of validated request bodies", async () => {
    const middleware = validate({ body: z.object({ name: z.string().min(1) }) });
    const req = {
      body: {
        name: "Alice",
        _id: "64b000000000000000000000",
        role: "admin",
        passwordHash: "leak",
        createdAt: "2020-01-01",
        updatedAt: "2020-01-01",
      },
    };

    await new Promise((resolve, reject) => {
      middleware(req, null, (err) => (err ? reject(err) : resolve()));
    });

    expect(Object.keys(req.body)).toEqual(["name"]);
  });
});

describe("KPass model", () => {
  const base = () => ({ name: "Standard Treatment", createdBy: oid() });

  it("rejects durations that are not positive multiples of 15", async () => {
    const kpass = new KPass({
      ...base(),
      steps: [{ type: "SERVICE", resourceType: "DOCTOR", durationMinutes: 20 }],
    });

    await expect(kpass.validate()).rejects.toThrow(/multiple of 15/);
  });

  it("rejects a KPass without steps", async () => {
    const kpass = new KPass({ ...base(), steps: [] });

    await expect(kpass.validate()).rejects.toThrow();
  });

  it("rejects a SERVICE step without a resourceType", async () => {
    const kpass = new KPass({
      ...base(),
      steps: [{ type: "SERVICE", durationMinutes: 30 }],
    });

    await expect(kpass.validate()).rejects.toThrow(/resourceType/);
  });

  it("renumbers steps from array position so order is contiguous", async () => {
    const kpass = new KPass({
      ...base(),
      steps: [
        { order: 99, type: "GAP", durationMinutes: 30 },
        { order: 7, type: "GAP", durationMinutes: 15 },
        { order: 4, type: "GAP", durationMinutes: 15 },
      ],
    });

    await kpass.validate();

    expect(kpass.steps.map((step) => step.order)).toEqual([1, 2, 3]);
  });

  it("applies service and gap defaults per business rules 4-6", async () => {
    const kpass = new KPass({
      ...base(),
      steps: [
        { type: "SERVICE", resourceType: "DOCTOR", durationMinutes: 45 },
        { type: "GAP", durationMinutes: 30 },
      ],
    });

    await kpass.validate();

    expect(kpass.steps[0].requiresPatient).toBe(true);
    expect(kpass.steps[0].requiresResource).toBe(true);
    expect(kpass.steps[1]).toMatchObject({
      resourceType: null,
      requiresPatient: false,
      requiresResource: false,
    });
  });

  it("forces requiresResource on SERVICE steps even if input says false", async () => {
    const kpass = new KPass({
      ...base(),
      steps: [
        {
          type: "SERVICE",
          resourceType: "NMT",
          durationMinutes: 30,
          requiresResource: false,
        },
      ],
    });

    await kpass.validate();

    expect(kpass.steps[0].requiresResource).toBe(true);
  });

  it("preserves an explicitly resource-blocking GAP (section 5)", async () => {
    const kpass = new KPass({
      ...base(),
      steps: [
        {
          type: "GAP",
          durationMinutes: 15,
          resourceType: "NMT",
          requiresResource: true,
        },
      ],
    });

    await kpass.validate();

    expect(kpass.steps[0]).toMatchObject({
      resourceType: "NMT",
      requiresResource: true,
      requiresPatient: false,
    });
  });

  it("rejects a resource-blocking step without a resourceType", async () => {
    const kpass = new KPass({
      ...base(),
      steps: [{ type: "GAP", durationMinutes: 15, requiresResource: true }],
    });

    await expect(kpass.validate()).rejects.toThrow(/resource-blocking/);
  });

  it("exposes totalDurationMinutes and totalSlots as virtuals", async () => {
    const kpass = new KPass({
      ...base(),
      steps: [
        { type: "SERVICE", resourceType: "DOCTOR", durationMinutes: 45 },
        { type: "SERVICE", resourceType: "NMT", durationMinutes: 30 },
        { type: "GAP", durationMinutes: 30 },
        { type: "GAP", durationMinutes: 30 },
        { type: "SERVICE", resourceType: "SCAN", durationMinutes: 30 },
        { type: "SERVICE", resourceType: "SCAN", durationMinutes: 30 },
        { type: "SERVICE", resourceType: "DOCTOR", durationMinutes: 30 },
      ],
    });

    await kpass.validate();

    const json = kpass.toJSON();
    expect(json.totalDurationMinutes).toBe(225);
    expect(json.totalSlots).toBe(15);
  });
});

describe("Availability model", () => {
  const base = () => ({ userId: oid(), date: "2026-10-05" });

  it("rejects times that are not on the 15-minute grid", async () => {
    const doc = new Availability({
      ...base(),
      slots: [{ time: "09:20", available: true }],
    });

    await expect(doc.validate()).rejects.toThrow(/15-minute grid/);
  });

  it("rejects duplicate slot times", async () => {
    const doc = new Availability({
      ...base(),
      slots: [
        { time: "09:00", available: true },
        { time: "09:00", available: false },
      ],
    });

    await expect(doc.validate()).rejects.toThrow(/duplicate/);
  });

  it("rejects malformed or impossible dates", async () => {
    const doc = new Availability({ ...base(), date: "2026-02-30" });

    await expect(doc.validate()).rejects.toThrow(/YYYY-MM-DD/);
  });

  it("accepts a valid day", async () => {
    const doc = new Availability({
      ...base(),
      slots: [
        { time: "09:00", available: true },
        { time: "09:15", available: false },
      ],
    });

    await expect(doc.validate()).resolves.toBeUndefined();
  });

  it("has the unique (userId, date) index", () => {
    const entry = Availability.schema
      .indexes()
      .find(([keys]) => keys.userId === 1 && keys.date === 1);

    expect(entry).toBeDefined();
    expect(entry[1].unique).toBe(true);
  });
});

describe("Schedule model", () => {
  const snapshotStep = () => ({
    order: 1,
    type: "SERVICE",
    resourceType: "DOCTOR",
    resourceUserId: oid(),
    startTime: "09:00",
    endTime: "09:45",
  });

  const base = () => ({
    patientId: oid(),
    kpassId: oid(),
    date: "2026-10-05",
    startTime: "09:00",
    endTime: "12:45",
    status: "CONFIRMED",
    steps: [snapshotStep()],
  });

  it("rejects endTime before startTime", async () => {
    const doc = new Schedule({ ...base(), startTime: "12:00", endTime: "11:00" });

    await expect(doc.validate()).rejects.toThrow(/after startTime/);
  });

  it("rejects unknown statuses", async () => {
    const doc = new Schedule({ ...base(), status: "WHATEVER" });

    await expect(doc.validate()).rejects.toThrow(/not a valid enum/);
  });

  it("rejects snapshot step times that are off the grid", async () => {
    const doc = new Schedule({
      ...base(),
      steps: [{ ...snapshotStep(), startTime: "09:07" }],
    });

    await expect(doc.validate()).rejects.toThrow(/15-minute grid/);
  });

  it("accepts a full snapshot and defaults to REQUESTED", async () => {
    const doc = new Schedule({
      ...base(),
      status: undefined,
    });

    await expect(doc.validate()).resolves.toBeUndefined();
    expect(doc.status).toBe("REQUESTED");
    expect(doc.steps).toHaveLength(1);
    expect(doc.steps[0].resourceUserId).toBeDefined();
  });

  it("declares the indexes used by search and participant queries", () => {
    const keys = Schedule.schema.indexes().map(([index]) => index);

    expect(keys).toContainEqual({ date: 1 });
    expect(keys).toContainEqual({ patientId: 1, date: 1 });
    expect(keys).toContainEqual({ status: 1 });
    expect(keys).toContainEqual({ "steps.resourceUserId": 1, date: 1 });
  });
});

describe("Settings model", () => {
  it("fills working-hour defaults from the environment", async () => {
    const settings = new Settings({});

    await expect(settings.validate()).resolves.toBeUndefined();
    expect(settings.key).toBe("app");
    expect(settings.timezone).toBe(env.businessTimezone);
    expect(settings.defaultWindow.start).toBe(env.workingHours.start);
    expect(settings.workingHours.monday).toMatchObject({
      start: env.workingHours.start,
      end: env.workingHours.end,
      closed: false,
    });
  });

  it("rejects an invalid timezone", async () => {
    const settings = new Settings({ timezone: "Not/AZone" });

    await expect(settings.validate()).rejects.toThrow(/timezone/);
  });

  it("rejects off-grid working hours", async () => {
    const settings = new Settings({
      workingHours: { monday: { start: "09:07", end: "17:00" } },
    });

    await expect(settings.validate()).rejects.toThrow(/15-minute grid/);
  });

  it("rejects a window that ends before it starts", async () => {
    const settings = new Settings({
      workingHours: { monday: { start: "17:00", end: "09:00" } },
    });

    await expect(settings.validate()).rejects.toThrow(/end must be after start/);
  });

  it("allows marking a day closed", async () => {
    const settings = new Settings({
      workingHours: { sunday: { start: "09:00", end: "17:00", closed: true } },
    });

    await expect(settings.validate()).resolves.toBeUndefined();
    expect(settings.workingHours.sunday.closed).toBe(true);
  });
});

describe("AuditLog model", () => {
  it("accepts the documented audit actions without an actor", async () => {
    const doc = new AuditLog({ action: "LOGIN_FAILED", metadata: { email: "x@y.z" } });

    await expect(doc.validate()).resolves.toBeUndefined();
    expect(doc.actorUserId).toBeUndefined();
    expect(doc.metadata).toEqual({ email: "x@y.z" });
  });

  it("rejects undocumented actions", async () => {
    const doc = new AuditLog({ action: "DID_A_THING" });

    await expect(doc.validate()).rejects.toThrow(/not a valid enum/);
  });

  it("indexes createdAt for time-ordered audit lookups", () => {
    const keys = AuditLog.schema.indexes().map(([index]) => index);

    expect(keys).toContainEqual({ createdAt: -1 });
  });
});
