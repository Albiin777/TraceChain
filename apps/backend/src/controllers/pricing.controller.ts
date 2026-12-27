import { Request, Response } from "express";
import prisma from "../config/prisma";
import { getEffectiveCategoryPolicy } from "../config/categoryCatalog";

const DEFAULT_SLABS = [
  { minRemainingLife: 0.3, maxRemainingLife: 1.0, discountPercent: 0, statusLabel: "Normal" },
  { minRemainingLife: 0.1, maxRemainingLife: 0.3, discountPercent: 15, statusLabel: "Near expiry" },
  { minRemainingLife: 0.0, maxRemainingLife: 0.1, discountPercent: 30, statusLabel: "Critical" },
];

export const getPricingSuggestion = async (req: Request, res: Response) => {
  try {
    const productId = Array.isArray(req.params.productId)
      ? req.params.productId[0]
      : req.params.productId;

    const product = await prisma.product.findUnique({ where: { productId } });
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    const basePrice = Number(product.basePrice);
    const policy = getEffectiveCategoryPolicy(product.category, product.subcategory);

    // Expiry-based suggestions apply ONLY to eligible perishable categories with an expiry date
    if (!policy.supportsDynamicExpiryPricing || !product.expiryDate) {
      return res.status(200).json({
        productId: product.productId,
        applicable: false,
        reason: !policy.supportsDynamicExpiryPricing
          ? "Category does not use expiry-based dynamic pricing"
          : "Product has no expiry date",
        basePrice,
        suggestedPrice: basePrice,
        discountPercent: 0,
        statusLabel: "Standard",
        requiresRetailerApproval: true,
      });
    }

    const nowMs = Date.now();
    const expMs = product.expiryDate.getTime();
    const mfgMs = product.manufacturingDate
      ? product.manufacturingDate.getTime()
      : product.createdAt.getTime();

    if (expMs <= nowMs) {
      return res.status(200).json({
        productId: product.productId,
        applicable: false,
        reason: "Product is expired",
        basePrice,
        suggestedPrice: basePrice,
        discountPercent: 0,
        statusLabel: "EXPIRED",
        requiresRetailerApproval: true,
      });
    }

    const totalSpan = Math.max(1, expMs - mfgMs);
    const remainingLife = Math.max(0, Math.min(1, (expMs - nowMs) / totalSpan));

    const dbSlabs = await prisma.pricingSlab.findMany({ where: { isActive: true } });
    const categorySlabs = dbSlabs.filter(
      (s) => s.category && product.category && s.category.toLowerCase() === product.category.toLowerCase()
    );
    const pool =
      categorySlabs.length > 0
        ? categorySlabs.map((s) => ({
          minRemainingLife: Number(s.minRemainingLife),
          maxRemainingLife: Number(s.maxRemainingLife),
          discountPercent: Number(s.discountPercent),
          statusLabel: s.statusLabel,
        }))
        : DEFAULT_SLABS;

    const matched = pool
      .filter((s) =>
        s.maxRemainingLife >= 1
          ? remainingLife >= s.minRemainingLife && remainingLife <= s.maxRemainingLife
          : remainingLife >= s.minRemainingLife && remainingLife < s.maxRemainingLife
      )
      .sort((a, b) => b.discountPercent - a.discountPercent)[0];

    const discountPercent = matched ? matched.discountPercent : 0;
    const suggestedPrice = Math.round(basePrice * (1 - discountPercent / 100) * 100) / 100;

    return res.status(200).json({
      productId: product.productId,
      applicable: true,
      remainingLife: Math.round(remainingLife * 10000) / 10000,
      basePrice,
      suggestedPrice,
      discountPercent,
      statusLabel: matched?.statusLabel || "Normal",
      requiresRetailerApproval: true,
    });
  } catch (error) {
    console.error("Get pricing suggestion error:", error);
    return res.status(500).json({ message: "Failed to calculate pricing suggestion" });
  }
};


