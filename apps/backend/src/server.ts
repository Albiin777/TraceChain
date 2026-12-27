import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import prisma from "./config/prisma";
import authRoutes from "./routes/auth.routes";
import productRoutes from "./routes/product.routes";
import categoryRoutes from "./routes/category.routes";
import conditionsRoutes from "./routes/conditions.routes";
import qrRoutes from "./routes/qr.routes";
import pricingRoutes from "./routes/pricing.routes";
import inventoryRoutes from "./routes/inventory.routes";
import productTypeRoutes from "./routes/productType.routes";
import registrationRoutes from "./routes/registration.routes";
import lifecycleRoutes from "./routes/lifecycle.routes";
import { getBatchUnits, getUnitDetails } from "./controllers/registration.controller";
import { getFabricGatewayStatus } from "./services/fabricGateway.service";
import { authenticateToken } from "./middleware/auth.middleware";
import { authorizeRoles } from "./middleware/role.middleware";


dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());

// Authentication routes
app.use("/api/auth", authRoutes);
app.use("/api/v1/auth", authRoutes);

// Category & Attribute template routes
app.use("/api/categories", categoryRoutes);
app.use("/api/v1/categories", categoryRoutes);

// Reusable manufacturing condition preset routes
app.use("/api/manufacturing-conditions", conditionsRoutes);
app.use("/api/v1/manufacturing-conditions", conditionsRoutes);

// ProductType catalogue routes
app.use("/api/product-types", productTypeRoutes);
app.use("/api/v1/product-types", productTypeRoutes);

// Batch / Individual / Hybrid registration routes
app.use("/api/registrations", registrationRoutes);
app.use("/api/v1/registrations", registrationRoutes);

// Direct unit & hybrid batch-units aliases
app.get("/api/v1/units/:identifier", getUnitDetails);
app.get("/api/v1/batches/:identifier/units", getBatchUnits);

// Supply-chain lifecycle event & history routes
app.use("/api/lifecycle", lifecycleRoutes);
app.use("/api/v1/lifecycle", lifecycleRoutes);

// Product & Batch registration/retrieval routes
app.use("/api/products", productRoutes);
app.use("/api/v1/batches", productRoutes);

// QR resolution routes
app.use("/api/qr", qrRoutes);
app.use("/api/v1/qr", qrRoutes);

// Retailer-controlled pricing suggestion & approval routes
app.use("/api/pricing", pricingRoutes);
app.use("/api/v1/pricing", pricingRoutes);

// Retailer inventory management routes
app.use("/api/inventory", inventoryRoutes);
app.use("/api/v1/inventory", inventoryRoutes);

// Fabric Gateway readiness status
app.get("/api/v1/ledger/status", (_req, res) => {
    res.json(getFabricGatewayStatus());
});

// Health check
app.get("/api/health", async (req, res) => {
    try {
        await prisma.$connect();

        res.json({
            status: "OK",
            database: "Connected"
        });
    } catch (error) {
        res.status(500).json({
            status: "ERROR",
            database: "Disconnected"
        });
    }
});

// Protected route: Any authenticated user
app.get("/api/protected", authenticateToken, (req, res) => {
    res.json({
        message: "You accessed a protected route successfully!",
        user: req.user
    });
});

// Protected route: Retailer and Admin only
app.get(
    "/api/retailer/dashboard",
    authenticateToken,
    authorizeRoles("RETAILER", "ADMIN"),
    (req, res) => {
        res.json({
            message: "Welcome to Retailer Dashboard!",
            user: req.user
        });
    }
);

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`TraceChain Backend running on port ${PORT}`);
});
