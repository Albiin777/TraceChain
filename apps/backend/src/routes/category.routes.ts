import { Router } from "express";
import {
  CATEGORY_CATALOG,
  findCategoryByKeyOrName,
  getEffectiveCategoryPolicy,
} from "../config/categoryCatalog";
import { getApplicableAttributes } from "../utils/productValidation";

const router = Router();

router.get("/", (_req, res) => {
  return res.json({
    categories: CATEGORY_CATALOG,
    totalCategories: CATEGORY_CATALOG.length,
  });
});

router.get("/:categoryKey", (req, res) => {
  const { categoryKey } = req.params;
  const subcategory = typeof req.query.subcategory === "string" ? req.query.subcategory : undefined;
  const category = findCategoryByKeyOrName(categoryKey);

  if (!category) {
    return res.status(404).json({ message: `Category "${categoryKey}" not found` });
  }

  const policy = getEffectiveCategoryPolicy(category.key, subcategory);
  const applicableAttributes = getApplicableAttributes(category, subcategory);
  const applicableConditions = category.conditionFields.filter(
    (c) => !c.subcategoryKeys || (policy.subcategoryDef && c.subcategoryKeys.includes(policy.subcategoryDef.key))
  );

  return res.json({
    category,
    subcategory: policy.subcategoryDef || null,
    policy: {
      supportsExpiry: policy.supportsExpiry,
      requireExpiry: policy.requireExpiry,
      supportsManufacturingDate: policy.supportsManufacturingDate,
      supportsBatchNumber: policy.supportsBatchNumber,
      supportsDynamicExpiryPricing: policy.supportsDynamicExpiryPricing,
    },
    attributes: applicableAttributes,
    conditionFields: applicableConditions,
  });
});

export default router;
