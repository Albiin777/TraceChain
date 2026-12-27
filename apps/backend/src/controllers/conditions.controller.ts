import { Request, Response } from "express";
import prisma from "../config/prisma";
import { findCategoryByKeyOrName, findSubcategory } from "../config/categoryCatalog";
import { sanitizeManufacturingConditions } from "../utils/productValidation";

const ONE_HOUR_MS = 60 * 60 * 1000;

async function purgeExpiredPresets(manufacturerId: string) {
  await prisma.manufacturingConditionPreset.deleteMany({
    where: {
      manufacturerId,
      expiresAt: { lte: new Date() },
    },
  });
}

export const saveConditionPreset = async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const { category, subcategory, conditions } = req.body;

    if (!category || typeof category !== "string" || !subcategory || typeof subcategory !== "string") {
      return res.status(400).json({
        message: "Both category and subcategory are required to save manufacturing conditions",
      });
    }

    const categoryDef = findCategoryByKeyOrName(category);
    if (!categoryDef) {
      return res.status(400).json({ message: `Unsupported category "${category}"` });
    }

    const subDef = findSubcategory(categoryDef, subcategory);
    if (!subDef) {
      return res.status(400).json({
        message: `Unsupported subcategory "${subcategory}" for category "${categoryDef.name}"`,
      });
    }

    const sanitized = sanitizeManufacturingConditions(categoryDef.key, conditions);
    if (!sanitized.ok) {
      return res.status(400).json({ message: sanitized.error });
    }

    if (Object.keys(sanitized.conditions).length === 0) {
      return res.status(400).json({
        message: "Please enter at least one manufacturing or handling condition before saving",
      });
    }

    await purgeExpiredPresets(req.user.userId);

    const now = new Date();
    const expiresAt = new Date(now.getTime() + ONE_HOUR_MS);

    const preset = await prisma.manufacturingConditionPreset.upsert({
      where: {
        manufacturerId_category_subcategory: {
          manufacturerId: req.user.userId,
          category: categoryDef.key,
          subcategory: subDef.key,
        },
      },
      update: {
        conditions: sanitized.conditions,
        expiresAt,
      },
      create: {
        manufacturerId: req.user.userId,
        category: categoryDef.key,
        subcategory: subDef.key,
        conditions: sanitized.conditions,
        expiresAt,
      },
    });

    const remainingSeconds = Math.max(
      0,
      Math.floor((preset.expiresAt.getTime() - Date.now()) / 1000)
    );

    return res.status(200).json({
      message: "Manufacturing conditions saved for 1 hour",
      exists: true,
      preset: {
        presetId: preset.presetId,
        category: preset.category,
        subcategory: preset.subcategory,
        conditions: preset.conditions,
        createdAt: preset.createdAt,
        updatedAt: preset.updatedAt,
        expiresAt: preset.expiresAt,
      },
      remainingSeconds,
    });
  } catch (error) {
    console.error("Save condition preset error:", error);
    return res.status(500).json({ message: "Failed to save manufacturing conditions preset" });
  }
};

export const getActiveConditionPreset = async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const categoryRaw = typeof req.query.category === "string" ? req.query.category : "";
    const subcategoryRaw = typeof req.query.subcategory === "string" ? req.query.subcategory : "";

    if (!categoryRaw || !subcategoryRaw) {
      return res.status(400).json({
        message: "Query parameters category and subcategory are required",
      });
    }

    const categoryDef = findCategoryByKeyOrName(categoryRaw);
    const subDef = categoryDef ? findSubcategory(categoryDef, subcategoryRaw) : undefined;
    const categoryKey = categoryDef?.key || categoryRaw.trim();
    const subcategoryKey = subDef?.key || subcategoryRaw.trim();

    await purgeExpiredPresets(req.user.userId);

    const now = new Date();
    const preset = await prisma.manufacturingConditionPreset.findFirst({
      where: {
        manufacturerId: req.user.userId,
        category: categoryKey,
        subcategory: subcategoryKey,
        expiresAt: { gt: now },
      },
    });

    if (!preset) {
      return res.status(200).json({
        exists: false,
        preset: null,
        remainingSeconds: 0,
      });
    }

    const remainingSeconds = Math.max(
      0,
      Math.floor((preset.expiresAt.getTime() - now.getTime()) / 1000)
    );

    return res.status(200).json({
      exists: true,
      preset: {
        presetId: preset.presetId,
        category: preset.category,
        subcategory: preset.subcategory,
        conditions: preset.conditions,
        createdAt: preset.createdAt,
        updatedAt: preset.updatedAt,
        expiresAt: preset.expiresAt,
      },
      remainingSeconds,
    });
  } catch (error) {
    console.error("Get condition preset error:", error);
    return res.status(500).json({ message: "Failed to retrieve manufacturing conditions preset" });
  }
};

export const deleteConditionPreset = async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const categoryRaw = typeof req.query.category === "string" ? req.query.category : "";
    const subcategoryRaw = typeof req.query.subcategory === "string" ? req.query.subcategory : "";

    if (!categoryRaw || !subcategoryRaw) {
      return res.status(400).json({
        message: "Query parameters category and subcategory are required",
      });
    }

    const categoryDef = findCategoryByKeyOrName(categoryRaw);
    const subDef = categoryDef ? findSubcategory(categoryDef, subcategoryRaw) : undefined;

    await prisma.manufacturingConditionPreset.deleteMany({
      where: {
        manufacturerId: req.user.userId,
        category: categoryDef?.key || categoryRaw.trim(),
        subcategory: subDef?.key || subcategoryRaw.trim(),
      },
    });

    return res.status(200).json({ message: "Manufacturing conditions preset cleared" });
  } catch (error) {
    console.error("Delete condition preset error:", error);
    return res.status(500).json({ message: "Failed to delete manufacturing conditions preset" });
  }
};
