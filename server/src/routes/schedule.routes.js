import { Router } from "express";
import { z } from "zod";
import {
  bookHandler,
  cancelHandler,
  getHandler,
  listHandler,
  searchHandler,
} from "../controllers/schedule.controller.js";
import { SCHEDULE_STATUSES } from "../config/constants.js";
import { authorize } from "../middleware/authorize.js";
import { validate } from "../middleware/validate.js";
import { isOnGrid, isValidDate, isValidTime } from "../utils/time.js";

const objectIdType = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, "must be a valid id");

const dateType = z
  .string()
  .refine(isValidDate, "must be a valid YYYY-MM-DD date");

const searchBody = z.object({
  kpassId: objectIdType,
  date: dateType,
  startTime: z.string().refine(isValidTime, "must be an HH:mm time").optional(),
  endTime: z.string().refine(isValidTime, "must be an HH:mm time").optional(),
  patientId: objectIdType.optional(),
});

const bookBody = z.object({
  kpassId: objectIdType,
  date: dateType,
  startTime: z
    .string()
    .refine(isOnGrid, "must be an HH:mm time on the 15-minute grid"),
  patientId: objectIdType.optional(),
});

const listQuery = z.object({
  date: dateType.optional(),
  status: z.enum(SCHEDULE_STATUSES).optional(),
});

const router = Router();

router.post(
  "/search",
  authorize("patient", "admin"),
  validate({ body: searchBody }),
  searchHandler
);

router.post(
  "/",
  authorize("patient", "admin"),
  validate({ body: bookBody }),
  bookHandler
);

router.get("/", validate({ query: listQuery }), listHandler);
router.get("/:id", getHandler);
router.patch("/:id/cancel", cancelHandler);

export default router;
