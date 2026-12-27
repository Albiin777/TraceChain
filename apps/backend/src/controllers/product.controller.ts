import { Request, Response } from "express";
import prisma from "../config/prisma";
import {
  findCategoryByKeyOrName,
  findSubcategory,
  getEffectiveCategoryPolicy,
} from "../config/categoryCatalog";
import {
  generatePublicProductId,
  sanitizeManufacturingConditions,
  slugifyPropertyKey,
  validateCategoryAttributes,
  validateCustomProperties,
} from "../utils/productValidation";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function buildQrRedirectUrl(productId: string): string {
  const base = (process.env.QR_BASE_URL || "https://tracechain.app").replace(/\/$/, "");
  return `${base}/batch/${productId}`;
}

export const registerProduct = async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const {
      name,
      description,
      category,
      subcategory,
      sku,
      brand,
      manufacturerName,
      countryOfOrigin,
      batchNumber,
      imageUrl,
      manufacturingDate,
      expiryDate,
      quantityOriginal,
      quantity,
      basePrice,
      unit,
      attributes,
      manufacturingConditions,
      customProperties,
    } = req.body;

    const resolvedQuantity =
      quantityOriginal !== undefined ? Number(quantityOriginal) : Number(quantity);
    const resolvedPrice = basePrice !== undefined ? Number(basePrice) : NaN;

    if (
      !name ||
      typeof name !== "string" ||
      !name.trim() ||
      !unit ||
      typeof unit !== "string" ||
      !unit.trim() ||
      !Number.isInteger(resolvedQuantity) ||
      resolvedQuantity <= 0 ||
      !Number.isFinite(resolvedPrice) ||
      resolvedPrice < 0
    ) {
      return res.status(400).json({
        message: "Please provide valid product name, unit, positive integer quantity, and non-negative basePrice",
      });
    }

    const categoryDef = findCategoryByKeyOrName(category);
    if (category && !categoryDef) {
      return res.status(400).json({
        message: `Unsupported category "${category}". Fetch GET /api/categories for valid categories.`,
      });
    }

    const subDef = categoryDef ? findSubcategory(categoryDef, subcategory) : undefined;
    if (categoryDef && subcategory && !subDef) {
      return res.status(400).json({
        message: `Unsupported subcategory "${subcategory}" for category "${categoryDef.name}".`,
      });
    }

    const normalizedCategory = categoryDef ? categoryDef.key : category || null;
    const normalizedSubcategory = subDef ? subDef.key : subcategory || null;
    const policy = getEffectiveCategoryPolicy(normalizedCategory, normalizedSubcategory);

    let parsedMfgDate: Date | null = null;
    if (manufacturingDate !== undefined && manufacturingDate !== null && manufacturingDate !== "") {
      parsedMfgDate = new Date(manufacturingDate);
      if (Number.isNaN(parsedMfgDate.getTime())) {
        return res.status(400).json({ message: "Invalid manufacturingDate" });
      }
    }

    let parsedExpiryDate: Date | null = null;
    if (expiryDate !== undefined && expiryDate !== null && expiryDate !== "") {
      parsedExpiryDate = new Date(expiryDate);
      if (Number.isNaN(parsedExpiryDate.getTime())) {
        return res.status(400).json({ message: "Invalid expiryDate" });
      }
    }

    if (policy.requireExpiry && !parsedExpiryDate) {
      return res.status(400).json({
        message: `Expiry date is required for ${subDef?.name || categoryDef?.name || "this product category"}`,
      });
    }

    if (parsedMfgDate && parsedExpiryDate && parsedExpiryDate <= parsedMfgDate) {
      return res.status(400).json({
        message: "Expiry date must be after manufacturing date",
      });
    }

    const attrValidation = validateCategoryAttributes(
      categoryDef,
      normalizedSubcategory || undefined,
      attributes
    );
    if (!attrValidation.ok) {
      return res.status(400).json({ message: attrValidation.error });
    }

    const customPropValidation = validateCustomProperties(customProperties);
    if (!customPropValidation.ok) {
      return res.status(400).json({ message: customPropValidation.error });
    }

    const conditionSanitization = sanitizeManufacturingConditions(
      normalizedCategory || undefined,
      manufacturingConditions
    );
    if (!conditionSanitization.ok) {
      return res.status(400).json({ message: conditionSanitization.error });
    }

    const creator = await prisma.user.findUnique({
      where: { userId: req.user.userId },
      select: { name: true, organization: true },
    });

    const publicProductId = generatePublicProductId();

    const result = await prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          publicProductId,
          name: name.trim(),
          description: typeof description === "string" && description.trim() ? description.trim() : null,
          category: normalizedCategory,
          subcategory: normalizedSubcategory,
          sku: typeof sku === "string" && sku.trim() ? sku.trim() : null,
          brand: typeof brand === "string" && brand.trim() ? brand.trim() : null,
          manufacturerName:
            typeof manufacturerName === "string" && manufacturerName.trim()
              ? manufacturerName.trim()
              : creator?.organization || creator?.name || null,
          countryOfOrigin:
            typeof countryOfOrigin === "string" && countryOfOrigin.trim()
              ? countryOfOrigin.trim()
              : null,
          batchNumber:
            typeof batchNumber === "string" && batchNumber.trim() ? batchNumber.trim() : null,
          imageUrl: typeof imageUrl === "string" && imageUrl.trim() ? imageUrl.trim() : null,
          manufacturingDate: parsedMfgDate,
          expiryDate: parsedExpiryDate,
          quantityOriginal: resolvedQuantity,
          basePrice: resolvedPrice,
          unit: unit.trim(),
          attributes: attrValidation.attributes,
          manufacturingConditions: conditionSanitization.conditions,
          createdBy: req.user!.userId,
          currentOwnerId: req.user!.userId,
        },
      });

      if (customPropValidation.properties.length > 0) {
        await tx.productCustomProperty.createMany({
          data: customPropValidation.properties.map((cp) => ({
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

      const redirectUrl = buildQrRedirectUrl(product.productId);
      const qrCode = await tx.qrCode.create({
        data: {
          productId: product.productId,
          codeData: publicProductId,
          redirectUrl,
          qrType: "STATIC",
          isActive: true,
        },
      });

      const initialEvent = await tx.supplyChainEvent.create({
        data: {
          productId: product.productId,
          userId: req.user!.userId,
          eventType: "MANUFACTURED",
          quantity: resolvedQuantity,
          description: `Product registered (${publicProductId})`,
        },
      });

      const savedCustomProperties = await tx.productCustomProperty.findMany({
        where: { productId: product.productId },
        orderBy: { createdAt: "asc" },
      });

      return { product, qrCode, initialEvent, savedCustomProperties };
    });

    return res.status(201).json({
      message: "Product batch registered successfully",
      product: {
        ...result.product,
        qrCode: result.qrCode,
        customProperties: result.savedCustomProperties,
      },
      qrCode: result.qrCode,
      customProperties: result.savedCustomProperties,
    });
  } catch (error) {
    console.error("Product registration error:", error);
    return res.status(500).json({ message: "Product registration failed" });
  }
};

export const getProducts = async (req: Request, res: Response) => {
  try {
    const category = typeof req.query.category === "string" ? req.query.category.trim() : undefined;
    const subcategory =
      typeof req.query.subcategory === "string" ? req.query.subcategory.trim() : undefined;
    const search = typeof req.query.search === "string" ? req.query.search.trim() : undefined;
    const mine = req.query.mine === "true";

    const where: Record<string, unknown> = {};
    if (category && category !== "all") {
      const catDef = findCategoryByKeyOrName(category);
      where.category = catDef ? catDef.key : category;
    }
    if (subcategory && subcategory !== "all") {
      where.subcategory = subcategory;
    }
    if (mine && req.user) {
      where.createdBy = req.user.userId;
    }
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { publicProductId: { contains: search, mode: "insensitive" } },
        { sku: { contains: search, mode: "insensitive" } },
        { batchNumber: { contains: search, mode: "insensitive" } },
        { brand: { contains: search, mode: "insensitive" } },
      ];
    }

    const products = await prisma.product.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        qrCodes: { where: { isActive: true }, take: 1 },
        customProperties: { orderBy: { createdAt: "asc" } },
        creator: { select: { userId: true, name: true, organization: true, role: true } },
        currentOwner: { select: { userId: true, name: true, organization: true, role: true } },
        events: { orderBy: { eventTimestamp: "asc" } },
      },
    });

    return res.status(200).json({ products });
  } catch (error) {
    console.error("Get products error:", error);
    return res.status(500).json({ message: "Failed to retrieve products" });
  }
};

