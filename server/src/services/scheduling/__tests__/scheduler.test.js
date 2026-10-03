import { describe, expect, it } from "vitest";
import { generateSlots } from "../../../utils/time.js";
import { buildAvailabilityMap } from "../availability.service.js";
import { expandKPassIntoSlots } from "../kpass.service.js";
import {
  findAvailableSchedules,
  getWorkingHoursWindow,
} from "../scheduler.service.js";

const DATE = "2026-10-05";
const WINDOW = { start: "09:00", end: "17:00" };

const KPASS = {
  name: "Example Theranostics Pathway",
  steps: [
    { order: 1, type: "SERVICE", resourceType: "DOCTOR", durationMinutes: 45 },
    { order: 2, type: "SERVICE", resourceType: "NMT", durationMinutes: 30 },
    { order: 3, type: "GAP", durationMinutes: 30, resourceType: null },
    { order: 4, type: "GAP", durationMinutes: 30, resourceType: null },
    { order: 5, type: "SERVICE", resourceType: "SCAN", durationMinutes: 30 },
    { order: 6, type: "SERVICE", resourceType: "SCAN", durationMinutes: 30 },
    { order: 7, type: "SERVICE", resourceType: "DOCTOR", durationMinutes: 30 },
  ],
};

function openDay() {
  const day = {};
  for (const time of generateSlots(WINDOW.start, WINDOW.end)) {
    day[time] = { available: true };
  }
  return day;
}

function allAvailable() {
  return {
    DOCTOR: openDay(),
    NMT: openDay(),
    SCAN: openDay(),
    patient: openDay(),
  };
}

function closeSlots(availability, resourceType, times) {
  for (const time of times) {
    availability[resourceType][time] = { available: false };
  }
}

function run(overrides = {}) {
  return findAvailableSchedules({
    kpass: KPASS,
    date: DATE,
    scheduleStart: WINDOW.start,
    scheduleEnd: WINDOW.end,
    availability: allAvailable(),
    existingSchedules: [],
    patientId: "patient-1",
    ...overrides,
  });
}

function hasStart(results, startTime) {
  return results.some((result) => result.startTime === startTime);
}

function captureError(fn) {
  try {
    fn();
    return null;
  } catch (err) {
    return err;
  }
}

