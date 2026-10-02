import { Router } from "express";
import { z } from "zod";
import {
  getSettingsHandler,
  putSettingsHandler,
} from "../controllers/settings.controller.js";
import { authorize } from "../middleware/authorize.js";
import { validate } from "../middleware/validate.js";
import { isOnGrid, isValidTimezone } from "../utils/time.js";

const gridTime = z
  .string()
  .refine(isOnGrid, "must be an HH:mm time on the 15-minute grid");

const dayBody = z
  .object({
    start: gridTime,
    end: gridTime,
    closed: z.boolean(),
  })
  .refine((day) => day.start < day.end, {
    message: "end must be after start",
  });

const windowBody = z
  .object({
    start: gridTime,
    end: gridTime,
  })
  .refine((window) => window.start < window.end, {
    message: "end must be after start",
  });

const putSettingsBody = z
  .object({
    timezone: z
      .string()
      .refine(isValidTimezone, "must be a valid IANA timezone")
      .optional(),
    workingHours: z
      .object({
        monday: dayBody.optional(),
        tuesday: dayBody.optional(),
        wednesday: dayBody.optional(),
        thursday: dayBody.optional(),
        friday: dayBody.optional(),
        saturday: dayBody.optional(),
        sunday: dayBody.optional(),
      })
      .optional(),
    defaultWindow: windowBody.optional(),
  })
  .refine(
    (body) =>
      body.timezone !== undefined ||
      body.workingHours !== undefined ||
      body.defaultWindow !== undefined,
    { message: "Provide at least one setting to update" }
  );

const router = Router();

router.get("/", getSettingsHandler);

router.put(
  "/",
  authorize("admin"),
  validate({ body: putSettingsBody }),
  putSettingsHandler
);

export default router;
