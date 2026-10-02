import { Router } from "express";
import { z } from "zod";
import { listAuditHandler } from "../controllers/audit.controller.js";
import { AUDIT_ACTIONS } from "../config/constants.js";
import { authorize } from "../middleware/authorize.js";
import { validate } from "../middleware/validate.js";

const auditQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  action: z.enum(Object.values(AUDIT_ACTIONS)).optional(),
});

const router = Router();

router.get(
  "/",
  authorize("admin"),
  validate({ query: auditQuery }),
  listAuditHandler
);

export default router;
