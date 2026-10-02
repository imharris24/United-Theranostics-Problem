import { Router } from "express";
import { z } from "zod";
import {
  createKPassHandler,
  deleteKPassHandler,
  getKPassHandler,
  listKPassesHandler,
  updateKPassHandler,
} from "../controllers/kpass.controller.js";
import { RESOURCE_TYPES, STEP_TYPES } from "../config/constants.js";
import { authorize } from "../middleware/authorize.js";
import { validate } from "../middleware/validate.js";

const stepSchema = z
  .object({
    type: z.enum(STEP_TYPES),
    resourceType: z.enum(RESOURCE_TYPES).nullish(),
    durationMinutes: z
      .number({ invalid_type_error: "Duration must be a number" })
      .int("Duration must be a whole number of minutes")
      .positive("Duration must be positive")
      .refine(
        (value) => value % 15 === 0,
        "Duration must be a multiple of 15 minutes"
      ),
    requiresPatient: z.boolean().optional(),
  })
  .superRefine((step, ctx) => {
    if (step.type === "SERVICE" && !step.resourceType) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["resourceType"],
        message: "SERVICE steps must specify a resourceType",
      });
    }

    if (step.type === "GAP" && step.resourceType) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["resourceType"],
        message: "GAP steps must not specify a resourceType",
      });
    }
  });

const stepsType = z
  .array(stepSchema)
  .min(1, "A KPass must contain at least one step")
  .max(50, "A KPass may contain at most 50 steps");

const createBody = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  description: z.string().max(2000).default(""),
  steps: stepsType,
});

const patchBody = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(200).optional(),
    description: z.string().max(2000).optional(),
    steps: stepsType.optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (body) => Object.values(body).some((value) => value !== undefined),
    "At least one field must be provided"
  );

const router = Router();

router.get("/", listKPassesHandler);
router.get("/:id", getKPassHandler);
router.post(
  "/",
  authorize("admin"),
  validate({ body: createBody }),
  createKPassHandler
);
router.patch(
  "/:id",
  authorize("admin"),
  validate({ body: patchBody }),
  updateKPassHandler
);
router.delete("/:id", authorize("admin"), deleteKPassHandler);

export default router;
