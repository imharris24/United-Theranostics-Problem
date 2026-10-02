import mongoose from "mongoose";
import {
  AUDIT_ACTIONS,
  ERROR_CODES,
  RESOURCE_ROLES,
} from "../config/constants.js";
import { Schedule } from "../models/Schedule.js";
import { User } from "../models/User.js";
import { AppError } from "../utils/errors.js";
import { withTransactionSupported } from "../utils/transaction.js";
import { generateSlots, toMinutes } from "../utils/time.js";
import { loadAvailabilityMap } from "./availability.service.js";
import { recordAudit } from "./audit.service.js";
import { getKPassById } from "./kpass.service.js";
import {
  findAvailableSchedules,
  getWorkingHoursWindow,
} from "./scheduling/scheduler.service.js";
import { getAppSettings } from "./settings.service.js";

const PENDING_STATUSES = ["REQUESTED", "CONFIRMED"];

function scheduleNotFound() {
  return new AppError(
    ERROR_CODES.SCHEDULE_NOT_FOUND,
    404,
    "The requested schedule was not found."
  );
}

async function resolveResourceUserIds() {
  const users = await User.find({ role: { $in: RESOURCE_ROLES }, isActive: true })
    .sort({ createdAt: 1, _id: 1 })
    .select("_id role")
    .lean();

  const map = {};

  for (const user of users) {
    const key = user.role.toUpperCase();
    if (!map[key]) map[key] = String(user._id);
  }

  return map;
}

async function resolveTargetPatient({ requestedPatientId, requester }) {
  const patientId = requestedPatientId ?? requester.id;

  if (requester.role === "patient" && patientId !== requester.id) {
    throw AppError.forbidden("You may only schedule for yourself.");
  }

  const user = await User.findById(patientId)
    .select("role isActive")
    .lean();

  if (!user || !user.isActive) {
    throw new AppError(ERROR_CODES.USER_NOT_FOUND, 404, "User not found.");
  }

  if (user.role !== "patient") {
    throw AppError.forbidden("Schedules can only be created for patients.");
  }

  return patientId;
}

async function loadBookingContext({ kpassId, date, patientId }) {
  const kpass = await getKPassById({ id: kpassId });
  const settings = await getAppSettings();
  const window = getWorkingHoursWindow(settings, date);

  const resourceUserIds = await resolveResourceUserIds();
  const userIds = [...Object.values(resourceUserIds), patientId];
  const userAvailability = await loadAvailabilityMap({
    date,
    userIds,
    window,
  });

  return {
    kpass,
    window,
    availability: {
      DOCTOR: userAvailability[resourceUserIds.DOCTOR],
      NMT: userAvailability[resourceUserIds.NMT],
      SCAN: userAvailability[resourceUserIds.SCAN],
      patient: userAvailability[patientId],
    },
    resourceUserIds,
  };
}

function toSearchWindow({ dayWindow, startTime, endTime }) {
  if (!startTime && !endTime) return dayWindow;

  const start = startTime ?? dayWindow.start;
  const end = endTime ?? dayWindow.end;

  if (
    toMinutes(start) < toMinutes(dayWindow.start) ||
    toMinutes(end) > toMinutes(dayWindow.end)
  ) {
    throw AppError.badRequest(
      ERROR_CODES.INVALID_TIME_RANGE,
      "The requested window must fall inside working hours."
    );
  }

  return { start, end };
}

