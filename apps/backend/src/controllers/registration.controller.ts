import { Request, Response } from "express";
import prisma from "../config/prisma";
import {
  findCategoryByKeyOrName,
  getEffectiveCategoryPolicy,
} from "../config/categoryCatalog";
import {
  buildEntityRedirectUrl,
  generatePublicBatchId,
  generatePublicUnitId,
  sanitizeManufacturingConditions,
  validateCategoryAttributes,
  validateCustomProperties,
} from "../utils/productValidation";
import { recordPendingLedgerSubmission } from "../services/fabricGateway.service";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mergeAttributesWithDefaults(
  productType: {
    category: string;
    subcategory: string | null;
    defaultAttributes: unknown;
    attributeDefinitions: unknown;
  },
  incomingAttributes: unknown
) {
  const categoryDef = findCategoryByKeyOrName(productType.category);
  const defaultsObj =
    productType.defaultAttributes &&
    typeof productType.defaultAttributes === "object" &&
    !Array.isArray(productType.defaultAttributes)
      ? (productType.defaultAttributes as Record<string, unknown>)
      : {};
  const overrideObj =
    incomingAttributes &&
    typeof incomingAttributes === "object" &&
    !Array.isArray(incomingAttributes)
      ? (incomingAttributes as Record<string, unknown>)
      : {};

  const combined = { ...defaultsObj, ...overrideObj };

  const customDefs = Array.isArray(productType.attributeDefinitions)
    ? (productType.attributeDefinitions as Array<{ key?: string }>)
    : [];
  const customKeys = new Set(customDefs.map((d) => String(d.key || "")).filter(Boolean));

  const standardInput: Record<string, unknown> = {};
  const customSnap: Record<string, unknown> = {};

  for (const [k, v] of Object.entries(combined)) {
    if (v === undefined || v === null || v === "") continue;
    if (customKeys.has(k)) {
      customSnap[k] = v;
    } else {
      standardInput[k] = v;
    }
  }

  const check = validateCategoryAttributes(
    categoryDef,
    productType.subcategory || undefined,
    standardInput
  );
  if (!check.ok) {
    return { ok: false as const, error: check.error };
  }

  return {
    ok: true as const,
    snapshot: {
      ...check.attributes,
      ...customSnap,
    },
  };
}

