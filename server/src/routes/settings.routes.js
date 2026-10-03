import { Router } from "express";
import { getSettingsHandler } from "../controllers/settings.controller.js";

const router = Router();

router.get("/", getSettingsHandler);

export default router;
