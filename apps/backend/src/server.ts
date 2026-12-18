import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import prisma from "./config/prisma";
import authRoutes from "./routes/auth.routes";
import productRoutes from "./routes/product.routes";
import { authenticateToken } from "./middleware/auth.middleware";
import { authorizeRoles } from "./middleware/role.middleware";


dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());

// Authentication routes
app.use("/api/auth", authRoutes);

// Product registration routes
app.use("/api/products", productRoutes);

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
