import { Router } from "express";
import {
  createProductType,
  searchProductTypes,
  getProductTypeByIdentifier,
  updateProductTypeDefaults,
  getProductTypeAttributes,
} from "../controllers/productType.controller";
import { authenticateToken, optionalAuthenticateToken } from "../middleware/auth.middleware";
import { authorizeRoles } from "../middleware/role.middleware";

const router = Router();

router.get("/", optionalAuthenticateToken, searchProductTypes);
router.get("/:productTypeId/attributes", getProductTypeAttributes);
router.get("/:identifier", optionalAuthenticateToken, getProductTypeByIdentifier);

router.post(
  "/",
  authenticateToken,
  authorizeRoles("MANUFACTURER", "ADMIN"),
  createProductType
);

router.patch(
  "/:productTypeId",
  authenticateToken,
  authorizeRoles("MANUFACTURER", "ADMIN"),
  updateProductTypeDefaults
);

export default router;
