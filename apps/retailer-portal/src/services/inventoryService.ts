import { apiClient } from './apiClient';
import { USE_MOCK, mockDelay } from './config';
import { generateUuid, mockStore } from './mockStore';
import {
  Alert,
  BlockchainTransaction,
  InventoryItem,
  InventoryRow,
  Product,
  QrCode,
  SupplyChainEvent,
} from '../types';
import { buildInventoryRow, round2 } from '../utils/pricing';
import { isExpired } from '../utils/dateUtils';

export interface ReceiveBatchResult {
  inventoryItem: InventoryItem;
  product: Product;
  event: SupplyChainEvent;
  transaction: BlockchainTransaction;
}

export interface CreateProductBatchInput {
  name: string;
  description?: string;
  category?: string;
  sku?: string;
  manufacturingDate: string;
  expiryDate: string;
  quantityOriginal: number;
  basePrice: number;
  unit: string;
  location?: string;
}

// Maps to GET /api/v1/inventory
export async function getInventory(): Promise<InventoryRow[]> {
  if (!USE_MOCK) {
    return apiClient.get<InventoryRow[]>('/api/v1/inventory');
  }

  await mockDelay(60);
  const slabs = mockStore.pricingSlabs;
  const rows: InventoryRow[] = [];

  for (const inv of mockStore.inventory) {
    const product = mockStore.products.find((p) => p.productId === inv.productId);
    if (!product) continue;
    rows.push(buildInventoryRow(inv, product, slabs));
  }

  return rows.sort((a, b) =>
    (a.product.expiryDate || '9999-12-31').localeCompare(b.product.expiryDate || '9999-12-31')
  );
}

// Maps to POST /api/v1/batches/:productId/events
export async function receiveBatch(
  productId: string,
  quantity: number,
  location: string = 'Receiving Bay',
  description?: string
): Promise<ReceiveBatchResult> {
  const payload = {
    eventType: 'RECEIVED' as const,
    location,
    quantity,
    description:
      description || `Received ${quantity} units into ${location} and confirmed custody transfer.`,
  };

  if (!USE_MOCK) {
    return apiClient.post<ReceiveBatchResult>(
      `/api/v1/batches/${encodeURIComponent(productId)}/events`,
      payload
    );
  }

  await mockDelay(120);
  if (quantity <= 0) {
    throw new Error('Received quantity must be greater than zero.');
  }

  const productIndex = mockStore.products.findIndex((p) => p.productId === productId);
  if (productIndex < 0) {
    throw new Error(`Product batch ${productId.slice(0, 8)} was not found.`);
  }

  const nowIso = new Date().toISOString();
  const retailer = mockStore.retailers[0];
  const retailerUser = mockStore.users.find((u) => u.role === 'RETAILER') || mockStore.users[0];

  const existingProduct = mockStore.products[productIndex];
  const updatedProduct: Product = {
    ...existingProduct,
    status: isExpired(existingProduct.expiryDate) ? 'EXPIRED' : 'AT_RETAILER',
    currentOwnerId: retailerUser.userId,
    updatedAt: nowIso,
  };
  mockStore.products[productIndex] = updatedProduct;
  mockStore.saveProducts();

  let inventoryItem = mockStore.inventory.find(
    (inv) => inv.productId === productId && inv.retailerId === retailer.retailerId
  );

  if (inventoryItem) {
    inventoryItem = {
      ...inventoryItem,
      quantity: inventoryItem.quantity + quantity,
      location: location || inventoryItem.location,
      lastUpdated: nowIso,
    };
    mockStore.inventory = mockStore.inventory.map((inv) =>
      inv.inventoryId === inventoryItem!.inventoryId ? inventoryItem! : inv
    );
  } else {
    inventoryItem = {
      inventoryId: generateUuid(),
      productId,
      retailerId: retailer.retailerId,
      quantity,
      location,
      lastUpdated: nowIso,
    };
    mockStore.inventory = [inventoryItem, ...mockStore.inventory];
  }
  mockStore.saveInventory();

  const event: SupplyChainEvent = {
    eventId: generateUuid(),
    productId,
    userId: retailerUser.userId,
    eventType: 'RECEIVED',
    location,
    quantity,
    description: payload.description,
    eventTimestamp: nowIso,
    createdAt: nowIso,
  };
  mockStore.events = [event, ...mockStore.events];
  mockStore.saveEvents();

  const transaction = mockStore.commitFabricTransaction(productId, event.eventId);

  return {
    inventoryItem,
    product: updatedProduct,
    event,
    transaction,
  };
}

