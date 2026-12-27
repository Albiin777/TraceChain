import { Request, Response } from "express";
import prisma from "../config/prisma";
import { recordPendingLedgerSubmission } from "../services/fabricGateway.service";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const VALID_EVENT_TYPES = [
  "MANUFACTURED",
  "PACKAGED",
  "SHIPPED",
  "RECEIVED",
  "DELIVERED",
  "UPDATED",
  "OWNERSHIP_TRANSFER",
  "SOLD",
  "EXPIRED",
  "WASTED",
  "RECALLED",
] as const;

const VALID_STATUSES = [
  "REGISTERED",
  "IN_TRANSIT",
  "IN_STORAGE",
  "AT_RETAILER",
  "SOLD",
  "EXPIRED",
  "WASTED",
  "RECALLED",
  "DONATED",
  "RECYCLED",
] as const;

const ROLE_ALLOWED_EVENTS: Record<string, string[]> = {
  ADMIN: [...VALID_EVENT_TYPES],
  MANUFACTURER: ["MANUFACTURED", "PACKAGED", "SHIPPED", "UPDATED", "OWNERSHIP_TRANSFER", "RECALLED"],
  SUPPLIER: ["RECEIVED", "PACKAGED", "SHIPPED", "UPDATED", "OWNERSHIP_TRANSFER", "WASTED", "EXPIRED"],
  CARRIER: ["SHIPPED", "DELIVERED", "UPDATED"],
  RETAILER: ["RECEIVED", "DELIVERED", "UPDATED", "OWNERSHIP_TRANSFER", "SOLD", "EXPIRED", "WASTED"],
};

export const recordLifecycleEvent = async (req: Request, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ message: "Authentication required" });

    const {
      targetType,
      targetId,
      eventType,
      location,
      temperature,
      humidity,
      quantity,
      description,
      newStatus,
      newOwnerId,
    } = req.body;

    const normTarget = typeof targetType === "string" ? targetType.trim().toUpperCase() : "";
    const normEvent = typeof eventType === "string" ? eventType.trim().toUpperCase() : "";

    if (!["PRODUCT", "BATCH", "UNIT"].includes(normTarget)) {
      return res.status(400).json({ message: "targetType must be PRODUCT, BATCH, or UNIT" });
    }
    if (!VALID_EVENT_TYPES.includes(normEvent as (typeof VALID_EVENT_TYPES)[number])) {
      return res.status(400).json({ message: `Invalid eventType "${eventType}"` });
    }

    const allowedForRole = ROLE_ALLOWED_EVENTS[req.user.role] || [];
    if (!allowedForRole.includes(normEvent)) {
      return res.status(403).json({
        message: `Role ${req.user.role} is not permitted to record ${normEvent} events`,
      });
    }

    if (newStatus && !VALID_STATUSES.includes(newStatus)) {
      return res.status(400).json({ message: `Invalid newStatus "${newStatus}"` });
    }

    if (newStatus === "RECALLED" && !["MANUFACTURER", "ADMIN"].includes(req.user.role)) {
      return res.status(403).json({ message: "Only MANUFACTURER or ADMIN can recall products" });
    }

    const identifier = typeof targetId === "string" ? targetId.trim() : "";
    if (!identifier) {
      return res.status(400).json({ message: "targetId is required" });
    }

    const isUuid = UUID_REGEX.test(identifier);
    let resolvedProductId: string | null = null;
    let resolvedBatchId: string | null = null;
    let resolvedUnitId: string | null = null;

    if (normTarget === "BATCH") {
      const batch = await prisma.batch.findFirst({
        where: isUuid
          ? { batchId: identifier }
          : { publicBatchId: { equals: identifier, mode: "insensitive" } },
        include: { products: { select: { productId: true }, take: 1 } },
      });
      if (!batch) return res.status(404).json({ message: `Batch "${identifier}" not found` });
      resolvedBatchId = batch.batchId;
      resolvedProductId = batch.products[0]?.productId || null;
    } else if (normTarget === "UNIT") {
      const unit = await prisma.productUnit.findFirst({
        where: isUuid
          ? { unitId: identifier }
          : {
              OR: [
                { publicUnitId: { equals: identifier, mode: "insensitive" } },
                { serialNumber: { equals: identifier, mode: "insensitive" } },
              ],
            },
        include: { products: { select: { productId: true }, take: 1 } },
      });
      if (!unit) return res.status(404).json({ message: `ProductUnit "${identifier}" not found` });
      resolvedUnitId = unit.unitId;
      resolvedBatchId = unit.batchId;
      resolvedProductId = unit.products[0]?.productId || null;
    } else {
      const product = await prisma.product.findFirst({
        where: isUuid
          ? { productId: identifier }
          : { publicProductId: { equals: identifier, mode: "insensitive" } },
      });
      if (!product) return res.status(404).json({ message: `Product "${identifier}" not found` });
      resolvedProductId = product.productId;
      resolvedBatchId = product.batchId;
      resolvedUnitId = product.unitId;
    }

    const result = await prisma.$transaction(async (tx) => {
      const event = await tx.supplyChainEvent.create({
        data: {
          productId: resolvedProductId,
          batchId: resolvedBatchId,
          unitId: resolvedUnitId,
          userId: req.user!.userId,
          eventType: normEvent as (typeof VALID_EVENT_TYPES)[number],
          location: typeof location === "string" && location.trim() ? location.trim() : null,
          temperature: temperature !== undefined && temperature !== null ? Number(temperature) : null,
          humidity: humidity !== undefined && humidity !== null ? Number(humidity) : null,
          quantity: quantity !== undefined && quantity !== null ? Number(quantity) : null,
          description:
            typeof description === "string" && description.trim() ? description.trim() : null,
        },
        include: {
          user: { select: { userId: true, name: true, organization: true, role: true } },
        },
      });

      const statusData = newStatus ? { status: newStatus } : {};
      const ownerData = newOwnerId ? { currentOwnerId: String(newOwnerId) } : {};

      if (normTarget === "BATCH" && resolvedBatchId && (newStatus || newOwnerId)) {
        await tx.batch.update({
          where: { batchId: resolvedBatchId },
          data: { ...statusData, ...ownerData },
        });
      }
      if (normTarget === "UNIT" && resolvedUnitId && (newStatus || newOwnerId)) {
        await tx.productUnit.update({
          where: { unitId: resolvedUnitId },
          data: { ...statusData, ...ownerData },
        });
      }
      if (resolvedProductId && (newStatus || newOwnerId)) {
        await tx.product.update({
          where: { productId: resolvedProductId },
          data: { ...statusData, ...ownerData },
        });
      }

      const blockchainTx = await recordPendingLedgerSubmission(tx, {
        idempotencyKey: `fabric:RecordSupplyChainEvent:${event.eventId}`,
        functionName: "RecordSupplyChainEvent",
        productId: resolvedProductId,
        batchId: resolvedBatchId,
        unitId: resolvedUnitId,
        eventId: event.eventId,
        payload: {
          eventId: event.eventId,
          targetType: normTarget,
          targetId: resolvedUnitId || resolvedBatchId || resolvedProductId,
          eventType: normEvent,
          location: event.location,
        },
      });

      return { event, blockchainTx };
    });

    return res.status(201).json({
      message: "Lifecycle event recorded",
      event: result.event,
      blockchainTransaction: result.blockchainTx,
    });
  } catch (error) {
    console.error("recordLifecycleEvent error:", error);
    return res.status(500).json({ message: "Failed to record lifecycle event" });
  }
};

