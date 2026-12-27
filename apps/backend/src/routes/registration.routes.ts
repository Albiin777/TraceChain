import { Router } from "express";
import {
  registerBatchOnly,
  registerIndividualItem,
  registerHybridBatch,
  getBatchDetails,
  getBatchUnits,
  getUnitDetails,
} from "../controllers/registration.controller";
import { authenticateToken } from "../middleware/auth.middleware";
import { authorizeRoles } from "../middleware/role.middleware";

const router = Router();

router.post(
  "/batch",
  authenticateToken,
  authorizeRoles("MANUFACTURER"),
  registerBatchOnly
);

router.post(
  "/individual",
  authenticateToken,
  authorizeRoles("MANUFACTURER"),
  registerIndividualItem
);

router.post(
  "/hybrid",
  authenticateToken,
  authorizeRoles("MANUFACTURER"),
  registerHybridBatch
);

router.get("/batches/:identifier", getBatchDetails);
router.get("/batches/:identifier/units", getBatchUnits);
router.get("/units/:identifier", getUnitDetails);

export default router;