export async function searchSchedules({
  kpassId,
  date,
  startTime,
  endTime,
  patientId,
  requester,
}) {
  const targetPatientId = await resolveTargetPatient({
    requestedPatientId: patientId,
    requester,
  });

  const kpass = await getKPassById({ id: kpassId });
  const settings = await getAppSettings();
  const dayWindow = getWorkingHoursWindow(settings, date);

  const payload = {
    date,
    kpass: { id: String(kpass._id), name: kpass.name },
    slots: [],
  };

  if (!dayWindow) return payload;

  const searchWindow = toSearchWindow({ dayWindow, startTime, endTime });

  const resourceUserIds = await resolveResourceUserIds();
  const userIds = [...Object.values(resourceUserIds), targetPatientId];
  const userAvailability = await loadAvailabilityMap({
    date,
    userIds,
    window: dayWindow,
  });

  const existingSchedules = await Schedule.find({ date }).lean();

  const candidates = findAvailableSchedules({
    kpass,
    date,
    scheduleStart: searchWindow.start,
    scheduleEnd: searchWindow.end,
    availability: {
      DOCTOR: userAvailability[resourceUserIds.DOCTOR],
      NMT: userAvailability[resourceUserIds.NMT],
      SCAN: userAvailability[resourceUserIds.SCAN],
      patient: userAvailability[targetPatientId],
    },
    existingSchedules,
    patientId: targetPatientId,
  });

  payload.slots = candidates.map((candidate) => ({
    startTime: candidate.startTime,
    endTime: candidate.endTime,
    durationMinutes: candidate.durationMinutes,
  }));

  return payload;
}

export async function diagnoseSchedules({
  kpassId,
  date,
  startTime,
  endTime,
  patientId,
  requester,
}) {
  const targetPatientId = patientId
    ? await resolveTargetPatient({ requestedPatientId: patientId, requester })
    : null;

  const kpass = await getKPassById({ id: kpassId });
  const settings = await getAppSettings();
  const dayWindow = getWorkingHoursWindow(settings, date);

  const payload = {
    date,
    kpass: { id: String(kpass._id), name: kpass.name },
    window: dayWindow ?? null,
    slots: [],
    rejected: [],
  };

  if (!dayWindow) return payload;

  const searchWindow = toSearchWindow({ dayWindow, startTime, endTime });

  const resourceUserIds = await resolveResourceUserIds();
  const userIds = [
    ...Object.values(resourceUserIds),
    ...(targetPatientId ? [targetPatientId] : []),
  ];
  const userAvailability = await loadAvailabilityMap({
    date,
    userIds,
    window: dayWindow,
  });

  const existingSchedules = await Schedule.find({ date }).lean();

  const patientAvailability = targetPatientId
    ? userAvailability[targetPatientId]
    : Object.fromEntries(
        generateSlots(searchWindow.start, searchWindow.end).map((time) => [
          time,
          { available: true },
        ])
      );

  const candidates = findAvailableSchedules({
    kpass,
    date,
    scheduleStart: searchWindow.start,
    scheduleEnd: searchWindow.end,
    availability: {
      DOCTOR: userAvailability[resourceUserIds.DOCTOR],
      NMT: userAvailability[resourceUserIds.NMT],
      SCAN: userAvailability[resourceUserIds.SCAN],
      patient: patientAvailability,
    },
    existingSchedules,
    patientId: targetPatientId,
    includeRejected: true,
  });

  payload.slots = candidates
    .filter((candidate) => candidate.valid)
    .map((candidate) => ({
      startTime: candidate.startTime,
      endTime: candidate.endTime,
      durationMinutes: candidate.durationMinutes,
    }));

  payload.rejected = candidates
    .filter((candidate) => !candidate.valid)
    .map((candidate) => ({
      startTime: candidate.startTime,
      endTime: candidate.endTime,
      durationMinutes: candidate.durationMinutes,
      valid: false,
      reason: candidate.reason,
    }));

  return payload;
}

