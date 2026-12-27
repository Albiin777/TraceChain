import { Request, Response } from "express";
import { Prisma } from "../../generated/prisma/client";
import prisma from "../config/prisma";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PRODUCT_SUMMARY_SELECT = {
  productId: true,
  publicProductId: true,
  name: true,
  description: true,
  category: true,
  subcategory: true,
  sku: true,
  brand: true,
  manufacturerName: true,
  batchNumber: true,
  trackingMode: true,
  manufacturingDate: true,
  expiryDate: true,
  quantityOriginal: true,
  basePrice: true,
  unit: true,
  status: true,
} as const;

async function resolveRetailerForCreate(
  req: Request
): Promise<{ ok: true; retailerId: string } | { ok: false; status: number; message: string }> {
  if (!req.user) {
    return { ok: false, status: 401, message: "Authentication required" };
  }

  if (req.user.role === "RETAILER") {
    const retailer = await prisma.retailer.findFirst({
      where: { userId: req.user.userId },
    });
    if (!retailer) {
      return {
        ok: false,
        status: 403,
        message: "No retailer account is linked to your user account",
      };
    }
    return { ok: true, retailerId: retailer.retailerId };
  }

  if (req.user.role === "ADMIN") {
    const rawRetailerId = req.body?.retailerId;
    if (typeof rawRetailerId !== "string" || !UUID_REGEX.test(rawRetailerId.trim())) {
      return {
        ok: false,
        status: 400,
        message: "Valid retailerId is required for administrator inventory creation",
      };
    }
    const retailer = await prisma.retailer.findUnique({
      where: { retailerId: rawRetailerId.trim() },
    });
    if (!retailer) {
      return { ok: false, status: 404, message: "Retailer not found" };
    }
    return { ok: true, retailerId: retailer.retailerId };
  }

  return {
    ok: false,
    status: 403,
    message: "Access denied. Only retailers and administrators can manage inventory.",
  };
}

function parseNonNegativeInteger(value: unknown): number | null {
  if (typeof value === "boolean" || value === null || value === undefined || value === "") {
    return null;
  }
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(num) || num < 0) {
    return null;
  }
  return num;
}

function parsePositiveIntQueryParam(
  raw: unknown,
  defaultValue: number,
  paramName: string
): { ok: true; value: number } | { ok: false; message: string } {
  if (raw === undefined) {
    return { ok: true, value: defaultValue };
  }
  if (typeof raw !== "string" || !/^\d+$/.test(raw.trim())) {
    return { ok: false, message: `${paramName} must be a positive integer` };
  }
  const parsed = Number(raw.trim());
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    return { ok: false, message: `${paramName} must be a positive integer` };
  }
  return { ok: true, value: parsed };
}

export const createInventoryItem = async (req: Request, res: Response) => {
  try {
    const retailerRes = await resolveRetailerForCreate(req);
    if (!retailerRes.ok) {
      return res.status(retailerRes.status).json({ message: retailerRes.message });
    }

    const { productId, quantity, location } = req.body;

    if (typeof productId !== "string" || !UUID_REGEX.test(productId.trim())) {
      return res.status(400).json({ message: "Valid productId UUID is required" });
    }

    const parsedQuantity = parseNonNegativeInteger(quantity);
    if (parsedQuantity === null) {
      return res.status(400).json({
        message: "quantity must be a non-negative integer",
      });
    }

    if (location !== undefined && location !== null && typeof location !== "string") {
      return res.status(400).json({ message: "location must be a string" });
    }

    const cleanProductId = productId.trim();
    const product = await prisma.product.findUnique({
      where: { productId: cleanProductId },
      select: { productId: true },
    });

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    const existing = await prisma.inventoryItem.findUnique({
      where: {
        productId_retailerId: {
          productId: cleanProductId,
          retailerId: retailerRes.retailerId,
        },
      },
    });

    if (existing) {
      return res.status(409).json({
        message: "Inventory record already exists for this product and retailer",
      });
    }

    const cleanLocation =
      typeof location === "string" && location.trim() ? location.trim() : null;

    const inventory = await prisma.inventoryItem.create({
      data: {
        productId: cleanProductId,
        retailerId: retailerRes.retailerId,
        quantity: parsedQuantity,
        location: cleanLocation,
        dynamicPricingEnabled: false,
        sellingPrice: null,
        lastUpdated: new Date(),
      },
      include: {
        product: { select: PRODUCT_SUMMARY_SELECT },
        retailer: { select: { retailerId: true, name: true } },
      },
    });

    return res.status(201).json({
      message: "Product added to retailer inventory successfully",
      inventory,
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return res.status(409).json({
        message: "Inventory record already exists for this product and retailer",
      });
    }
    console.error("Create inventory error:", error);
    return res.status(500).json({ message: "Failed to add product to inventory" });
  }
};

export const getInventoryList = async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const pageCheck = parsePositiveIntQueryParam(req.query.page, 1, "page");
    if (!pageCheck.ok) {
      return res.status(400).json({ message: pageCheck.message });
    }

    const limitCheck = parsePositiveIntQueryParam(req.query.limit, 50, "limit");
    if (!limitCheck.ok) {
      return res.status(400).json({ message: limitCheck.message });
    }

    const page = pageCheck.value;
    const limit = Math.min(limitCheck.value, 100);
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};

    if (req.user.role === "RETAILER") {
      const retailer = await prisma.retailer.findFirst({
        where: { userId: req.user.userId },
      });
      if (!retailer) {
        return res.status(403).json({
          message: "No retailer account is linked to your user account",
        });
      }
      where.retailerId = retailer.retailerId;
    } else if (req.user.role === "ADMIN") {
      const filterRetailerId =
        typeof req.query.retailerId === "string" ? req.query.retailerId.trim() : "";
      if (filterRetailerId) {
        if (!UUID_REGEX.test(filterRetailerId)) {
          return res.status(400).json({ message: "Invalid retailerId filter" });
        }
        where.retailerId = filterRetailerId;
      }
    } else {
      return res.status(403).json({
        message: "Access denied. Only retailers and administrators can view inventory.",
      });
    }

    if (search) {
      where.OR = [
        { location: { contains: search, mode: "insensitive" } },
        { product: { name: { contains: search, mode: "insensitive" } } },
        { product: { sku: { contains: search, mode: "insensitive" } } },
        { product: { publicProductId: { contains: search, mode: "insensitive" } } },
        { product: { brand: { contains: search, mode: "insensitive" } } },
      ];
    }

    const [inventory, total] = await Promise.all([
      prisma.inventoryItem.findMany({
        where,
        orderBy: { lastUpdated: "desc" },
        skip,
        take: limit,
        include: {
          product: { select: PRODUCT_SUMMARY_SELECT },
          retailer: { select: { retailerId: true, name: true } },
        },
      }),
      prisma.inventoryItem.count({ where }),
    ]);

    return res.status(200).json({
      inventory,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error("Get inventory list error:", error);
    return res.status(500).json({ message: "Failed to retrieve inventory" });
  }
};

