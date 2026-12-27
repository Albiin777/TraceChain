import { Request, Response } from "express";
import { Prisma } from "../../generated/prisma/client";
import prisma from "../config/prisma";
import {
  CategoryDefinition,
  findCategoryByKeyOrName,
  findSubcategory,
  getEffectiveCategoryPolicy,
} from "../config/categoryCatalog";
import {
  buildEntityRedirectUrl,
  generatePublicTypeId,
  getApplicableAttributes,
  slugifyPropertyKey,
  validateCategoryAttributes,
} from "../utils/productValidation";
import { recordPendingLedgerSubmission } from "../services/fabricGateway.service";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_TRACKING_MODES = ["INDIVIDUAL", "BATCH", "HYBRID"] as const;
const VALID_DATA_TYPES = ["TEXT", "NUMBER", "BOOLEAN", "DATE", "SELECT"] as const;

type ValidTrackingMode = (typeof VALID_TRACKING_MODES)[number];

class DuplicateProductTypeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DuplicateProductTypeError";
  }
}

export interface CustomAttributeDefinitionInput {
  key?: string;
  name: string;
  dataType: "TEXT" | "NUMBER" | "BOOLEAN" | "DATE" | "SELECT";
  description?: string;
  unit?: string;
  required?: boolean;
  defaultValue?: unknown;
  allowedValues?: string[];
  min?: number;
  max?: number;
}

function validateTrackingMode(
  raw: unknown,
  requiredDefault?: ValidTrackingMode
): { ok: true; value: ValidTrackingMode | undefined } | { ok: false; error: string } {
  if (raw === undefined) {
    return { ok: true, value: requiredDefault };
  }
  if (typeof raw !== "string" || !VALID_TRACKING_MODES.includes(raw as ValidTrackingMode)) {
    return {
      ok: false,
      error: `Invalid defaultTrackingMode "${String(raw)}". Must be one of: ${VALID_TRACKING_MODES.join(", ")}`,
    };
  }
  return { ok: true, value: raw as ValidTrackingMode };
}

function normalizeAttributeDefinitions(raw: unknown): {
  ok: true;
  definitions: Array<Record<string, unknown>>;
} | { ok: false; error: string } {
  if (raw === undefined || raw === null) return { ok: true, definitions: [] };
  if (!Array.isArray(raw)) {
    return { ok: false, error: "attributeDefinitions must be an array" };
  }

  const seen = new Set<string>();
  const normalized: Array<Record<string, unknown>> = [];

  for (const item of raw) {
    if (!item || typeof item !== "object") {
      return { ok: false, error: "Each attributeDefinition must be an object" };
    }
    const def = item as CustomAttributeDefinitionInput;
    const name = typeof def.name === "string" ? def.name.trim() : "";
    if (!name) return { ok: false, error: "Attribute definition name is required" };
    const key = slugifyPropertyKey(def.key && typeof def.key === "string" ? def.key : name);
    if (!key) return { ok: false, error: `Invalid attribute key for "${name}"` };
    if (seen.has(key)) {
      return { ok: false, error: `Duplicate attribute definition key "${key}"` };
    }
    seen.add(key);

    if (!VALID_DATA_TYPES.includes(def.dataType)) {
      return { ok: false, error: `Invalid dataType "${def.dataType}" for attribute "${name}"` };
    }

    normalized.push({
      key,
      name,
      dataType: def.dataType,
      description: typeof def.description === "string" ? def.description.trim() : "",
      unit: typeof def.unit === "string" && def.unit.trim() ? def.unit.trim() : undefined,
      required: Boolean(def.required),
      ...(def.defaultValue !== undefined ? { defaultValue: def.defaultValue } : {}),
      ...(Array.isArray(def.allowedValues) ? { allowedValues: def.allowedValues } : {}),
      ...(typeof def.min === "number" ? { min: def.min } : {}),
      ...(typeof def.max === "number" ? { max: def.max } : {}),
    });
  }

  return { ok: true, definitions: normalized };
}

