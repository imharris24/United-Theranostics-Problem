import { Schedule } from "../models/Schedule.js";
import { KPass } from "../models/KPass.js";
import { getAppSettings } from "./settings.service.js";
import { toMinutes } from "../utils/time.js";

const ACTIVE_STATUSES = Object.freeze(["REQUESTED", "CONFIRMED"]);

function resourceIdsOf(schedule) {
  const ids = new Set();
  for (const step of schedule.steps ?? []) {
    if (step.resourceUserId) ids.add(String(step.resourceUserId));
  }
  return ids;
}

function schedulesOverlap(a, b) {
  const aStart = toMinutes(a.startTime);
  const aEnd = toMinutes(a.endTime);
  const bStart = toMinutes(b.startTime);
  const bEnd = toMinutes(b.endTime);

  return aStart < bEnd && bStart < aEnd;
}

function countConflicts(schedules) {
  const byDate = new Map();

  for (const schedule of schedules) {
    const list = byDate.get(schedule.date) ?? [];
    list.push(schedule);
    byDate.set(schedule.date, list);
  }

  let conflicts = 0;

  for (const list of byDate.values()) {
    list.sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));

    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        if (!schedulesOverlap(list[i], list[j])) break;

        const samePatient =
          String(list[i].patientId) === String(list[j].patientId);
        const resourcesA = resourceIdsOf(list[i]);
        const resourcesB = resourceIdsOf(list[j]);
        const sharesResource = [...resourcesA].some((id) => resourcesB.has(id));

        if (samePatient || sharesResource) conflicts += 1;
      }
    }
  }

  return conflicts;
}

export function businessToday(settings) {
  return new Date().toLocaleDateString("en-CA", {
    timeZone: settings.timezone,
  });
}

export async function getAdminDashboard() {
  const settings = await getAppSettings();
  const today = businessToday(settings);

  const [activeKpasses, todaySchedules, upcomingAppointments, activeSchedules] =
    await Promise.all([
      KPass.countDocuments({ isActive: true }),
      Schedule.countDocuments({ date: today, status: { $in: ACTIVE_STATUSES } }),
      Schedule.countDocuments({
        date: { $gt: today },
        status: { $in: ACTIVE_STATUSES },
      }),
      Schedule.find({ status: { $in: ACTIVE_STATUSES } })
        .select("date startTime endTime patientId steps")
        .lean(),
    ]);

  return {
    date: today,
    timezone: settings.timezone,
    activeKpasses,
    todaySchedules,
    upcomingAppointments,
    conflicts: countConflicts(activeSchedules),
  };
}
