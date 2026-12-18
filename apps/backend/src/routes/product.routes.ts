import { Router } from "express";
import { registerProduct } from "../controllers/product.controller";
import { authenticateToken } from "../middleware/auth.middleware";
import { authorizeRoles } from "../middleware/role.middleware";

const router = Router();

router.post(
    "/register",
    authenticateToken,
    authorizeRoles("MANUFACTURER"),
    registerProduct
);

export default router;