export const registerBatchOnly = async (req: Request, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ message: "Authentication required" });

    const {
      productTypeId,
      batchNumber,
      quantity,
      unit,
      basePrice,
      manufacturingDate,
      expiryDate,
      attributes,
      manufacturingConditions,
      customProperties,
      updateProductTypeDefaults,
      description,
    } = req.body;

    const resolvedQty = Number(quantity);
    const resolvedPrice = basePrice !== undefined ? Number(basePrice) : 0;

    if (
      !productTypeId ||
      !batchNumber ||
      typeof batchNumber !== "string" ||
      !batchNumber.trim() ||
      !unit ||
      typeof unit !== "string" ||
      !unit.trim() ||
      !Number.isInteger(resolvedQty) ||
      resolvedQty <= 0 ||
      !Number.isFinite(resolvedPrice) ||
      resolvedPrice < 0
    ) {
      return res.status(400).json({
        message: "productTypeId, batchNumber, unit, positive integer quantity, and non-negative basePrice are required",
      });
    }

    const pt = await prisma.productType.findUnique({ where: { productTypeId } });
    if (!pt) return res.status(404).json({ message: "ProductType not found" });
    if (!pt.isActive) return res.status(400).json({ message: "ProductType is inactive" });
    if (req.user.role !== "ADMIN" && pt.manufacturerId !== req.user.userId) {
      return res.status(403).json({ message: "You do not own this ProductType" });
    }

    const dupBatch = await prisma.batch.findUnique({
      where: {
        manufacturerId_productTypeId_batchNumber: {
          manufacturerId: pt.manufacturerId,
          productTypeId: pt.productTypeId,
          batchNumber: batchNumber.trim(),
        },
      },
    });
    if (dupBatch) {
      return res.status(409).json({
        message: `Batch number "${batchNumber.trim()}" already exists for this ProductType. Create a new batch number for a new production run.`,
      });
    }

    const policy = getEffectiveCategoryPolicy(pt.category, pt.subcategory);
    let parsedMfgDate: Date | null = null;
    if (manufacturingDate) {
      parsedMfgDate = new Date(manufacturingDate);
      if (Number.isNaN(parsedMfgDate.getTime())) {
        return res.status(400).json({ message: "Invalid manufacturingDate" });
      }
    }
    let parsedExpiryDate: Date | null = null;
    if (expiryDate) {
      parsedExpiryDate = new Date(expiryDate);
      if (Number.isNaN(parsedExpiryDate.getTime())) {
        return res.status(400).json({ message: "Invalid expiryDate" });
      }
    }
    if (policy.requireExpiry && !parsedExpiryDate) {
      return res.status(400).json({
        message: `Expiry date is required for ${policy.subcategoryDef?.name || policy.categoryDef?.name}`,
      });
    }
    if (parsedMfgDate && parsedExpiryDate && parsedExpiryDate <= parsedMfgDate) {
      return res.status(400).json({ message: "Expiry date must be after manufacturing date" });
    }

    const merged = mergeAttributesWithDefaults(pt, attributes);
    if (!merged.ok) return res.status(400).json({ message: merged.error });

    const customPropCheck = validateCustomProperties(customProperties);
    if (!customPropCheck.ok) return res.status(400).json({ message: customPropCheck.error });

    const condCheck = sanitizeManufacturingConditions(pt.category, manufacturingConditions);
    if (!condCheck.ok) return res.status(400).json({ message: condCheck.error });

    const publicBatchId = generatePublicBatchId();

    const result = await prisma.$transaction(async (tx) => {
      let effectiveVersion = pt.attributeVersion;
      if (updateProductTypeDefaults === true) {
        effectiveVersion = pt.attributeVersion + 1;
        await tx.productType.update({
          where: { productTypeId: pt.productTypeId },
          data: {
            defaultAttributes: merged.snapshot as object,
            attributeVersion: effectiveVersion,
          },
        });
      }

      const batch = await tx.batch.create({
        data: {
          publicBatchId,
          productTypeId: pt.productTypeId,
          batchNumber: batchNumber.trim(),
          quantity: resolvedQty,
          unit: unit.trim(),
          manufacturingDate: parsedMfgDate,
          expiryDate: parsedExpiryDate,
          manufacturingConditions: condCheck.conditions,
          batchAttributes: merged.snapshot as object,
          manufacturerId: req.user!.userId,
          currentOwnerId: req.user!.userId,
          status: "REGISTERED",
        },
      });

      const product = await tx.product.create({
        data: {
          publicProductId: publicBatchId,
          productTypeId: pt.productTypeId,
          batchId: batch.batchId,
          trackingMode: "BATCH",
          attributeVersion: effectiveVersion,
          name: pt.name,
          description: typeof description === "string" && description.trim() ? description.trim() : pt.description,
          category: pt.category,
          subcategory: pt.subcategory,
          sku: pt.sku,
          brand: pt.brand,
          manufacturerName: pt.manufacturerName,
          countryOfOrigin: pt.countryOfOrigin,
          batchNumber: batch.batchNumber,
          imageUrl: pt.imageUrl,
          manufacturingDate: parsedMfgDate,
          expiryDate: parsedExpiryDate,
          quantityOriginal: resolvedQty,
          basePrice: resolvedPrice,
          unit: unit.trim(),
          attributes: merged.snapshot as object,
          manufacturingConditions: condCheck.conditions,
          status: "REGISTERED",
          createdBy: req.user!.userId,
          currentOwnerId: req.user!.userId,
        },
      });

      if (customPropCheck.properties.length > 0) {
        await tx.productCustomProperty.createMany({
          data: customPropCheck.properties.map((cp) => ({
            productId: product.productId,
            key: cp.key,
            name: cp.name,
            dataType: cp.dataType,
            value: cp.value,
            unit: cp.unit,
            description: cp.description,
            promotionStatus: cp.promotionStatus,
            createdBy: req.user!.userId,
          })),
        });
      }

      const qrCode = await tx.qrCode.create({
        data: {
          productId: product.productId,
          productTypeId: pt.productTypeId,
          batchId: batch.batchId,
          entityType: "BATCH",
          codeData: publicBatchId,
          redirectUrl: buildEntityRedirectUrl("BATCH", batch.batchId),
          qrType: "STATIC",
          isActive: true,
        },
      });

      const event = await tx.supplyChainEvent.create({
        data: {
          productId: product.productId,
          batchId: batch.batchId,
          userId: req.user!.userId,
          eventType: "MANUFACTURED",
          quantity: resolvedQty,
          description: `Batch ${batch.batchNumber} (${publicBatchId}) registered under ${pt.publicTypeId}`,
        },
      });

      const blockchainTx = await recordPendingLedgerSubmission(tx, {
        idempotencyKey: `fabric:RegisterBatch:${batch.batchId}`,
        functionName: "RegisterBatch",
        productId: product.productId,
        productTypeId: pt.productTypeId,
        batchId: batch.batchId,
        eventId: event.eventId,
        payload: {
          batchId: batch.batchId,
          publicBatchId,
          productTypeId: pt.productTypeId,
          trackingMode: "BATCH",
          batchNumber: batch.batchNumber,
          quantity: resolvedQty,
          unit: unit.trim(),
        },
      });

      return { batch, product, qrCode, event, blockchainTx };
    });

    return res.status(201).json({
      message: "Batch registered successfully",
      ...result,
    });
  } catch (error) {
    console.error("registerBatchOnly error:", error);
    return res.status(500).json({ message: "Failed to register batch" });
  }
};