function validateCustomAttributeValue(
  rawEntry: unknown,
  def: Record<string, unknown>
): { ok: true; entry: Record<string, unknown> } | { ok: false; error: string } {
  const name = String(def.name || def.key);
  const dataType = String(def.dataType) as (typeof VALID_DATA_TYPES)[number];
  const hasWrapper =
    typeof rawEntry === "object" && rawEntry !== null && "value" in (rawEntry as Record<string, unknown>);
  const rawVal = hasWrapper ? (rawEntry as { value: unknown }).value : rawEntry;
  const rawUnit = hasWrapper ? (rawEntry as { unit?: string }).unit : (def.unit as string | undefined);

  if (rawVal === undefined || rawVal === null || rawVal === "") {
    return { ok: false, error: `Default attribute "${name}" cannot be empty` };
  }

  let typedVal: string | number | boolean;
  if (dataType === "NUMBER") {
    const num = typeof rawVal === "number" ? rawVal : Number(rawVal);
    if (!Number.isFinite(num)) {
      return { ok: false, error: `Default attribute "${name}" must be a valid number` };
    }
    if (typeof def.min === "number" && num < def.min) {
      return { ok: false, error: `Default attribute "${name}" must be at least ${def.min}` };
    }
    if (typeof def.max === "number" && num > def.max) {
      return { ok: false, error: `Default attribute "${name}" must be at most ${def.max}` };
    }
    typedVal = num;
  } else if (dataType === "BOOLEAN") {
    if (typeof rawVal === "boolean") typedVal = rawVal;
    else if (rawVal === "true") typedVal = true;
    else if (rawVal === "false") typedVal = false;
    else return { ok: false, error: `Default attribute "${name}" must be a boolean` };
  } else if (dataType === "DATE") {
    const s = String(rawVal).trim();
    if (Number.isNaN(new Date(s).getTime())) {
      return { ok: false, error: `Default attribute "${name}" must be a valid date` };
    }
    typedVal = s;
  } else if (dataType === "SELECT") {
    const s = String(rawVal).trim();
    const allowed = Array.isArray(def.allowedValues) ? (def.allowedValues as string[]) : undefined;
    if (allowed && !allowed.includes(s)) {
      return {
        ok: false,
        error: `Default attribute "${name}" must be one of: ${allowed.join(", ")}`,
      };
    }
    typedVal = s;
  } else {
    const s = String(rawVal).trim();
    if (!s) return { ok: false, error: `Default attribute "${name}" cannot be blank` };
    typedVal = s;
  }

  return {
    ok: true,
    entry: {
      value: typedVal,
      dataType,
      ...(rawUnit ? { unit: String(rawUnit) } : {}),
    },
  };
}

function validateProductTypeDefaultAttributes(
  categoryDef: CategoryDefinition | undefined,
  subcategoryKey: string | undefined,
  rawDefaultAttributes: unknown,
  customDefs: Array<Record<string, unknown>>,
  enforceRequiredStandard: boolean
): { ok: true; attributes: Record<string, unknown> } | { ok: false; error: string } {
  if (rawDefaultAttributes === null) {
    return { ok: true, attributes: {} };
  }
  if (
    rawDefaultAttributes !== undefined &&
    (typeof rawDefaultAttributes !== "object" || Array.isArray(rawDefaultAttributes))
  ) {
    return { ok: false, error: "defaultAttributes must be an object" };
  }

  const inputObj = (rawDefaultAttributes as Record<string, unknown>) || {};
  const customDefsMap = new Map(customDefs.map((d) => [String(d.key), d]));
  const standardOnly: Record<string, unknown> = {};
  const mergedDefaults: Record<string, unknown> = {};

  for (const [k, v] of Object.entries(inputObj)) {
    const customDef = customDefsMap.get(k);
    if (customDef) {
      if (v === undefined || v === null || v === "") continue;
      const check = validateCustomAttributeValue(v, customDef);
      if (!check.ok) return check;
      mergedDefaults[k] = check.entry;
    } else {
      standardOnly[k] = v;
    }
  }

  if (enforceRequiredStandard) {
    const stdCheck = validateCategoryAttributes(categoryDef, subcategoryKey, standardOnly);
    if (!stdCheck.ok) return stdCheck;
    for (const [k, v] of Object.entries(stdCheck.attributes)) {
      mergedDefaults[k] = v;
    }
  } else if (Object.keys(standardOnly).length > 0 && categoryDef) {
    // On partial default updates, validate all provided standard attribute keys and types without rejecting omitted required fields
    const applicable = getApplicableAttributes(categoryDef, subcategoryKey);
    const byKey = new Map(applicable.map((a) => [a.key, a]));
    for (const [k, v] of Object.entries(standardOnly)) {
      if (v === undefined || v === null || v === "") continue;
      const attrDef = byKey.get(k);
      if (!attrDef) {
        return {
          ok: false,
          error: `Unknown standard attribute "${k}" for ${categoryDef.name}. Define it in attributeDefinitions first.`,
        };
      }
      const check = validateCustomAttributeValue(v, attrDef as unknown as Record<string, unknown>);
      if (!check.ok) return check;
      mergedDefaults[k] = check.entry;
    }
  } else {
    const stdCheck = validateCategoryAttributes(categoryDef, subcategoryKey, standardOnly);
    if (!stdCheck.ok) return stdCheck;
    for (const [k, v] of Object.entries(stdCheck.attributes)) {
      mergedDefaults[k] = v;
    }
  }

  return { ok: true, attributes: mergedDefaults };
}