export const getProductByIdentifier = async (req: Request, res: Response) => {
  try {
    const rawId = Array.isArray(req.params.identifier)
      ? req.params.identifier[0]
      : req.params.identifier;
    const identifier = (rawId || "").trim();
    if (!identifier) {
      return res.status(400).json({ message: "Product identifier is required" });
    }

    const isUuid = UUID_REGEX.test(identifier);
    const product = await prisma.product.findFirst({
      where: isUuid
        ? { productId: identifier }
        : {
            publicProductId: {
              equals: identifier,
              mode: "insensitive",
            },
          },
      include: {
        qrCodes: { where: { isActive: true } },
        customProperties: { orderBy: { createdAt: "asc" } },
        productType: {
          select: {
            productTypeId: true,
            publicTypeId: true,
            name: true,
            brand: true,
            model: true,
            sku: true,
            category: true,
            subcategory: true,
            attributeVersion: true,
          },
        },
        batch: {
          include: {
            units: {
              select: {
                unitId: true,
                publicUnitId: true,
                serialNumber: true,
                status: true,
              },
            },
          },
        },
        productUnit: true,
        creator: { select: { userId: true, name: true, organization: true, role: true } },
        currentOwner: { select: { userId: true, name: true, organization: true, role: true } },
        events: {
          orderBy: { eventTimestamp: "asc" },
          include: {
            user: { select: { userId: true, name: true, organization: true, role: true } },
          },
        },
        blockchainTransactions: { orderBy: { recordedAt: "asc" } },
      },
    });

    if (!product) {
      return res.status(404).json({ message: `Product "${identifier}" not found` });
    }

    const policy = getEffectiveCategoryPolicy(product.category, product.subcategory);

    return res.status(200).json({
      product,
      qrCode: product.qrCodes[0] || null,
      customProperties: product.customProperties,
      events: product.events,
      transactions: product.blockchainTransactions,
      categoryPolicy: {
        categoryName: policy.categoryDef?.name || product.category,
        subcategoryName: policy.subcategoryDef?.name || product.subcategory,
        supportsExpiry: policy.supportsExpiry,
        supportsDynamicExpiryPricing: policy.supportsDynamicExpiryPricing,
      },
    });
  } catch (error) {
    console.error("Get product by identifier error:", error);
    return res.status(500).json({ message: "Failed to retrieve product details" });
  }
};