describe("expandKPassIntoSlots", () => {
  it("expands every step into ordered 15-minute slots with an absolute offset", () => {
    const slots = expandKPassIntoSlots(KPASS);

    expect(slots).toHaveLength(15);
    expect(slots.map((slot) => slot.offset)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14,
    ]);
    expect(slots.map((slot) => slot.stepOrder)).toEqual([
      1, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7,
    ]);

    expect(slots[0]).toMatchObject({
      type: "SERVICE",
      resourceType: "DOCTOR",
      requiresPatient: true,
      requiresResource: true,
    });
    expect(slots[5]).toMatchObject({
      type: "GAP",
      resourceType: null,
      requiresPatient: false,
      requiresResource: false,
    });
  });

  it("preserves step order exactly across the expansion", () => {
    const slots = expandKPassIntoSlots(KPASS);
    const seenOrders = [...new Set(slots.map((slot) => slot.stepOrder))];

    expect(seenOrders).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("throws INVALID_DURATION for a duration that is not a multiple of 15", () => {
    const invalid = {
      steps: [{ order: 1, type: "SERVICE", resourceType: "DOCTOR", durationMinutes: 20 }],
    };

    const error = captureError(() => expandKPassIntoSlots(invalid));

    expect(error).not.toBeNull();
    expect(error.code).toBe("INVALID_DURATION");
    expect(error.status).toBe(400);
  });

  it("throws INVALID_DURATION for non-positive durations", () => {
    const invalid = {
      steps: [{ order: 1, type: "GAP", durationMinutes: 0 }],
    };

    const error = captureError(() => expandKPassIntoSlots(invalid));

    expect(error).not.toBeNull();
    expect(error.code).toBe("INVALID_DURATION");
  });
});

describe("buildAvailabilityMap", () => {
  it("defaults every missing slot to available and honors explicit closures", () => {
    const records = [
      {
        userId: "u1",
        slots: [
          { time: "09:00", available: true },
          { time: "09:15", available: false },
        ],
      },
    ];

    const map = buildAvailabilityMap({
      records,
      userIds: ["u1", "u2"],
      window: { start: "09:00", end: "10:00" },
    });

    expect(map.u1["09:00"]).toEqual({ available: true });
    expect(map.u1["09:15"]).toEqual({ available: false });
    expect(map.u1["09:30"]).toEqual({ available: true });
    expect(map.u2["09:00"]).toEqual({ available: true });
    expect(map.u3).toBeUndefined();
  });
});

describe("getWorkingHoursWindow", () => {
  const settings = {
    workingHours: {
      monday: { start: "09:00", end: "17:00", closed: false },
      tuesday: { start: "09:00", end: "17:00", closed: true },
    },
  };

  it("returns the configured window for the date's weekday", () => {
    expect(getWorkingHoursWindow(settings, "2026-10-05")).toEqual({
      start: "09:00",
      end: "17:00",
    });
  });

  it("returns null on closed days and invalid dates", () => {
    expect(getWorkingHoursWindow(settings, "2026-10-06")).toBeNull();
    expect(getWorkingHoursWindow(settings, "2026-02-30")).toBeNull();
    expect(getWorkingHoursWindow(undefined, "2026-10-05")).toBeNull();
  });
});

describe("findAvailableSchedules", () => {
  it("returns schedules when every required slot is available", () => {
    const results = run();

    expect(results).toHaveLength(18);
    expect(results[0]).toMatchObject({
      startTime: "09:00",
      endTime: "12:45",
      durationMinutes: 225,
    });
    expect(results[results.length - 1]).toMatchObject({
      startTime: "13:15",
      endTime: "17:00",
    });
    expect(results[0].steps).toHaveLength(15);
    expect(results[0].steps[0]).toMatchObject({
      order: 1,
      type: "SERVICE",
      resourceType: "DOCTOR",
      startTime: "09:00",
      endTime: "09:15",
    });
    expect(results[0].steps[14]).toMatchObject({
      order: 7,
      startTime: "12:30",
      endTime: "12:45",
    });
  });

  it("rejects a candidate when the doctor is unavailable in one required slot", () => {
    const availability = allAvailable();
    closeSlots(availability, "DOCTOR", ["09:15"]);

    const results = run({ availability });

    expect(hasStart(results, "09:00")).toBe(false);
    expect(hasStart(results, "09:15")).toBe(false);
    expect(hasStart(results, "09:30")).toBe(true);
  });

  it("rejects a candidate when the NMT is unavailable in one required slot", () => {
    const availability = allAvailable();
    closeSlots(availability, "NMT", ["09:45"]);

    const results = run({ availability });

    expect(hasStart(results, "09:00")).toBe(false);
    expect(hasStart(results, "09:15")).toBe(true);
  });

  it("rejects a candidate when the scan resource is unavailable in one required slot", () => {
    const availability = allAvailable();
    closeSlots(availability, "SCAN", ["11:15"]);

    const results = run({ availability });

    expect(hasStart(results, "09:00")).toBe(false);
    expect(hasStart(results, "09:15")).toBe(true);
  });

  it("rejects a candidate when the patient is unavailable during a service step", () => {
    const availability = allAvailable();
    closeSlots(availability, "patient", ["09:00"]);

    const results = run({ availability });

    expect(hasStart(results, "09:00")).toBe(false);
    expect(hasStart(results, "09:15")).toBe(true);
  });

  it("keeps a candidate valid when the patient is unavailable during a gap", () => {
    const availability = allAvailable();
    closeSlots(availability, "patient", ["10:15"]);

    const results = run({ availability });

    expect(hasStart(results, "09:00")).toBe(true);
  });

  it("rejects candidates that extend past the working-hours window", () => {
    const results = run();

    for (const result of results) {
      expect(result.endTime <= "17:00").toBe(true);
    }
    expect(hasStart(results, "13:15")).toBe(true);
    expect(hasStart(results, "13:30")).toBe(false);
    expect(hasStart(results, "14:00")).toBe(false);
  });

  it("returns nothing when the KPass cannot fit inside the window", () => {
    const results = run({ scheduleEnd: "12:00" });

    expect(results).toEqual([]);
  });

  it("returns all valid start times in ascending order", () => {
    const results = run();
    const startTimes = results.map((result) => result.startTime);

    const sorted = [...startTimes].sort((a, b) => a.localeCompare(b));
    expect(startTimes).toEqual(sorted);
    expect(startTimes).toContain("09:15");
    expect(startTimes).toContain("10:30");
    expect(startTimes.length).toBeGreaterThan(1);
  });

  it("rejects candidates overlapping an existing resource booking", () => {
    const existingSchedules = [
      {
        date: DATE,
        status: "CONFIRMED",
        patientId: "patient-2",
        startTime: "09:00",
        endTime: "10:00",
        steps: [
          {
            order: 1,
            type: "SERVICE",
            resourceType: "DOCTOR",
            startTime: "09:00",
            endTime: "10:00",
          },
        ],
      },
    ];

    const results = run({ existingSchedules });

    expect(hasStart(results, "09:00")).toBe(false);
    expect(hasStart(results, "09:45")).toBe(false);
    expect(hasStart(results, "10:00")).toBe(true);
  });

  it("ignores cancelled schedules when checking conflicts", () => {
    const existingSchedules = [
      {
        date: DATE,
        status: "CANCELLED",
        patientId: "patient-2",
        startTime: "09:00",
        endTime: "10:00",
        steps: [
          {
            order: 1,
            type: "SERVICE",
            resourceType: "DOCTOR",
            startTime: "09:00",
            endTime: "10:00",
          },
        ],
      },
    ];

    const results = run({ existingSchedules });

    expect(hasStart(results, "09:00")).toBe(true);
  });

  it("rejects every candidate when the patient already has a booking that day", () => {
    const existingSchedules = [
      {
        date: DATE,
        status: "CONFIRMED",
        patientId: "patient-1",
        startTime: "09:00",
        endTime: "17:00",
        steps: [],
      },
    ];

    const results = run({ existingSchedules });

    expect(results).toEqual([]);
  });

  it("explains rejected candidates with a diagnostic reason when asked", () => {
    const availability = allAvailable();
    closeSlots(availability, "SCAN", ["11:15"]);

    const results = run({ availability, includeRejected: true });

    expect(results).toHaveLength(33);

    const rejected = results.filter((result) => !result.valid);
    expect(rejected.length).toBeGreaterThan(0);

    const scanFailure = results.find(
      (result) =>
        !result.valid &&
        result.reason?.type === "RESOURCE_UNAVAILABLE" &&
        result.reason?.resource === "SCAN" &&
        result.reason?.time === "11:15"
    );
    expect(scanFailure).toBeDefined();
    expect(scanFailure.startTime).toBe("09:00");

    const outside = results.find(
      (result) => result.reason?.type === "OUTSIDE_WORKING_HOURS"
    );
    expect(outside).toBeDefined();

    expect(results.filter((result) => result.valid)).toHaveLength(17);
  });

  it("throws INVALID_DURATION when the KPass carries an invalid duration", () => {
    const error = captureError(() =>
      run({
        kpass: {
          steps: [
            { order: 1, type: "SERVICE", resourceType: "DOCTOR", durationMinutes: 20 },
          ],
        },
      })
    );

    expect(error).not.toBeNull();
    expect(error.code).toBe("INVALID_DURATION");
  });
});