export const createProductType = async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const {
      name,
      brand,
      model,
      sku,
      category,
      subcategory,
      description,
      manufacturerName,
      countryOfOrigin,
      imageUrl,
      defaultAttributes,
      attributeDefinitions,
      defaultTrackingMode,
    } = req.body;

    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({ message: "ProductType name is required" });
    }
    if (!category || typeof category !== "string" || !category.trim()) {
      return res.status(400).json({ message: "Category is required" });
    }

    const categoryDef = findCategoryByKeyOrName(category);
    if (!categoryDef) {
      return res.status(400).json({ message: `Unsupported category "${category}"` });
    }
    const subDef = subcategory ? findSubcategory(categoryDef, subcategory) : undefined;
    if (subcategory && !subDef) {
      return res.status(400).json({
        message: `Unsupported subcategory "${subcategory}" for category "${categoryDef.name}"`,
      });
    }

    const trackingCheck = validateTrackingMode(defaultTrackingMode, "BATCH");
    if (!trackingCheck.ok) {
      return res.status(400).json({ message: trackingCheck.error });
    }
    const trackingMode = trackingCheck.value!;

    const defsCheck = normalizeAttributeDefinitions(attributeDefinitions);
    if (!defsCheck.ok) {
      return res.status(400).json({ message: defsCheck.error });
    }

    const defaultsCheck = validateProductTypeDefaultAttributes(
      categoryDef,
      subDef?.key,
      defaultAttributes,
      defsCheck.definitions,
      true
    );
    if (!defaultsCheck.ok) {
      return res.status(400).json({ message: defaultsCheck.error });
    }

    const cleanName = name.trim();
    const cleanBrand = typeof brand === "string" && brand.trim() ? brand.trim() : null;
    const cleanModel = typeof model === "string" && model.trim() ? model.trim() : null;
    const cleanSku = typeof sku === "string" && sku.trim() ? sku.trim() : null;

    const creator = await prisma.user.findUnique({
      where: { userId: req.user.userId },
      select: { name: true, organization: true },
    });

    const publicTypeId = generatePublicTypeId();
    const lockKey = [
      "pt",
      req.user.userId,
      cleanName.toLowerCase(),
      (cleanBrand || "").toLowerCase(),
      (cleanModel || "").toLowerCase(),
      (cleanSku || "").toLowerCase(),
    ].join("|");

    const result = await prisma.$transaction(async (tx) => {
      // Serialize concurrent requests for the same manufacturer/name/brand/model/sku
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

      const existingCandidates = await tx.productType.findMany({
        where: {
          manufacturerId: req.user!.userId,
          name: { equals: cleanName, mode: "insensitive" },
        },
      });

      const duplicate = existingCandidates.find(
        (pt) =>
          (pt.brand || "").toLowerCase() === (cleanBrand || "").toLowerCase() &&
          (pt.model || "").toLowerCase() === (cleanModel || "").toLowerCase() &&
          (pt.sku || "").toLowerCase() === (cleanSku || "").toLowerCase()
      );
      if (duplicate) {
        throw new DuplicateProductTypeError(
          `ProductType "${cleanName}" with matching brand/model/SKU already exists (${duplicate.publicTypeId})`
        );
      }

      const productType = await tx.productType.create({
        data: {
          publicTypeId,
          manufacturerId: req.user!.userId,
          name: cleanName,
          brand: cleanBrand,
          model: cleanModel,
          sku: cleanSku,
          category: categoryDef.key,
          subcategory: subDef?.key || null,
          description: typeof description === "string" && description.trim() ? description.trim() : null,
          manufacturerName:
            typeof manufacturerName === "string" && manufacturerName.trim()
              ? manufacturerName.trim()
              : creator?.organization || creator?.name || null,
          countryOfOrigin:
            typeof countryOfOrigin === "string" && countryOfOrigin.trim()
              ? countryOfOrigin.trim()
              : null,
          imageUrl: typeof imageUrl === "string" && imageUrl.trim() ? imageUrl.trim() : null,
          defaultAttributes: defaultsCheck.attributes as object,
          attributeDefinitions: defsCheck.definitions as object[],
          attributeVersion: 1,
          defaultTrackingMode: trackingMode,
          isActive: true,
        },
      });

      const qrCode = await tx.qrCode.create({
        data: {
          productTypeId: productType.productTypeId,
          entityType: "PRODUCT_TYPE",
          codeData: publicTypeId,
          redirectUrl: buildEntityRedirectUrl("PRODUCT_TYPE", productType.productTypeId),
          qrType: "STATIC",
          isActive: true,
        },
      });

      const blockchainTx = await recordPendingLedgerSubmission(tx, {
        idempotencyKey: `fabric:RegisterProductType:${productType.productTypeId}`,
        functionName: "RegisterProductType",
        productTypeId: productType.productTypeId,
        payload: {
          productTypeId: productType.productTypeId,
          publicTypeId,
          name: cleanName,
          brand: cleanBrand,
          model: cleanModel,
          sku: cleanSku,
          category: categoryDef.key,
          subcategory: subDef?.key || null,
        },
      });

      return { productType, qrCode, blockchainTx };
    });

    return res.status(201).json({
      message: "ProductType created successfully",
      productType: result.productType,
      qrCode: result.qrCode,
      blockchainTransaction: result.blockchainTx,
    });
  } catch (error) {
    if (error instanceof DuplicateProductTypeError) {
      return res.status(409).json({ message: error.message });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return res.status(409).json({
        message: "ProductType with matching unique identifiers already exists",
      });
    }
    console.error("Create ProductType error:", error);
    return res.status(500).json({ message: "Failed to create ProductType" });
  }
};