export async function bookSchedule({
  kpassId,
  date,
  startTime,
  patientId,
  requester,
}) {
  const targetPatientId = await resolveTargetPatient({
    requestedPatientId: patientId,
    requester,
  });

  const schedule = await withTransactionSupported(async (session) => {
    const context = await loadBookingContext({
      kpassId,
      date,
      patientId: targetPatientId,
    });

    if (!context.window) {
      throw AppError.conflict(
        ERROR_CODES.SCHEDULE_CONFLICT,
        "The selected slot is no longer available."
      );
    }

    const scheduleRead = Schedule.find({ date });
    if (session) scheduleRead.session(session);
    const existingSchedules = await scheduleRead.lean();

    const candidates = findAvailableSchedules({
      kpass: context.kpass,
      date,
      scheduleStart: context.window.start,
      scheduleEnd: context.window.end,
      availability: context.availability,
      existingSchedules,
      patientId: targetPatientId,
    });

    const match = candidates.find(
      (candidate) => candidate.startTime === startTime
    );

    if (!match) {
      throw AppError.conflict(
        ERROR_CODES.SCHEDULE_CONFLICT,
        "The selected slot is no longer available."
      );
    }

    const steps = match.steps.map((step) => ({
      order: step.order,
      type: step.type,
      resourceType: step.resourceType ?? null,
      resourceUserId: step.resourceType
        ? (context.resourceUserIds[step.resourceType] ?? null)
        : null,
      startTime: step.startTime,
      endTime: step.endTime,
    }));

    const [created] = await Schedule.create(
      [
        {
          patientId: targetPatientId,
          kpassId: context.kpass._id,
          date,
          startTime: match.startTime,
          endTime: match.endTime,
          status: "CONFIRMED",
          steps,
        },
      ],
      { session }
    );

    return created;
  });

  await recordAudit({
    actorUserId: requester.id,
    action: AUDIT_ACTIONS.SCHEDULE_CREATED,
    entityType: "Schedule",
    entityId: schedule._id,
    metadata: {
      date: schedule.date,
      startTime: schedule.startTime,
      kpassId: String(schedule.kpassId),
      patientId: String(schedule.patientId),
    },
  });

  await schedule.populate([
    { path: "patientId", select: "name" },
    { path: "kpassId", select: "name steps" },
  ]);

  return schedule;
}

export async function listSchedules({ requester, date, status }) {
  const filter = {};

  if (date) filter.date = date;
  if (status) filter.status = status;

  if (requester.role === "patient") {
    filter.patientId = requester.id;
  } else if (requester.role !== "admin") {
    filter["steps.resourceUserId"] = requester.id;
  }

  return Schedule.find(filter)
    .sort({ date: 1, startTime: 1 })
    .populate([
    { path: "patientId", select: "name" },
    { path: "kpassId", select: "name steps" },
  ]);
}

function refId(value) {
  if (value && typeof value === "object" && value._id) {
    return String(value._id);
  }
  return value ? String(value) : null;
}

function canAccessSchedule(schedule, requester) {
  if (requester.role === "admin") return true;
  if (refId(schedule.patientId) === requester.id) return true;
  return (schedule.steps ?? []).some(
    (step) => step.resourceUserId && String(step.resourceUserId) === requester.id
  );
}

export async function getScheduleById({ id, requester }) {
  if (!mongoose.isValidObjectId(id)) throw scheduleNotFound();

  const schedule = await Schedule.findById(id);
  if (!schedule) throw scheduleNotFound();

  if (!canAccessSchedule(schedule, requester)) {
    throw AppError.forbidden(
      "You do not have permission to view this schedule."
    );
  }

  await schedule.populate([
    { path: "patientId", select: "name" },
    { path: "kpassId", select: "name steps" },
  ]);

  return schedule;
}

export async function cancelSchedule({ id, requester }) {
  const schedule = await getScheduleById({ id, requester });

  const isOwner = refId(schedule.patientId) === requester.id;

  if (requester.role !== "admin" && !isOwner) {
    throw AppError.forbidden("Only the patient or an admin can cancel.");
  }

  if (!PENDING_STATUSES.includes(schedule.status)) {
    throw AppError.conflict(
      ERROR_CODES.CONFLICT,
      `A ${schedule.status} schedule cannot be cancelled.`
    );
  }

  const previousStatus = schedule.status;
  schedule.status = "CANCELLED";
  await schedule.save();

  await recordAudit({
    actorUserId: requester.id,
    action: AUDIT_ACTIONS.SCHEDULE_CANCELLED,
    entityType: "Schedule",
    entityId: schedule._id,
    metadata: {
      date: schedule.date,
      startTime: schedule.startTime,
      previousStatus,
    },
  });

  return schedule;
}