export const addCustomPropertyToProduct = async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const productId = Array.isArray(req.params.productId)
      ? req.params.productId[0]
      : req.params.productId;

    const product = await prisma.product.findUnique({ where: { productId } });
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    if (req.user.role !== "ADMIN" && product.createdBy !== req.user.userId) {
      return res.status(403).json({
        message: "Only the originating manufacturer or an admin can add custom properties to this product",
      });
    }

    const validation = validateCustomProperties([req.body]);
    if (!validation.ok) {
      return res.status(400).json({ message: validation.error });
    }
    const prop = validation.properties[0];

    const existing = await prisma.productCustomProperty.findUnique({
      where: {
        productId_key: {
          productId: product.productId,
          key: prop.key,
        },
      },
    });

    if (existing) {
      return res.status(409).json({
        message: `Custom property with key "${prop.key}" already exists on this product`,
      });
    }

    const created = await prisma.productCustomProperty.create({
      data: {
        productId: product.productId,
        key: prop.key,
        name: prop.name,
        dataType: prop.dataType,
        value: prop.value,
        unit: prop.unit,
        description: prop.description,
        promotionStatus: prop.promotionStatus,
        createdBy: req.user.userId,
      },
    });

    return res.status(201).json({
      message: "Custom property added successfully",
      property: created,
    });
  } catch (error) {
    console.error("Add custom property error:", error);
    return res.status(500).json({ message: "Failed to add custom property" });
  }
};

