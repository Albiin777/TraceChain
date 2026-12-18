import { Request, Response } from "express";
import prisma from "../config/prisma";

export const registerProduct = async (req: Request, res: Response) => {
    try {
        const {
            name,
            description,
            category,
            sku,
            manufacturingDate,
            expiryDate,
            quantityOriginal,
            basePrice,
            unit
        } = req.body;

        // Validate required fields
        if (
            !name ||
            !manufacturingDate ||
            !expiryDate ||
            quantityOriginal === undefined ||
            basePrice === undefined ||
            !unit
        ) {
            return res.status(400).json({
                message: "Please provide all required product details"
            });
        }

        // Validate product details
        if (
            typeof name !== "string" ||
            typeof unit !== "string" ||
            typeof quantityOriginal !== "number" ||
            !Number.isInteger(quantityOriginal) ||
            quantityOriginal <= 0 ||
            typeof basePrice !== "number" ||
            !Number.isFinite(basePrice) ||
            basePrice < 0
        ) {
            return res.status(400).json({
                message: "Invalid product details"
            });
        }

        const manufactureDate = new Date(manufacturingDate);
        const expiry = new Date(expiryDate);

        if (
            Number.isNaN(manufactureDate.getTime()) ||
            Number.isNaN(expiry.getTime()) ||
            expiry <= manufactureDate
        ) {
            return res.status(400).json({
                message: "Please provide valid manufacturing and expiry dates"
            });
        }

        if (!req.user) {
            return res.status(401).json({
                message: "Authentication required"
            });
        }

        // Create product/batch
        const product = await prisma.product.create({
            data: {
                name: name.trim(),
                description,
                category,
                sku,
                manufacturingDate: manufactureDate,
                expiryDate: expiry,
                quantityOriginal,
                basePrice,
                unit: unit.trim(),
                createdBy: req.user.userId,
                currentOwnerId: req.user.userId
            }
        });

        return res.status(201).json({
            message: "Product batch registered successfully",
            product
        });

    } catch (error) {
        console.error("Product registration error:", error);

        return res.status(500).json({
            message: "Product registration failed"
        });
    }
};