export const getInventoryById = async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const rawId = Array.isArray(req.params.inventoryId)
      ? req.params.inventoryId[0]
      : req.params.inventoryId;
    const inventoryId = (rawId || "").trim();

    if (!UUID_REGEX.test(inventoryId)) {
      return res.status(400).json({ message: "Invalid inventoryId UUID" });
    }

    const item = await prisma.inventoryItem.findUnique({
      where: { inventoryId },
      include: {
        product: { select: PRODUCT_SUMMARY_SELECT },
        retailer: { select: { retailerId: true, name: true, userId: true } },
      },
    });

    if (!item) {
      return res.status(404).json({ message: "Inventory record not found" });
    }

    if (req.user.role === "RETAILER") {
      const retailer = await prisma.retailer.findFirst({
        where: { userId: req.user.userId },
      });
      if (!retailer) {
        return res.status(403).json({
          message: "No retailer account is linked to your user account",
        });
      }
      if (item.retailerId !== retailer.retailerId) {
        return res.status(403).json({
          message: "Access denied. You do not own this inventory record.",
        });
      }
    } else if (req.user.role !== "ADMIN") {
      return res.status(403).json({
        message: "Access denied. Only retailers and administrators can view inventory.",
      });
    }

    return res.status(200).json({ inventory: item });
  } catch (error) {
    console.error("Get inventory by ID error:", error);
    return res.status(500).json({ message: "Failed to retrieve inventory record" });
  }
};

export const updateInventoryItem = async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const rawId = Array.isArray(req.params.inventoryId)
      ? req.params.inventoryId[0]
      : req.params.inventoryId;
    const inventoryId = (rawId || "").trim();

    if (!UUID_REGEX.test(inventoryId)) {
      return res.status(400).json({ message: "Invalid inventoryId UUID" });
    }

    const { quantity, location, productId, retailerId } = req.body;

    if (productId !== undefined || retailerId !== undefined) {
      return res.status(400).json({
        message: "productId and retailerId cannot be modified",
      });
    }

    if (quantity === undefined && location === undefined) {
      return res.status(400).json({
        message: "Provide at least one field to update (quantity or location)",
      });
    }

    let parsedQuantity: number | undefined;
    if (quantity !== undefined) {
      const q = parseNonNegativeInteger(quantity);
      if (q === null) {
        return res.status(400).json({
          message: "quantity must be a non-negative integer",
        });
      }
      parsedQuantity = q;
    }

    if (location !== undefined && location !== null && typeof location !== "string") {
      return res.status(400).json({ message: "location must be a string or null" });
    }

    const existing = await prisma.inventoryItem.findUnique({
      where: { inventoryId },
    });

    if (!existing) {
      return res.status(404).json({ message: "Inventory record not found" });
    }

    if (req.user.role === "RETAILER") {
      const retailer = await prisma.retailer.findFirst({
        where: { userId: req.user.userId },
      });
      if (!retailer) {
        return res.status(403).json({
          message: "No retailer account is linked to your user account",
        });
      }
      if (existing.retailerId !== retailer.retailerId) {
        return res.status(403).json({
          message: "Access denied. You do not own this inventory record.",
        });
      }
    } else if (req.user.role !== "ADMIN") {
      return res.status(403).json({
        message: "Access denied. Only retailers and administrators can update inventory.",
      });
    }

    const updated = await prisma.inventoryItem.update({
      where: { inventoryId },
      data: {
        ...(parsedQuantity !== undefined ? { quantity: parsedQuantity } : {}),
        ...(location !== undefined
          ? { location: typeof location === "string" && location.trim() ? location.trim() : null }
          : {}),
        lastUpdated: new Date(),
      },
      include: {
        product: { select: PRODUCT_SUMMARY_SELECT },
        retailer: { select: { retailerId: true, name: true } },
      },
    });

    return res.status(200).json({
      message: "Inventory record updated successfully",
      inventory: updated,
    });
  } catch (error) {
    console.error("Update inventory error:", error);
    return res.status(500).json({ message: "Failed to update inventory record" });
  }
};
