import { Router } from "express";
import { z } from "zod";
import {
  changePasswordHandler,
  loginHandler,
  logoutHandler,
  meHandler,
} from "../controllers/auth.controller.js";
import { authenticate } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email is required")
    .email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters"),
});

const router = Router();

router.post("/login", validate({ body: loginSchema }), loginHandler);
router.post("/logout", logoutHandler);
router.get("/me", authenticate, meHandler);
router.post(
  "/change-password",
  authenticate,
  validate({ body: changePasswordSchema }),
  changePasswordHandler
);

export default router;