export const approveRetailerPriceChange = async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const {
      productId,
      retailerId,
      newPrice,
      suggestedPrice,
      discountPercent,
      dynamicPricingEnabled,
      reason,
      approved,
    } = req.body;

    // Require explicit approval from the retailer or administrator.
    if (approved !== true) {
      return res.status(400).json({
        message: "Explicit approval (approved: true) is required",
      });
    }

    // Validate product ID and selling price.
    if (
      typeof productId !== "string" ||
      !productId.trim() ||
      newPrice === undefined ||
      newPrice === null ||
      newPrice === "" ||
      !Number.isFinite(Number(newPrice)) ||
      Number(newPrice) < 0
    ) {
      return res.status(400).json({
        message: "Valid productId and non-negative newPrice are required",
      });
    }

    const parsedNewPrice = Number(newPrice);

    // Validate optional pricing metadata.
    let parsedSuggestedPrice: number | null = null;
    if (suggestedPrice !== undefined && suggestedPrice !== null) {
      parsedSuggestedPrice = Number(suggestedPrice);

      if (!Number.isFinite(parsedSuggestedPrice) || parsedSuggestedPrice < 0) {
        return res.status(400).json({
          message: "suggestedPrice must be a non-negative number",
        });
      }
    }

    let parsedDiscountPercent: number | null = null;
    if (discountPercent !== undefined && discountPercent !== null) {
      parsedDiscountPercent = Number(discountPercent);

      if (
        !Number.isFinite(parsedDiscountPercent) ||
        parsedDiscountPercent < 0 ||
        parsedDiscountPercent > 100
      ) {
        return res.status(400).json({
          message: "discountPercent must be between 0 and 100",
        });
      }
    }

    if (
      dynamicPricingEnabled !== undefined &&
      typeof dynamicPricingEnabled !== "boolean"
    ) {
      return res.status(400).json({
        message: "dynamicPricingEnabled must be a boolean",
      });
    }

    const product = await prisma.product.findUnique({
      where: { productId: productId.trim() },
    });

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    // Resolve retailer ownership using the authenticated account.
    let resolvedRetailerId: string;

    if (req.user.role === "RETAILER") {
      const retailer = await prisma.retailer.findFirst({
        where: { userId: req.user.userId },
      });

      if (!retailer) {
        return res.status(403).json({
          message: "No retailer account is linked to your user account",
        });
      }

      // Never trust retailerId supplied by a retailer in the request.
      resolvedRetailerId = retailer.retailerId;
    } else if (req.user.role === "ADMIN") {
      if (typeof retailerId !== "string" || !retailerId.trim()) {
        return res.status(400).json({
          message: "retailerId is required for administrator price updates",
        });
      }

      const retailer = await prisma.retailer.findUnique({
        where: { retailerId: retailerId.trim() },
      });

      if (!retailer) {
        return res.status(404).json({ message: "Retailer not found" });
      }

      resolvedRetailerId = retailer.retailerId;
    } else {
      return res.status(403).json({
        message: "Only retailers and administrators can update selling prices",
      });
    }

    // Update inventory and create history atomically.
    const result = await prisma.$transaction(async (tx) => {
      const existingInv = await tx.inventoryItem.findUnique({
        where: {
          productId_retailerId: {
            productId: product.productId,
            retailerId: resolvedRetailerId,
          },
        },
      });

      if (!existingInv) {
        throw new Error("INVENTORY_NOT_FOUND");
      }

      const previousPrice =
        existingInv.sellingPrice !== null &&
          existingInv.sellingPrice !== undefined
          ? Number(existingInv.sellingPrice)
          : Number(product.basePrice);

      const updatedInventory = await tx.inventoryItem.update({
        where: { inventoryId: existingInv.inventoryId },
        data: {
          sellingPrice: parsedNewPrice,
          ...(typeof dynamicPricingEnabled === "boolean"
            ? { dynamicPricingEnabled }
            : {}),
          lastUpdated: new Date(),
        },
      });

      const historyEntry = await tx.priceChangeHistory.create({
        data: {
          productId: product.productId,
          retailerId: resolvedRetailerId,
          inventoryId: existingInv.inventoryId,
          previousPrice,
          newPrice: parsedNewPrice,
          suggestedPrice: parsedSuggestedPrice,
          discountPercent: parsedDiscountPercent,
          reason:
            typeof reason === "string" && reason.trim()
              ? reason.trim()
              : "Retailer approved price update",
          changedBy: req.user!.userId,
        },
      });

      return { updatedInventory, historyEntry };
    });

    return res.status(200).json({
      message: "Retailer selling price updated successfully",
      inventory: result.updatedInventory,
      priceChange: result.historyEntry,
      manufacturerBasePrice: Number(product.basePrice),
    });
  } catch (error) {
    if (error instanceof Error && error.message === "INVENTORY_NOT_FOUND") {
      return res.status(404).json({
        message: "Inventory record not found for this retailer and product",
      });
    }

    console.error("Approve price change error:", error);

    return res.status(500).json({
      message: "Failed to record approved price change",
    });
  }
};

export const getPriceHistory = async (req: Request, res: Response) => {
  try {
    const productId = Array.isArray(req.params.productId)
      ? req.params.productId[0]
      : req.params.productId;

    const history = await prisma.priceChangeHistory.findMany({
      where: { productId },
      orderBy: { approvedAt: "desc" },
      include: {
        user: { select: { userId: true, name: true, role: true } },
        retailer: { select: { retailerId: true, name: true } },
      },
    });

    return res.status(200).json({ history });
  } catch (error) {
    console.error("Get price history error:", error);
    return res.status(500).json({ message: "Failed to retrieve price change history" });
  }
};