export const registerIndividualItem = async (req: Request, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ message: "Authentication required" });

    const {
      productTypeId,
      serialNumber,
      imei,
      identifiers,
      warrantyInfo,
      manufacturingDate,
      expiryDate,
      basePrice,
      unit,
      attributes,
      manufacturingConditions,
      customProperties,
      updateProductTypeDefaults,
      description,
    } = req.body;

    const resolvedPrice = basePrice !== undefined ? Number(basePrice) : 0;
    const resolvedUnit = typeof unit === "string" && unit.trim() ? unit.trim() : "units";

    if (
      !productTypeId ||
      !serialNumber ||
      typeof serialNumber !== "string" ||
      !serialNumber.trim() ||
      !Number.isFinite(resolvedPrice) ||
      resolvedPrice < 0
    ) {
      return res.status(400).json({
        message: "productTypeId, serialNumber, and non-negative basePrice are required",
      });
    }

    const pt = await prisma.productType.findUnique({ where: { productTypeId } });
    if (!pt) return res.status(404).json({ message: "ProductType not found" });
    if (!pt.isActive) return res.status(400).json({ message: "ProductType is inactive" });
    if (req.user.role !== "ADMIN" && pt.manufacturerId !== req.user.userId) {
      return res.status(403).json({ message: "You do not own this ProductType" });
    }

    const cleanSerial = serialNumber.trim();
    const cleanImei = typeof imei === "string" && imei.trim() ? imei.trim() : null;

    const dupSerial = await prisma.productUnit.findUnique({
      where: {
        manufacturerId_serialNumber: {
          manufacturerId: pt.manufacturerId,
          serialNumber: cleanSerial,
        },
      },
    });
    if (dupSerial) {
      return res.status(409).json({
        message: `Serial number "${cleanSerial}" is already registered (${dupSerial.publicUnitId})`,
      });
    }

    if (cleanImei) {
      const dupImei = await prisma.productUnit.findUnique({ where: { imei: cleanImei } });
      if (dupImei) {
        return res.status(409).json({
          message: `IMEI "${cleanImei}" is already registered (${dupImei.publicUnitId})`,
        });
      }
    }

    let parsedMfgDate: Date | null = null;
    if (manufacturingDate) {
      parsedMfgDate = new Date(manufacturingDate);
      if (Number.isNaN(parsedMfgDate.getTime())) {
        return res.status(400).json({ message: "Invalid manufacturingDate" });
      }
    }
    let parsedExpiryDate: Date | null = null;
    if (expiryDate) {
      parsedExpiryDate = new Date(expiryDate);
      if (Number.isNaN(parsedExpiryDate.getTime())) {
        return res.status(400).json({ message: "Invalid expiryDate" });
      }
    }

    const merged = mergeAttributesWithDefaults(pt, attributes);
    if (!merged.ok) return res.status(400).json({ message: merged.error });

    const customPropCheck = validateCustomProperties(customProperties);
    if (!customPropCheck.ok) return res.status(400).json({ message: customPropCheck.error });

    const condCheck = sanitizeManufacturingConditions(pt.category, manufacturingConditions);
    if (!condCheck.ok) return res.status(400).json({ message: condCheck.error });

    const publicUnitId = generatePublicUnitId();

    const result = await prisma.$transaction(async (tx) => {
      let effectiveVersion = pt.attributeVersion;
      if (updateProductTypeDefaults === true) {
        effectiveVersion = pt.attributeVersion + 1;
        await tx.productType.update({
          where: { productTypeId: pt.productTypeId },
          data: {
            defaultAttributes: merged.snapshot as object,
            attributeVersion: effectiveVersion,
          },
        });
      }

      const productUnit = await tx.productUnit.create({
        data: {
          publicUnitId,
          productTypeId: pt.productTypeId,
          manufacturerId: req.user!.userId,
          serialNumber: cleanSerial,
          imei: cleanImei,
          identifiers:
            identifiers && typeof identifiers === "object" && !Array.isArray(identifiers)
              ? identifiers
              : undefined,
          attributeSnapshot: merged.snapshot as object,
          manufacturingDate: parsedMfgDate,
          warrantyInfo:
            warrantyInfo && typeof warrantyInfo === "object" && !Array.isArray(warrantyInfo)
              ? warrantyInfo
              : undefined,
          currentOwnerId: req.user!.userId,
          status: "REGISTERED",
        },
      });

      const product = await tx.product.create({
        data: {
          publicProductId: publicUnitId,
          productTypeId: pt.productTypeId,
          unitId: productUnit.unitId,
          trackingMode: "INDIVIDUAL",
          attributeVersion: effectiveVersion,
          name: pt.name,
          description: typeof description === "string" && description.trim() ? description.trim() : pt.description,
          category: pt.category,
          subcategory: pt.subcategory,
          sku: pt.sku,
          brand: pt.brand,
          manufacturerName: pt.manufacturerName,
          countryOfOrigin: pt.countryOfOrigin,
          imageUrl: pt.imageUrl,
          manufacturingDate: parsedMfgDate,
          expiryDate: parsedExpiryDate,
          quantityOriginal: 1,
          basePrice: resolvedPrice,
          unit: resolvedUnit,
          attributes: merged.snapshot as object,
          manufacturingConditions: condCheck.conditions,
          status: "REGISTERED",
          createdBy: req.user!.userId,
          currentOwnerId: req.user!.userId,
        },
      });

      if (customPropCheck.properties.length > 0) {
        await tx.productCustomProperty.createMany({
          data: customPropCheck.properties.map((cp) => ({
            productId: product.productId,
            key: cp.key,
            name: cp.name,
            dataType: cp.dataType,
            value: cp.value,
            unit: cp.unit,
            description: cp.description,
            promotionStatus: cp.promotionStatus,
            createdBy: req.user!.userId,
          })),
        });
      }

      const qrCode = await tx.qrCode.create({
        data: {
          productId: product.productId,
          productTypeId: pt.productTypeId,
          unitId: productUnit.unitId,
          entityType: "UNIT",
          codeData: publicUnitId,
          redirectUrl: buildEntityRedirectUrl("UNIT", productUnit.unitId),
          qrType: "STATIC",
          isActive: true,
        },
      });

      const event = await tx.supplyChainEvent.create({
        data: {
          productId: product.productId,
          unitId: productUnit.unitId,
          userId: req.user!.userId,
          eventType: "MANUFACTURED",
          quantity: 1,
          description: `Individual unit ${publicUnitId} (S/N: ${cleanSerial}) registered under ${pt.publicTypeId}`,
        },
      });

      const blockchainTx = await recordPendingLedgerSubmission(tx, {
        idempotencyKey: `fabric:RegisterProductUnit:${productUnit.unitId}`,
        functionName: "RegisterProductUnit",
        productId: product.productId,
        productTypeId: pt.productTypeId,
        unitId: productUnit.unitId,
        eventId: event.eventId,
        payload: {
          unitId: productUnit.unitId,
          publicUnitId,
          productTypeId: pt.productTypeId,
          serialNumber: cleanSerial,
          imei: cleanImei,
        },
      });

      return { productUnit, product, qrCode, event, blockchainTx };
    });

    return res.status(201).json({
      message: "Individual product unit registered successfully",
      ...result,
    });
  } catch (error) {
    console.error("registerIndividualItem error:", error);
    return res.status(500).json({ message: "Failed to register individual product unit" });
  }
};

