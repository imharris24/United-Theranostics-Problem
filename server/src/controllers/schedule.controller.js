import {
  bookSchedule,
  cancelSchedule,
  getScheduleById,
  listSchedules,
  searchSchedules,
} from "../services/schedule.service.js";
import { sendData } from "../utils/response.js";

function refInfo(value) {
  if (value && typeof value === "object" && value._id) {
    return { id: String(value._id), name: value.name ?? null };
  }
  return { id: value ? String(value) : null, name: null };
}

function serializeSchedule(schedule) {
  const json = schedule.toJSON ? schedule.toJSON() : schedule;
  const patient = refInfo(json.patientId);
  const kpass = refInfo(json.kpassId);

  return {
    id: String(json._id),
    date: json.date,
    startTime: json.startTime,
    endTime: json.endTime,
    status: json.status,
    patientId: patient.id,
    kpassId: kpass.id,
    patient,
    kpass,
    steps: (json.steps ?? []).map((step) => ({
      order: step.order,
      type: step.type,
      resourceType: step.resourceType ?? null,
      resourceUserId: step.resourceUserId
        ? String(step.resourceUserId)
        : null,
      startTime: step.startTime,
      endTime: step.endTime,
    })),
    createdAt: json.createdAt,
    updatedAt: json.updatedAt,
  };
}

export async function searchHandler(req, res, next) {
  try {
    const { kpassId, date, startTime, endTime, patientId } = req.body;

    const result = await searchSchedules({
      kpassId,
      date,
      startTime,
      endTime,
      patientId,
      requester: req.user,
    });

    sendData(res, result);
  } catch (err) {
    next(err);
  }
}

export async function bookHandler(req, res, next) {
  try {
    const { kpassId, date, startTime, patientId } = req.body;

    const schedule = await bookSchedule({
      kpassId,
      date,
      startTime,
      patientId,
      requester: req.user,
    });

    sendData(res, { schedule: serializeSchedule(schedule) }, 201);
  } catch (err) {
    next(err);
  }
}

export async function listHandler(req, res, next) {
  try {
    const { date, status } = req.query;

    const schedules = await listSchedules({
      requester: req.user,
      date,
      status,
    });

    sendData(res, { schedules: schedules.map(serializeSchedule) });
  } catch (err) {
    next(err);
  }
}

export async function getHandler(req, res, next) {
  try {
    const schedule = await getScheduleById({
      id: req.params.id,
      requester: req.user,
    });

    sendData(res, { schedule: serializeSchedule(schedule) });
  } catch (err) {
    next(err);
  }
}

export async function cancelHandler(req, res, next) {
  try {
    const schedule = await cancelSchedule({
      id: req.params.id,
      requester: req.user,
    });

    sendData(res, { schedule: serializeSchedule(schedule) });
  } catch (err) {
    next(err);
  }
}
