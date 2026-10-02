import mongoose from "mongoose";
import { RESOURCE_TYPES, STEP_TYPES } from "../config/constants.js";
import { isSchedulableDuration, slotCount } from "../utils/time.js";

const stepSchema = new mongoose.Schema(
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
      required: function () {
        return this.type === "SERVICE";
      },
    },
    durationMinutes: {
      type: Number,
      required: true,
      validate: {
        validator: (value) => isSchedulableDuration(value),
        message: (props) =>
          `Duration must be a positive multiple of 15 minutes, got ${props.value}`,
      },
    },
    requiresPatient: {
      type: Boolean,
    },
    requiresResource: {
      type: Boolean,
      validate: {
        validator: function (value) {
          return value !== true || this.resourceType != null;
        },
        message: "A resource-blocking step must specify a resourceType",
      },
    },
  },
  { _id: false, strict: true }
);

const kpassSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
    steps: {
      type: [stepSchema],
      required: true,
      validate: {
        validator: (steps) => steps.length > 0,
        message: "A KPass must contain at least one step",
      },
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  {
    timestamps: true,
    strict: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

kpassSchema.pre("validate", function (next) {
  this.steps.forEach((step, index) => {
    step.order = index + 1;

    if (step.type === "SERVICE") {
      if (step.requiresPatient === undefined) step.requiresPatient = true;
      step.requiresResource = true;
    } else if (step.type === "GAP") {
      if (step.requiresPatient === undefined) step.requiresPatient = false;
      if (step.requiresResource === undefined) step.requiresResource = false;
    }
  });
  next();
});

kpassSchema.virtual("totalDurationMinutes").get(function () {
  return this.steps.reduce((total, step) => total + (step.durationMinutes ?? 0), 0);
});

kpassSchema.virtual("totalSlots").get(function () {
  return slotCount(this.totalDurationMinutes);
});

export const KPass = mongoose.model("KPass", kpassSchema);
