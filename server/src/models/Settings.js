import mongoose from "mongoose";
import { env } from "../config/env.js";
import { isOnGrid } from "../utils/time.js";

function isValidTimezone(value) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const gridTime = {
  validator: (value) => isOnGrid(value),
  message: (props) =>
    `"${props.value}" is not a valid HH:mm time on the 15-minute grid`,
};

const windowPaths = {
  start: {
    type: String,
    required: true,
    validate: gridTime,
  },
  end: {
    type: String,
    required: true,
    validate: [
      gridTime,
      {
        validator: function (value) {
          return value > this.start;
        },
        message: "end must be after start",
      },
    ],
  },
};

const windowSchema = new mongoose.Schema(windowPaths, {
  _id: false,
  strict: true,
});

const daySchema = new mongoose.Schema(
  {
    ...windowPaths,
    closed: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false, strict: true }
);

const defaultDay = () => ({
  start: env.workingHours.start,
  end: env.workingHours.end,
  closed: false,
});

const settingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: "app",
    },
    timezone: {
      type: String,
      required: true,
      default: env.businessTimezone,
      validate: {
        validator: (value) => isValidTimezone(value),
        message: (props) => `"${props.value}" is not a valid IANA timezone`,
      },
    },
    workingHours: {
      monday: { type: daySchema, default: defaultDay },
      tuesday: { type: daySchema, default: defaultDay },
      wednesday: { type: daySchema, default: defaultDay },
      thursday: { type: daySchema, default: defaultDay },
      friday: { type: daySchema, default: defaultDay },
      saturday: { type: daySchema, default: defaultDay },
      sunday: { type: daySchema, default: defaultDay },
    },
    defaultWindow: {
      type: windowSchema,
      required: true,
      default: () => ({
        start: env.workingHours.start,
        end: env.workingHours.end,
      }),
    },
  },
  { timestamps: true, strict: true }
);

export const Settings = mongoose.model("Settings", settingsSchema);