export const updateCustomPropertyPromotion = async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const productId = Array.isArray(req.params.productId)
      ? req.params.productId[0]
      : req.params.productId;
    const propertyId = Array.isArray(req.params.propertyId)
      ? req.params.propertyId[0]
      : req.params.propertyId;
    const { status } = req.body as { status?: string };

    const property = await prisma.productCustomProperty.findFirst({
      where: { propertyId, productId },
      include: { product: { select: { createdBy: true } } },
    });

    if (!property) {
      return res.status(404).json({ message: "Custom property not found" });
    }

    if (status === "PENDING_REVIEW") {
      if (req.user.role !== "ADMIN" && property.product.createdBy !== req.user.userId) {
        return res.status(403).json({ message: "Access denied" });
      }
    } else if (status === "APPROVED" || status === "REJECTED") {
      if (req.user.role !== "ADMIN") {
        return res.status(403).json({
          message: "Only an administrator can approve or reject template promotion",
        });
      }
    } else {
      return res.status(400).json({
        message: "Invalid promotion status. Expected PENDING_REVIEW, APPROVED, or REJECTED",
      });
    }

    const updated = await prisma.productCustomProperty.update({
      where: { propertyId },
      data: { promotionStatus: status },
    });

    return res.status(200).json({
      message: `Custom property promotion status updated to ${status}`,
      property: updated,
    });
  } catch (error) {
    console.error("Promote custom property error:", error);
    return res.status(500).json({ message: "Failed to update promotion status" });
  }
};