export const searchProductTypes = async (req: Request, res: Response) => {
  try {
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const category = typeof req.query.category === "string" ? req.query.category.trim() : "";
    const subcategory =
      typeof req.query.subcategory === "string" ? req.query.subcategory.trim() : "";
    const mine = req.query.mine === "true";
    const includeInactive = req.query.includeInactive === "true";

    if (mine) {
      if (!req.user) {
        return res.status(401).json({ message: "Authentication required when mine=true" });
      }
      if (!["MANUFACTURER", "ADMIN"].includes(req.user.role)) {
        return res.status(403).json({
          message: "Access denied. Only manufacturers and admins can filter by own ProductTypes.",
        });
      }
    }

    const isAdmin = req.user?.role === "ADMIN";
    const where: Record<string, unknown> = {};

    if (mine && req.user) {
      where.manufacturerId = req.user.userId;
      if (!includeInactive) where.isActive = true;
    } else {
      if (!isAdmin || !includeInactive) {
        where.isActive = true;
      }
    }

    if (category && category !== "all") {
      const catDef = findCategoryByKeyOrName(category);
      where.category = catDef ? catDef.key : category;
    }
    if (subcategory && subcategory !== "all") {
      where.subcategory = subcategory;
    }
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { brand: { contains: search, mode: "insensitive" } },
        { model: { contains: search, mode: "insensitive" } },
        { sku: { contains: search, mode: "insensitive" } },
        { publicTypeId: { contains: search, mode: "insensitive" } },
      ];
    }

    const canViewInternalCounts = mine || isAdmin;

    const productTypes = await prisma.productType.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      select: {
        productTypeId: true,
        publicTypeId: true,
        name: true,
        brand: true,
        model: true,
        sku: true,
        category: true,
        subcategory: true,
        description: true,
        manufacturerName: true,
        countryOfOrigin: true,
        imageUrl: true,
        defaultAttributes: true,
        attributeDefinitions: true,
        attributeVersion: true,
        defaultTrackingMode: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        qrCodes: {
          where: { isActive: true },
          take: 1,
          select: { qrCodeId: true, codeData: true, redirectUrl: true, entityType: true },
        },
        manufacturer: { select: { name: true, organization: true } },
        ...(canViewInternalCounts
          ? {
              manufacturerId: true,
              _count: { select: { batches: true, units: true, products: true } },
            }
          : {}),
      },
    });

    return res.status(200).json({ productTypes });
  } catch (error) {
    console.error("Search ProductTypes error:", error);
    return res.status(500).json({ message: "Failed to search ProductTypes" });
  }
};

