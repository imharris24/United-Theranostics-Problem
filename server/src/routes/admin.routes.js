import { Router } from "express";
import { z } from "zod";
import {
  dashboardHandler,
  diagnosticsHandler,
  usersHandler,
} from "../controllers/admin.controller.js";
import { authorize } from "../middleware/authorize.js";
import { validate } from "../middleware/validate.js";
import { isOnGrid, isValidDate, isValidTime } from "../utils/time.js";

const objectIdType = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, "must be a valid id");

const dateType = z
  .string()
  .refine(isValidDate, "must be a valid YYYY-MM-DD date");

const diagnosticsBody = z.object({
  kpassId: objectIdType,
  date: dateType,
  startTime: z
    .string()
    .refine(isOnGrid, "must be an HH:mm time on the 15-minute grid")
    .optional(),
  endTime: z.string().refine(isValidTime, "must be an HH:mm time").optional(),
  patientId: objectIdType.optional(),
});

const router = Router();

router.get("/dashboard", authorize("admin"), dashboardHandler);

router.get("/users", authorize("admin"), usersHandler);

router.post(
  "/diagnostics",
  authorize("admin"),
  validate({ body: diagnosticsBody }),
  diagnosticsHandler
);

export default router;
