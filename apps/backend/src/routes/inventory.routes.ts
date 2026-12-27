import { Router } from "express";
import {
  createInventoryItem,
  getInventoryList,
  getInventoryById,
  updateInventoryItem,
} from "../controllers/inventory.controller";
import { authenticateToken } from "../middleware/auth.middleware";
import { authorizeRoles } from "../middleware/role.middleware";

const router = Router();

router.use(authenticateToken, authorizeRoles("RETAILER", "ADMIN"));

router.post("/", createInventoryItem);
router.get("/", getInventoryList);
router.get("/:inventoryId", getInventoryById);
router.patch("/:inventoryId", updateInventoryItem);

export default router;
