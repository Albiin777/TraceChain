import { Router } from "express";
import {
  registerProduct,
  getProducts,
  getProductByIdentifier,
  addCustomPropertyToProduct,
  updateCustomPropertyPromotion,
} from "../controllers/product.controller";
import { authenticateToken } from "../middleware/auth.middleware";
import { authorizeRoles } from "../middleware/role.middleware";

const router = Router();

router.get("/", getProducts);
router.get("/:identifier", getProductByIdentifier);

router.post(
  "/register",
  authenticateToken,
  authorizeRoles("MANUFACTURER"),
  registerProduct
);

router.post(
  "/",
  authenticateToken,
  authorizeRoles("MANUFACTURER"),
  registerProduct
);

router.post(
  "/:productId/custom-properties",
  authenticateToken,
  authorizeRoles("MANUFACTURER", "ADMIN"),
  addCustomPropertyToProduct
);

router.patch(
  "/:productId/custom-properties/:propertyId/promote",
  authenticateToken,
  authorizeRoles("MANUFACTURER", "ADMIN"),
  updateCustomPropertyPromotion
);

export default router;