export const getProductTypeByIdentifier = async (req: Request, res: Response) => {
  try {
    const rawId = Array.isArray(req.params.identifier)
      ? req.params.identifier[0]
      : req.params.identifier;
    const identifier = (rawId || "").trim();
    if (!identifier) {
      return res.status(400).json({ message: "ProductType identifier is required" });
    }

    const isUuid = UUID_REGEX.test(identifier);
    const productType = await prisma.productType.findFirst({
      where: isUuid
        ? { productTypeId: identifier }
        : { publicTypeId: { equals: identifier, mode: "insensitive" } },
      include: {
        qrCodes: { where: { isActive: true } },
        manufacturer: { select: { name: true, organization: true } },
        batches: {
          orderBy: { createdAt: "desc" },
          take: 25,
          select: {
            batchId: true,
            publicBatchId: true,
            batchNumber: true,
            quantity: true,
            unit: true,
            status: true,
            manufacturingDate: true,
            expiryDate: true,
            createdAt: true,
          },
        },
        _count: { select: { batches: true, units: true, products: true } },
      },
    });

    if (!productType) {
      return res.status(404).json({ message: `ProductType "${identifier}" not found` });
    }

    const isOwnerOrAdmin =
      !!req.user && (req.user.role === "ADMIN" || req.user.userId === productType.manufacturerId);

    if (!productType.isActive && !isOwnerOrAdmin) {
      return res.status(404).json({ message: `ProductType "${identifier}" not found` });
    }

    const policy = getEffectiveCategoryPolicy(productType.category, productType.subcategory);
    const standardAttributes = policy.categoryDef
      ? getApplicableAttributes(policy.categoryDef, productType.subcategory || undefined)
      : [];

    // Do not expose internal batch production runs or internal manufacturer userId to public callers
    const publicOrScopedProductType = isOwnerOrAdmin
      ? productType
      : {
          productTypeId: productType.productTypeId,
          publicTypeId: productType.publicTypeId,
          name: productType.name,
          brand: productType.brand,
          model: productType.model,
          sku: productType.sku,
          category: productType.category,
          subcategory: productType.subcategory,
          description: productType.description,
          manufacturerName: productType.manufacturerName,
          countryOfOrigin: productType.countryOfOrigin,
          imageUrl: productType.imageUrl,
          defaultAttributes: productType.defaultAttributes,
          attributeDefinitions: productType.attributeDefinitions,
          attributeVersion: productType.attributeVersion,
          defaultTrackingMode: productType.defaultTrackingMode,
          isActive: productType.isActive,
          createdAt: productType.createdAt,
          updatedAt: productType.updatedAt,
          manufacturer: productType.manufacturer,
        };

    return res.status(200).json({
      productType: publicOrScopedProductType,
      qrCode: productType.qrCodes[0] || null,
      policy: {
        supportsExpiry: policy.supportsExpiry,
        requireExpiry: policy.requireExpiry,
        supportsManufacturingDate: policy.supportsManufacturingDate,
        supportsBatchNumber: policy.supportsBatchNumber,
        supportsDynamicExpiryPricing: policy.supportsDynamicExpiryPricing,
      },
      standardAttributes,
    });
  } catch (error) {
    console.error("Get ProductType error:", error);
    return res.status(500).json({ message: "Failed to retrieve ProductType" });
  }
};

