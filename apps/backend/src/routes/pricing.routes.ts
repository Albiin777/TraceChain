import { Router } from "express";
import {
  getPricingSuggestion,
  approveRetailerPriceChange,
  getPriceHistory,
} from "../controllers/pricing.controller";
import { authenticateToken } from "../middleware/auth.middleware";
import { authorizeRoles } from "../middleware/role.middleware";

const router = Router();

router.get("/suggestions/:productId", authenticateToken, getPricingSuggestion);
router.get("/history/:productId", authenticateToken, getPriceHistory);
router.post(
  "/approve",
  authenticateToken,
  authorizeRoles("RETAILER", "ADMIN"),
  approveRetailerPriceChange
);

export default router;
