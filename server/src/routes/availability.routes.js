import { Router } from "express";
import { z } from "zod";
import {
  getOwnAvailabilityHandler,
  getUserAvailabilityHandler,
  putAvailabilityHandler,
} from "../controllers/availability.controller.js";
import { validate } from "../middleware/validate.js";
import { isOnGrid, isValidDate } from "../utils/time.js";

const dateType = z
  .string()
  .refine(isValidDate, "must be a valid YYYY-MM-DD date");

const objectIdType = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, "must be a valid id");

const slotType = z.object({
  time: z
    .string()
    .refine(isOnGrid, "must be an HH:mm time on the 15-minute grid"),
  available: z.boolean(),
});

const availabilityQuery = z.object({ date: dateType });

const userParams = z.object({ userId: objectIdType });

const putAvailabilityBody = z.object({
  date: dateType,
  userId: objectIdType.optional(),
  slots: z
    .array(slotType)
    .max(96, "must contain at most 96 slots")
    .refine(
      (slots) => new Set(slots.map((slot) => slot.time)).size === slots.length,
      "must not contain duplicate times"
    ),
});

const router = Router();

router.get(
  "/",
  validate({ query: availabilityQuery }),
  getOwnAvailabilityHandler
);

router.get(
  "/:userId",
  validate({ query: availabilityQuery, params: userParams }),
  getUserAvailabilityHandler
);

router.put(
  "/",
  validate({ body: putAvailabilityBody }),
  putAvailabilityHandler
);

export default router;
