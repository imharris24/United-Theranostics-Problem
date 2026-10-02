import mongoose from "mongoose";
import { isValidDate, isOnGrid } from "../utils/time.js";

const slotSchema = new mongoose.Schema(
  {
    time: {
      type: String,
      required: true,
      validate: {
        validator: (value) => isOnGrid(value),
        message: (props) =>
          `"${props.value}" is not a valid HH:mm time on the 15-minute grid`,
      },
    },
    available: {
      type: Boolean,
      required: true,
    },
  },
  { _id: false, strict: true }
);

const availabilitySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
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
    slots: {
      type: [slotSchema],
      default: [],
      validate: {
        validator: (slots) => {
          const seen = new Set();
          for (const slot of slots) {
            if (seen.has(slot.time)) return false;
            seen.add(slot.time);
          }
          return true;
        },
        message: "Availability slots must not contain duplicate times",
      },
    },
  },
  { timestamps: true, strict: true }
);

availabilitySchema.index({ userId: 1, date: 1 }, { unique: true });

export const Availability = mongoose.model("Availability", availabilitySchema);