// Maps to POST /api/v1/batches
export async function createProductBatch(
  input: CreateProductBatchInput
): Promise<ReceiveBatchResult> {
  if (!USE_MOCK) {
    return apiClient.post<ReceiveBatchResult>('/api/v1/batches', input);
  }

  await mockDelay(120);
  const nowIso = new Date().toISOString();
  const productId = generateUuid();
  const retailer = mockStore.retailers[0];
  const retailerUser = mockStore.users.find((u) => u.role === 'RETAILER') || mockStore.users[0];

  const product: Product = {
    productId,
    name: input.name,
    description: input.description,
    category: input.category || 'Dairy',
    sku: input.sku,
    manufacturingDate: input.manufacturingDate,
    expiryDate: input.expiryDate,
    quantityOriginal: input.quantityOriginal,
    basePrice: round2(input.basePrice),
    unit: input.unit || '1 Unit',
    status: isExpired(input.expiryDate) ? 'EXPIRED' : 'AT_RETAILER',
    createdBy: retailerUser.userId,
    currentOwnerId: retailerUser.userId,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  mockStore.products = [product, ...mockStore.products];
  mockStore.saveProducts();

  const qrCode: QrCode = {
    qrCodeId: generateUuid(),
    productId,
    codeData: productId,
    redirectUrl: `https://tracechain.app/batch/${productId}`,
    qrType: 'STATIC',
    generatedAt: nowIso,
    isActive: true,
    scanCount: 0,
  };
  mockStore.qrCodes = [qrCode, ...mockStore.qrCodes];
  mockStore.saveQrCodes();

  const inventoryItem: InventoryItem = {
    inventoryId: generateUuid(),
    productId,
    retailerId: retailer.retailerId,
    quantity: input.quantityOriginal,
    location: input.location || 'Main Chiller Bay',
    lastUpdated: nowIso,
  };
  mockStore.inventory = [inventoryItem, ...mockStore.inventory];
  mockStore.saveInventory();

  const event: SupplyChainEvent = {
    eventId: generateUuid(),
    productId,
    userId: retailerUser.userId,
    eventType: 'RECEIVED',
    location: inventoryItem.location,
    quantity: input.quantityOriginal,
    description: `Registered and received ${input.quantityOriginal} ${product.unit} of ${product.name}.`,
    eventTimestamp: nowIso,
    createdAt: nowIso,
  };
  mockStore.events = [event, ...mockStore.events];
  mockStore.saveEvents();

  const transaction = mockStore.commitFabricTransaction(productId, event.eventId);

  return {
    inventoryItem,
    product,
    event,
    transaction,
  };
}

// Maps to POST /api/v1/batches/:productId/events (storage condition telemetry)
export async function logStorageCondition(params: {
  productId: string;
  temperature: number;
  humidity?: number;
  location?: string;
  description?: string;
}): Promise<{ event: SupplyChainEvent; transaction: BlockchainTransaction }> {
  const payload = {
    eventType: 'UPDATED' as const,
    location: params.location || 'Chiller Bay',
    temperature: round2(params.temperature),
    humidity: params.humidity !== undefined ? round2(params.humidity) : 68,
    description:
      params.description ||
      `Cold-chain storage probe recorded ${round2(params.temperature)}°C.`,
  };

  if (!USE_MOCK) {
    return apiClient.post<{ event: SupplyChainEvent; transaction: BlockchainTransaction }>(
      `/api/v1/batches/${encodeURIComponent(params.productId)}/events`,
      payload
    );
  }

  await mockDelay(100);
  const nowIso = new Date().toISOString();
  const retailer = mockStore.retailers[0];
  const retailerUser = mockStore.users.find((u) => u.role === 'RETAILER') || mockStore.users[0];

  const event: SupplyChainEvent = {
    eventId: generateUuid(),
    productId: params.productId,
    userId: retailerUser.userId,
    eventType: 'UPDATED',
    location: payload.location,
    temperature: payload.temperature,
    humidity: payload.humidity,
    description: payload.description,
    eventTimestamp: nowIso,
    createdAt: nowIso,
  };
  mockStore.events = [event, ...mockStore.events];
  mockStore.saveEvents();

  const transaction = mockStore.commitFabricTransaction(params.productId, event.eventId);

  if (params.temperature < 1 || params.temperature > 8) {
    const prod = mockStore.products.find((p) => p.productId === params.productId);
    const breachAlert: Alert = {
      alertId: generateUuid(),
      productId: params.productId,
      retailerId: retailer.retailerId,
      alertType: 'TEMPERATURE_BREACH',
      message: `${prod?.name || 'Batch'} measured ${round2(params.temperature)}°C (outside safe 2°C - 8°C range).`,
      severity: 'HIGH',
      isRead: false,
      createdAt: nowIso,
    };
    mockStore.alerts = [breachAlert, ...mockStore.alerts];
    mockStore.saveAlerts();
  }

  return { event, transaction };
}