export const updateProductTypeDefaults = async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const productTypeId = Array.isArray(req.params.productTypeId)
      ? req.params.productTypeId[0]
      : req.params.productTypeId;

    const existing = await prisma.productType.findUnique({ where: { productTypeId } });
    if (!existing) {
      return res.status(404).json({ message: "ProductType not found" });
    }
    if (req.user.role !== "ADMIN" && existing.manufacturerId !== req.user.userId) {
      return res.status(403).json({
        message: "Only the owning manufacturer or an admin can update ProductType defaults",
      });
    }

    const {
      description,
      brand,
      model,
      sku,
      countryOfOrigin,
      imageUrl,
      defaultAttributes,
      attributeDefinitions,
      defaultTrackingMode,
      isActive,
    } = req.body;

    const trackingCheck = validateTrackingMode(defaultTrackingMode);
    if (!trackingCheck.ok) {
      return res.status(400).json({ message: trackingCheck.error });
    }

    if (isActive !== undefined && typeof isActive !== "boolean") {
      return res.status(400).json({ message: "isActive must be a boolean" });
    }

    let nextDefs: Array<Record<string, unknown>> = Array.isArray(existing.attributeDefinitions)
      ? (existing.attributeDefinitions as Array<Record<string, unknown>>)
      : [];
    if (attributeDefinitions !== undefined) {
      const defsCheck = normalizeAttributeDefinitions(attributeDefinitions);
      if (!defsCheck.ok) {
        return res.status(400).json({ message: defsCheck.error });
      }
      nextDefs = defsCheck.definitions;
    }

    let nextDefaults = existing.defaultAttributes;
    if (defaultAttributes !== undefined) {
      const categoryDef = findCategoryByKeyOrName(existing.category);
      const defaultsCheck = validateProductTypeDefaultAttributes(
        categoryDef,
        existing.subcategory || undefined,
        defaultAttributes,
        nextDefs,
        false
      );
      if (!defaultsCheck.ok) {
        return res.status(400).json({ message: defaultsCheck.error });
      }
      nextDefaults = defaultsCheck.attributes as Prisma.JsonValue;
    }

    const nextVersion = existing.attributeVersion + 1;

    const updated = await prisma.$transaction(async (tx) => {
      // Only updates catalogue defaults for future registrations; historical snapshots remain untouched
      const pt = await tx.productType.update({
        where: { productTypeId },
        data: {
          ...(typeof description === "string" ? { description: description.trim() || null } : {}),
          ...(typeof brand === "string" ? { brand: brand.trim() || null } : {}),
          ...(typeof model === "string" ? { model: model.trim() || null } : {}),
          ...(typeof sku === "string" ? { sku: sku.trim() || null } : {}),
          ...(typeof countryOfOrigin === "string"
            ? { countryOfOrigin: countryOfOrigin.trim() || null }
            : {}),
          ...(typeof imageUrl === "string" ? { imageUrl: imageUrl.trim() || null } : {}),
          ...(trackingCheck.value ? { defaultTrackingMode: trackingCheck.value } : {}),
          ...(typeof isActive === "boolean" ? { isActive } : {}),
          defaultAttributes: nextDefaults as object,
          attributeDefinitions: nextDefs as object,
          attributeVersion: nextVersion,
        },
      });

      const blockchainTx = await recordPendingLedgerSubmission(tx, {
        idempotencyKey: `fabric:UpdateProductType:${productTypeId}:v${nextVersion}`,
        functionName: "UpdateProductType",
        productTypeId,
        payload: {
          productTypeId,
          attributeVersion: nextVersion,
          defaultAttributes: nextDefaults,
          isActive: pt.isActive,
        },
      });

      return { pt, blockchainTx };
    });

    return res.status(200).json({
      message: "ProductType defaults updated for future registrations (historical snapshots preserved)",
      productType: updated.pt,
      blockchainTransaction: updated.blockchainTx,
    });
  } catch (error) {
    console.error("Update ProductType error:", error);
    return res.status(500).json({ message: "Failed to update ProductType" });
  }
};

export const getProductTypeAttributes = async (req: Request, res: Response) => {
  try {
    const productTypeId = Array.isArray(req.params.productTypeId)
      ? req.params.productTypeId[0]
      : req.params.productTypeId;

    const pt = await prisma.productType.findUnique({ where: { productTypeId } });
    if (!pt) {
      return res.status(404).json({ message: "ProductType not found" });
    }

    const policy = getEffectiveCategoryPolicy(pt.category, pt.subcategory);
    const standardAttributes = policy.categoryDef
      ? getApplicableAttributes(policy.categoryDef, pt.subcategory || undefined)
      : [];

    return res.status(200).json({
      productTypeId: pt.productTypeId,
      publicTypeId: pt.publicTypeId,
      attributeVersion: pt.attributeVersion,
      standardAttributes,
      customAttributeDefinitions: pt.attributeDefinitions || [],
      defaultAttributes: pt.defaultAttributes || {},
      conditionFields: policy.categoryDef?.conditionFields || [],
    });
  } catch (error) {
    console.error("Get ProductType attributes error:", error);
    return res.status(500).json({ message: "Failed to retrieve ProductType attributes" });
  }
};
