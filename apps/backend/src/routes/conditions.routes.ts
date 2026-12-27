import { Router } from "express";
import {
  saveConditionPreset,
  getActiveConditionPreset,
  deleteConditionPreset,
} from "../controllers/conditions.controller";
import { authenticateToken } from "../middleware/auth.middleware";
import { authorizeRoles } from "../middleware/role.middleware";

const router = Router();

router.use(authenticateToken, authorizeRoles("MANUFACTURER"));

router.get("/presets", getActiveConditionPreset);
router.post("/presets", saveConditionPreset);
router.put("/presets", saveConditionPreset);
router.delete("/presets", deleteConditionPreset);

export default router;