export const registerHybridBatch = async (req: Request, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ message: "Authentication required" });

    const {
      productTypeId,
      batchNumber,
      quantity,
      unit,
      basePrice,
      manufacturingDate,
      expiryDate,
      attributes,
      manufacturingConditions,
      customProperties,
      updateProductTypeDefaults,
      description,
      units,
    } = req.body;

    const resolvedQty = Number(quantity);
    const resolvedPrice = basePrice !== undefined ? Number(basePrice) : 0;
    const resolvedUnit = typeof unit === "string" && unit.trim() ? unit.trim() : "units";

    if (
      !productTypeId ||
      !batchNumber ||
      typeof batchNumber !== "string" ||
      !batchNumber.trim() ||
      !Number.isInteger(resolvedQty) ||
      resolvedQty <= 0 ||
      !Number.isFinite(resolvedPrice) ||
      resolvedPrice < 0
    ) {
      return res.status(400).json({
        message: "productTypeId, batchNumber, positive integer quantity, and non-negative basePrice are required",
      });
    }

    if (!Array.isArray(units) || units.length === 0) {
      return res.status(400).json({
        message: "Hybrid registration requires a non-empty units array with serial numbers",
      });
    }
    if (units.length > resolvedQty) {
      return res.status(400).json({
        message: `units count (${units.length}) cannot exceed batch quantity (${resolvedQty})`,
      });
    }

    const pt = await prisma.productType.findUnique({ where: { productTypeId } });
    if (!pt) return res.status(404).json({ message: "ProductType not found" });
    if (!pt.isActive) return res.status(400).json({ message: "ProductType is inactive" });
    if (req.user.role !== "ADMIN" && pt.manufacturerId !== req.user.userId) {
      return res.status(403).json({ message: "You do not own this ProductType" });
    }

    const dupBatch = await prisma.batch.findUnique({
      where: {
        manufacturerId_productTypeId_batchNumber: {
          manufacturerId: pt.manufacturerId,
          productTypeId: pt.productTypeId,
          batchNumber: batchNumber.trim(),
        },
      },
    });
    if (dupBatch) {
      return res.status(409).json({
        message: `Batch number "${batchNumber.trim()}" already exists for this ProductType`,
      });
    }

    // Validate serials and IMEIs in payload and against DB
    const seenSerials = new Set<string>();
    const seenImeis = new Set<string>();
    const parsedUnits: Array<{
      serialNumber: string;
      imei: string | null;
      identifiers?: Record<string, unknown>;
      warrantyInfo?: Record<string, unknown>;
      attributes?: Record<string, unknown>;
    }> = [];

    for (let i = 0; i < units.length; i++) {
      const u = units[i] as Record<string, unknown>;
      const serial = typeof u.serialNumber === "string" ? u.serialNumber.trim() : "";
      if (!serial) {
        return res.status(400).json({ message: `units[${i}].serialNumber is required` });
      }
      if (seenSerials.has(serial.toLowerCase())) {
        return res.status(400).json({ message: `Duplicate serial number "${serial}" in batch payload` });
      }
      seenSerials.add(serial.toLowerCase());

      const imei = typeof u.imei === "string" && u.imei.trim() ? u.imei.trim() : null;
      if (imei) {
        if (seenImeis.has(imei)) {
          return res.status(400).json({ message: `Duplicate IMEI "${imei}" in batch payload` });
        }
        seenImeis.add(imei);
      }

      parsedUnits.push({
        serialNumber: serial,
        imei,
        identifiers:
          u.identifiers && typeof u.identifiers === "object" && !Array.isArray(u.identifiers)
            ? (u.identifiers as Record<string, unknown>)
            : undefined,
        warrantyInfo:
          u.warrantyInfo && typeof u.warrantyInfo === "object" && !Array.isArray(u.warrantyInfo)
            ? (u.warrantyInfo as Record<string, unknown>)
            : undefined,
        attributes:
          u.attributes && typeof u.attributes === "object" && !Array.isArray(u.attributes)
            ? (u.attributes as Record<string, unknown>)
            : undefined,
      });
    }

    const existingSerials = await prisma.productUnit.findMany({
      where: {
        manufacturerId: pt.manufacturerId,
        serialNumber: { in: parsedUnits.map((u) => u.serialNumber) },
      },
      select: { serialNumber: true },
    });
    if (existingSerials.length > 0) {
      return res.status(409).json({
        message: `Serial number(s) already registered: ${existingSerials.map((s) => s.serialNumber).join(", ")}`,
      });
    }

    const imeisToCheck = parsedUnits.map((u) => u.imei).filter((x): x is string => Boolean(x));
    if (imeisToCheck.length > 0) {
      const existingImeis = await prisma.productUnit.findMany({
        where: { imei: { in: imeisToCheck } },
        select: { imei: true },
      });
      if (existingImeis.length > 0) {
        return res.status(409).json({
          message: `IMEI(s) already registered: ${existingImeis.map((x) => x.imei).join(", ")}`,
        });
      }
    }

    let parsedMfgDate: Date | null = null;
    if (manufacturingDate) {
      parsedMfgDate = new Date(manufacturingDate);
      if (Number.isNaN(parsedMfgDate.getTime())) {
        return res.status(400).json({ message: "Invalid manufacturingDate" });
      }
    }
    let parsedExpiryDate: Date | null = null;
    if (expiryDate) {
      parsedExpiryDate = new Date(expiryDate);
      if (Number.isNaN(parsedExpiryDate.getTime())) {
        return res.status(400).json({ message: "Invalid expiryDate" });
      }
    }

    const mergedBatchAttrs = mergeAttributesWithDefaults(pt, attributes);
    if (!mergedBatchAttrs.ok) return res.status(400).json({ message: mergedBatchAttrs.error });

    const customPropCheck = validateCustomProperties(customProperties);
    if (!customPropCheck.ok) return res.status(400).json({ message: customPropCheck.error });

    const condCheck = sanitizeManufacturingConditions(pt.category, manufacturingConditions);
    if (!condCheck.ok) return res.status(400).json({ message: condCheck.error });

    const publicBatchId = generatePublicBatchId();

    const result = await prisma.$transaction(async (tx) => {
      let effectiveVersion = pt.attributeVersion;
      if (updateProductTypeDefaults === true) {
        effectiveVersion = pt.attributeVersion + 1;
        await tx.productType.update({
          where: { productTypeId: pt.productTypeId },
          data: {
            defaultAttributes: mergedBatchAttrs.snapshot as object,
            attributeVersion: effectiveVersion,
          },
        });
      }

      const batch = await tx.batch.create({
        data: {
          publicBatchId,
          productTypeId: pt.productTypeId,
          batchNumber: batchNumber.trim(),
          quantity: resolvedQty,
          unit: resolvedUnit,
          manufacturingDate: parsedMfgDate,
          expiryDate: parsedExpiryDate,
          manufacturingConditions: condCheck.conditions,
          batchAttributes: mergedBatchAttrs.snapshot as object,
          manufacturerId: req.user!.userId,
          currentOwnerId: req.user!.userId,
          status: "REGISTERED",
        },
      });

      const product = await tx.product.create({
        data: {
          publicProductId: publicBatchId,
          productTypeId: pt.productTypeId,
          batchId: batch.batchId,
          trackingMode: "HYBRID",
          attributeVersion: effectiveVersion,
          name: pt.name,
          description: typeof description === "string" && description.trim() ? description.trim() : pt.description,
          category: pt.category,
          subcategory: pt.subcategory,
          sku: pt.sku,
          brand: pt.brand,
          manufacturerName: pt.manufacturerName,
          countryOfOrigin: pt.countryOfOrigin,
          batchNumber: batch.batchNumber,
          imageUrl: pt.imageUrl,
          manufacturingDate: parsedMfgDate,
          expiryDate: parsedExpiryDate,
          quantityOriginal: resolvedQty,
          basePrice: resolvedPrice,
          unit: resolvedUnit,
          attributes: mergedBatchAttrs.snapshot as object,
          manufacturingConditions: condCheck.conditions,
          status: "REGISTERED",
          createdBy: req.user!.userId,
          currentOwnerId: req.user!.userId,
        },
      });

      if (customPropCheck.properties.length > 0) {
        await tx.productCustomProperty.createMany({
          data: customPropCheck.properties.map((cp) => ({
            productId: product.productId,
            key: cp.key,
            name: cp.name,
            dataType: cp.dataType,
            value: cp.value,
            unit: cp.unit,
            description: cp.description,
            promotionStatus: cp.promotionStatus,
            createdBy: req.user!.userId,
          })),
        });
      }

      const batchQrCode = await tx.qrCode.create({
        data: {
          productId: product.productId,
          productTypeId: pt.productTypeId,
          batchId: batch.batchId,
          entityType: "BATCH",
          codeData: publicBatchId,
          redirectUrl: buildEntityRedirectUrl("BATCH", batch.batchId),
          qrType: "STATIC",
          isActive: true,
        },
      });

      const batchEvent = await tx.supplyChainEvent.create({
        data: {
          productId: product.productId,
          batchId: batch.batchId,
          userId: req.user!.userId,
          eventType: "MANUFACTURED",
          quantity: resolvedQty,
          description: `Hybrid batch ${batch.batchNumber} (${publicBatchId}) registered with ${parsedUnits.length} tracked units`,
        },
      });

      const batchLedgerTx = await recordPendingLedgerSubmission(tx, {
        idempotencyKey: `fabric:RegisterBatch:${batch.batchId}`,
        functionName: "RegisterBatch",
        productId: product.productId,
        productTypeId: pt.productTypeId,
        batchId: batch.batchId,
        eventId: batchEvent.eventId,
        payload: {
          batchId: batch.batchId,
          publicBatchId,
          productTypeId: pt.productTypeId,
          trackingMode: "HYBRID",
          batchNumber: batch.batchNumber,
          quantity: resolvedQty,
          unitCount: parsedUnits.length,
        },
      });

      const createdUnits = [];
      for (const u of parsedUnits) {
        const publicUnitId = generatePublicUnitId();
        const itemSnap = u.attributes
          ? { ...mergedBatchAttrs.snapshot, ...u.attributes }
          : mergedBatchAttrs.snapshot;

        const createdUnit = await tx.productUnit.create({
          data: {
            publicUnitId,
            productTypeId: pt.productTypeId,
            batchId: batch.batchId,
            manufacturerId: req.user!.userId,
            serialNumber: u.serialNumber,
            imei: u.imei,
            identifiers: u.identifiers as object | undefined,
            attributeSnapshot: itemSnap as object,
            manufacturingDate: parsedMfgDate,
            warrantyInfo: u.warrantyInfo as object | undefined,
            currentOwnerId: req.user!.userId,
            status: "REGISTERED",
          },
        });

        const unitQr = await tx.qrCode.create({
          data: {
            productId: product.productId,
            productTypeId: pt.productTypeId,
            unitId: createdUnit.unitId,
            entityType: "UNIT",
            codeData: publicUnitId,
            redirectUrl: buildEntityRedirectUrl("UNIT", createdUnit.unitId),
            qrType: "STATIC",
            isActive: true,
          },
        });

        const unitEvent = await tx.supplyChainEvent.create({
          data: {
            productId: product.productId,
            batchId: batch.batchId,
            unitId: createdUnit.unitId,
            userId: req.user!.userId,
            eventType: "MANUFACTURED",
            quantity: 1,
            description: `Unit ${publicUnitId} (S/N: ${u.serialNumber}) registered in hybrid batch ${batch.batchNumber}`,
          },
        });

        await recordPendingLedgerSubmission(tx, {
          idempotencyKey: `fabric:RegisterProductUnit:${createdUnit.unitId}`,
          functionName: "RegisterProductUnit",
          productId: product.productId,
          productTypeId: pt.productTypeId,
          batchId: batch.batchId,
          unitId: createdUnit.unitId,
          eventId: unitEvent.eventId,
          payload: {
            unitId: createdUnit.unitId,
            publicUnitId,
            batchId: batch.batchId,
            serialNumber: u.serialNumber,
          },
        });

        createdUnits.push({ ...createdUnit, qrCode: unitQr });
      }

      return {
        batch,
        product,
        qrCode: batchQrCode,
        units: createdUnits,
        event: batchEvent,
        blockchainTransaction: batchLedgerTx,
      };
    });

    return res.status(201).json({
      message: `Hybrid batch registered with ${result.units.length} individually tracked units`,
      ...result,
    });
  } catch (error) {
    console.error("registerHybridBatch error:", error);
    return res.status(500).json({ message: "Failed to register hybrid batch" });
  }
};

