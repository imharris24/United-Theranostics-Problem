import mongoose from "mongoose";
import { RESOURCE_TYPES, SCHEDULE_STATUSES, STEP_TYPES } from "../config/constants.js";
import { isValidDate, isOnGrid } from "../utils/time.js";

const gridTime = {
  validator: (value) => isOnGrid(value),
  message: (props) =>
    `"${props.value}" is not a valid HH:mm time on the 15-minute grid`,
};

const snapshotStepSchema = new mongoose.Schema(
  {
    order: {
      type: Number,
      required: true,
      min: 1,
    },
    type: {
      type: String,
      enum: STEP_TYPES,
      required: true,
    },
    resourceType: {
      type: String,
      enum: [...RESOURCE_TYPES, null],
      default: null,
    },
    resourceUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    startTime: {
      type: String,
      required: true,
      validate: gridTime,
    },
    endTime: {
      type: String,
      required: true,
      validate: gridTime,
    },
  },
  { _id: false, strict: true }
);

const scheduleSchema = new mongoose.Schema(
  {
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    kpassId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "KPass",
      required: true,
    },
    date: {
      type: String,
      required: true,
      validate: {
        validator: (value) => isValidDate(value),
        message: (props) => `"${props.value}" must be a valid YYYY-MM-DD date`,
      },
    },
    startTime: {
      type: String,
      required: true,
      validate: gridTime,
    },
    endTime: {
      type: String,
      required: true,
      validate: [
        gridTime,
        {
          validator: function (value) {
            return value > this.startTime;
          },
          message: "endTime must be after startTime",
        },
      ],
    },
    status: {
      type: String,
      enum: SCHEDULE_STATUSES,
      default: "REQUESTED",
      required: true,
    },
    steps: {
      type: [snapshotStepSchema],
      required: true,
      validate: {
        validator: (steps) => steps.length > 0,
        message: "A schedule must contain at least one step",
      },
    },
  },
  { timestamps: true, strict: true }
);

scheduleSchema.index({ date: 1 });
scheduleSchema.index({ patientId: 1, date: 1 });
scheduleSchema.index({ status: 1 });
scheduleSchema.index({ "steps.resourceUserId": 1, date: 1 });

export const Schedule = mongoose.model("Schedule", scheduleSchema);