export const resolveQrCode = async (req: Request, res: Response) => {
  try {
    const rawCode = Array.isArray(req.params.codeData)
      ? req.params.codeData[0]
      : req.params.codeData;
    const codeData = (rawCode || "").trim();
    if (!codeData) {
      return res.status(400).json({ message: "QR code data is required" });
    }

    let qr = await prisma.qrCode.findFirst({
      where: {
        isActive: true,
        OR: [
          { codeData: { equals: codeData, mode: "insensitive" } },
          ...(UUID_REGEX.test(codeData)
            ? [
                { productId: codeData },
                { batchId: codeData },
                { unitId: codeData },
                { productTypeId: codeData },
              ]
            : []),
        ],
      },
    });

    if (!qr) {
      const [unit, batch, productType, product] = await Promise.all([
        prisma.productUnit.findFirst({
          where: UUID_REGEX.test(codeData)
            ? { unitId: codeData }
            : {
                OR: [
                  { publicUnitId: { equals: codeData, mode: "insensitive" } },
                  { serialNumber: { equals: codeData, mode: "insensitive" } },
                ],
              },
          include: { qrCodes: { where: { isActive: true }, take: 1 } },
        }),
        prisma.batch.findFirst({
          where: UUID_REGEX.test(codeData)
            ? { batchId: codeData }
            : { publicBatchId: { equals: codeData, mode: "insensitive" } },
          include: { qrCodes: { where: { isActive: true }, take: 1 } },
        }),
        prisma.productType.findFirst({
          where: UUID_REGEX.test(codeData)
            ? { productTypeId: codeData }
            : { publicTypeId: { equals: codeData, mode: "insensitive" } },
          include: { qrCodes: { where: { isActive: true }, take: 1 } },
        }),
        prisma.product.findFirst({
          where: UUID_REGEX.test(codeData)
            ? { productId: codeData }
            : { publicProductId: { equals: codeData, mode: "insensitive" } },
          include: { qrCodes: { where: { isActive: true }, take: 1 } },
        }),
      ]);

      qr =
        unit?.qrCodes[0] ||
        batch?.qrCodes[0] ||
        product?.qrCodes[0] ||
        productType?.qrCodes[0] ||
        null;
    }

    if (!qr) {
      return res.status(404).json({ message: `No active QR record found for "${codeData}"` });
    }

    const updatedQr = await prisma.qrCode.update({
      where: { qrCodeId: qr.qrCodeId },
      data: {
        scanCount: { increment: 1 },
        lastScannedAt: new Date(),
      },
    });

    // Build safe public traceability summary (excludes retailer-private inventory/sales/personal info)
    let resolvedEntity: Record<string, unknown> | null = null;
    if (updatedQr.unitId) {
      resolvedEntity = await prisma.productUnit.findUnique({
        where: { unitId: updatedQr.unitId },
        select: {
          unitId: true,
          publicUnitId: true,
          serialNumber: true,
          imei: true,
          status: true,
          manufacturingDate: true,
          warrantyInfo: true,
          attributeSnapshot: true,
          productType: {
            select: {
              productTypeId: true,
              publicTypeId: true,
              name: true,
              brand: true,
              model: true,
              category: true,
              subcategory: true,
              manufacturerName: true,
              countryOfOrigin: true,
            },
          },
          batch: {
            select: { batchId: true, publicBatchId: true, batchNumber: true },
          },
          events: {
            orderBy: { eventTimestamp: "asc" },
            select: {
              eventId: true,
              eventType: true,
              location: true,
              description: true,
              eventTimestamp: true,
              user: { select: { name: true, organization: true, role: true } },
            },
          },
        },
      });
    } else if (updatedQr.batchId) {
      resolvedEntity = await prisma.batch.findUnique({
        where: { batchId: updatedQr.batchId },
        select: {
          batchId: true,
          publicBatchId: true,
          batchNumber: true,
          quantity: true,
          unit: true,
          status: true,
          manufacturingDate: true,
          expiryDate: true,
          manufacturingConditions: true,
          batchAttributes: true,
          productType: {
            select: {
              productTypeId: true,
              publicTypeId: true,
              name: true,
              brand: true,
              model: true,
              category: true,
              subcategory: true,
              manufacturerName: true,
              countryOfOrigin: true,
            },
          },
          units: {
            select: { unitId: true, publicUnitId: true, serialNumber: true, status: true },
          },
          events: {
            orderBy: { eventTimestamp: "asc" },
            select: {
              eventId: true,
              eventType: true,
              location: true,
              description: true,
              eventTimestamp: true,
              user: { select: { name: true, organization: true, role: true } },
            },
          },
        },
      });
    } else if (updatedQr.productId) {
      resolvedEntity = await prisma.product.findUnique({
        where: { productId: updatedQr.productId },
        select: {
          productId: true,
          publicProductId: true,
          name: true,
          brand: true,
          category: true,
          subcategory: true,
          manufacturerName: true,
          countryOfOrigin: true,
          status: true,
          trackingMode: true,
          manufacturingDate: true,
          expiryDate: true,
          attributes: true,
          manufacturingConditions: true,
          events: {
            orderBy: { eventTimestamp: "asc" },
            select: {
              eventId: true,
              eventType: true,
              location: true,
              description: true,
              eventTimestamp: true,
              user: { select: { name: true, organization: true, role: true } },
            },
          },
        },
      });
    } else if (updatedQr.productTypeId) {
      resolvedEntity = await prisma.productType.findUnique({
        where: { productTypeId: updatedQr.productTypeId },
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
          defaultAttributes: true,
        },
      });
    }

    return res.status(200).json({
      entityType: updatedQr.entityType,
      productId: updatedQr.productId,
      productTypeId: updatedQr.productTypeId,
      batchId: updatedQr.batchId,
      unitId: updatedQr.unitId,
      codeData: updatedQr.codeData,
      redirectUrl: updatedQr.redirectUrl,
      scanCount: updatedQr.scanCount,
      resolvedEntity,
    });
  } catch (error) {
    console.error("Resolve QR error:", error);
    return res.status(500).json({ message: "Failed to resolve QR code" });
  }
};

export { slugifyPropertyKey };