export const getBatchDetails = async (req: Request, res: Response) => {
  try {
    const rawId = Array.isArray(req.params.identifier)
      ? req.params.identifier[0]
      : req.params.identifier;
    const identifier = (rawId || "").trim();
    if (!identifier) return res.status(400).json({ message: "Batch identifier is required" });

    const isUuid = UUID_REGEX.test(identifier);
    const batch = await prisma.batch.findFirst({
      where: isUuid
        ? { batchId: identifier }
        : {
            OR: [
              { publicBatchId: { equals: identifier, mode: "insensitive" } },
              { batchNumber: { equals: identifier, mode: "insensitive" } },
            ],
          },
      include: {
        productType: true,
        manufacturer: { select: { userId: true, name: true, organization: true, role: true } },
        currentOwner: { select: { userId: true, name: true, organization: true, role: true } },
        qrCodes: { where: { isActive: true } },
        units: {
          orderBy: { createdAt: "asc" },
          include: { qrCodes: { where: { isActive: true }, take: 1 } },
        },
        events: {
          orderBy: { eventTimestamp: "asc" },
          include: { user: { select: { userId: true, name: true, organization: true, role: true } } },
        },
        blockchainTransactions: { orderBy: { recordedAt: "asc" } },
      },
    });

    if (!batch) {
      return res.status(404).json({ message: `Batch "${identifier}" not found` });
    }

    return res.status(200).json({
      batch,
      qrCode: batch.qrCodes[0] || null,
      units: batch.units,
      events: batch.events,
      transactions: batch.blockchainTransactions,
    });
  } catch (error) {
    console.error("getBatchDetails error:", error);
    return res.status(500).json({ message: "Failed to retrieve batch details" });
  }
};

