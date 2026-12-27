import { Router } from "express";
import { recordLifecycleEvent, getLifecycleHistory } from "../controllers/lifecycle.controller";
import { authenticateToken } from "../middleware/auth.middleware";
import { authorizeRoles } from "../middleware/role.middleware";

const router = Router();

router.get("/:targetType/:identifier", getLifecycleHistory);

router.post(
  "/events",
  authenticateToken,
  authorizeRoles("MANUFACTURER", "SUPPLIER", "CARRIER", "RETAILER", "ADMIN"),
  recordLifecycleEvent
);

export default router;