export const getLifecycleHistory = async (req: Request, res: Response) => {
  try {
    const rawTarget = Array.isArray(req.params.targetType)
      ? req.params.targetType[0]
      : req.params.targetType;
    const rawId = Array.isArray(req.params.identifier)
      ? req.params.identifier[0]
      : req.params.identifier;

    const normTarget = (rawTarget || "").trim().toUpperCase();
    const identifier = (rawId || "").trim();

    if (!["PRODUCT", "BATCH", "UNIT"].includes(normTarget) || !identifier) {
      return res.status(400).json({ message: "Valid targetType (PRODUCT, BATCH, UNIT) and identifier are required" });
    }

    const isUuid = UUID_REGEX.test(identifier);
    let whereClause: Record<string, string> = {};

    if (normTarget === "BATCH") {
      const batch = await prisma.batch.findFirst({
        where: isUuid
          ? { batchId: identifier }
          : { publicBatchId: { equals: identifier, mode: "insensitive" } },
        select: { batchId: true },
      });
      if (!batch) return res.status(404).json({ message: "Batch not found" });
      whereClause = { batchId: batch.batchId };
    } else if (normTarget === "UNIT") {
      const unit = await prisma.productUnit.findFirst({
        where: isUuid
          ? { unitId: identifier }
          : {
              OR: [
                { publicUnitId: { equals: identifier, mode: "insensitive" } },
                { serialNumber: { equals: identifier, mode: "insensitive" } },
              ],
            },
        select: { unitId: true },
      });
      if (!unit) return res.status(404).json({ message: "ProductUnit not found" });
      whereClause = { unitId: unit.unitId };
    } else {
      const product = await prisma.product.findFirst({
        where: isUuid
          ? { productId: identifier }
          : { publicProductId: { equals: identifier, mode: "insensitive" } },
        select: { productId: true },
      });
      if (!product) return res.status(404).json({ message: "Product not found" });
      whereClause = { productId: product.productId };
    }

    const events = await prisma.supplyChainEvent.findMany({
      where: whereClause,
      orderBy: { eventTimestamp: "asc" },
      include: {
        user: { select: { userId: true, name: true, organization: true, role: true } },
        blockchainTransactions: {
          select: { transactionId: true, txId: true, status: true, smartContractId: true, recordedAt: true },
        },
      },
    });

    return res.status(200).json({ targetType: normTarget, identifier, events });
  } catch (error) {
    console.error("getLifecycleHistory error:", error);
    return res.status(500).json({ message: "Failed to retrieve lifecycle history" });
  }
};