export const getBatchUnits = async (req: Request, res: Response) => {
  try {
    const rawId = Array.isArray(req.params.identifier)
      ? req.params.identifier[0]
      : req.params.identifier;
    const identifier = (rawId || "").trim();
    const isUuid = UUID_REGEX.test(identifier);

    const batch = await prisma.batch.findFirst({
      where: isUuid
        ? { batchId: identifier }
        : { publicBatchId: { equals: identifier, mode: "insensitive" } },
      select: { batchId: true, publicBatchId: true, batchNumber: true },
    });
    if (!batch) return res.status(404).json({ message: "Batch not found" });

    const units = await prisma.productUnit.findMany({
      where: { batchId: batch.batchId },
      orderBy: { createdAt: "asc" },
      include: {
        qrCodes: { where: { isActive: true }, take: 1 },
        currentOwner: { select: { userId: true, name: true, organization: true, role: true } },
      },
    });

    return res.status(200).json({ batch, units });
  } catch (error) {
    console.error("getBatchUnits error:", error);
    return res.status(500).json({ message: "Failed to retrieve batch units" });
  }
};

export const getUnitDetails = async (req: Request, res: Response) => {
  try {
    const rawId = Array.isArray(req.params.identifier)
      ? req.params.identifier[0]
      : req.params.identifier;
    const identifier = (rawId || "").trim();
    if (!identifier) return res.status(400).json({ message: "Unit identifier is required" });

    const isUuid = UUID_REGEX.test(identifier);
    const unit = await prisma.productUnit.findFirst({
      where: isUuid
        ? { unitId: identifier }
        : {
            OR: [
              { publicUnitId: { equals: identifier, mode: "insensitive" } },
              { serialNumber: { equals: identifier, mode: "insensitive" } },
              { imei: { equals: identifier, mode: "insensitive" } },
            ],
          },
      include: {
        productType: true,
        batch: {
          select: {
            batchId: true,
            publicBatchId: true,
            batchNumber: true,
            manufacturingDate: true,
            expiryDate: true,
            manufacturingConditions: true,
            status: true,
          },
        },
        manufacturer: { select: { userId: true, name: true, organization: true, role: true } },
        currentOwner: { select: { userId: true, name: true, organization: true, role: true } },
        qrCodes: { where: { isActive: true } },
        events: {
          orderBy: { eventTimestamp: "asc" },
          include: { user: { select: { userId: true, name: true, organization: true, role: true } } },
        },
        blockchainTransactions: { orderBy: { recordedAt: "asc" } },
      },
    });

    if (!unit) {
      return res.status(404).json({ message: `Product unit "${identifier}" not found` });
    }

    return res.status(200).json({
      unit,
      qrCode: unit.qrCodes[0] || null,
      events: unit.events,
      transactions: unit.blockchainTransactions,
    });
  } catch (error) {
    console.error("getUnitDetails error:", error);
    return res.status(500).json({ message: "Failed to retrieve unit details" });
  }
};
