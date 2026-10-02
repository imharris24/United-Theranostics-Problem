export const SLOT_MINUTES = 15;

export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidTime(value) {
  return typeof value === "string" && TIME_PATTERN.test(value);
}

export function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function toMinutes(time) {
  if (!isValidTime(time)) {
    throw new Error(`Invalid time "${time}", expected HH:mm`);
  }
  const [hours, minutes] = time.split(":");
  return Number(hours) * 60 + Number(minutes);
}

export function toTime(totalMinutes) {
  if (!Number.isInteger(totalMinutes) || totalMinutes < 0 || totalMinutes > 1439) {
    throw new Error(`Invalid total minutes "${totalMinutes}", expected 0-1439`);
  }
  const hours = String(Math.floor(totalMinutes / 60)).padStart(2, "0");
  const minutes = String(totalMinutes % 60).padStart(2, "0");
  return `${hours}:${minutes}`;
}

export function isOnGrid(time) {
  return isValidTime(time) && toMinutes(time) % SLOT_MINUTES === 0;
}

export function isValidTimezone(value) {
  if (typeof value !== "string" || value.length === 0) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function generateSlots(startTime, endTime) {
  const start = toMinutes(startTime);
  const end = toMinutes(endTime);
  const slots = [];
  for (let cursor = start; cursor + SLOT_MINUTES <= end; cursor += SLOT_MINUTES) {
    slots.push(toTime(cursor));
  }
  return slots;
}

export function addMinutes(time, amount) {
  if (!Number.isInteger(amount)) {
    throw new Error(`Invalid amount "${amount}", expected an integer`);
  }
  const total = toMinutes(time) + amount;
  if (total < 0 || total > 1439) {
    throw new Error(`Resulting time for ${time} + ${amount}m is out of range`);
  }
  return toTime(total);
}

export function slotCount(durationMinutes) {
  return durationMinutes / SLOT_MINUTES;
}

export function isSchedulableDuration(durationMinutes) {
  return (
    Number.isInteger(durationMinutes) &&
    durationMinutes > 0 &&
    durationMinutes % SLOT_MINUTES === 0
  );
}
