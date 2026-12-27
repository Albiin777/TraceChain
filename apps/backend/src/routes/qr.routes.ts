import { Router } from "express";
import { resolveQrCode } from "../controllers/product.controller";

const router = Router();

router.get("/:codeData", resolveQrCode);

export default router;
