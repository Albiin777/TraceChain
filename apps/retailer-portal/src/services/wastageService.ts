import { apiClient } from './apiClient';
import { USE_MOCK, mockDelay } from './config';
import { generateUuid, mockStore } from './mockStore';
import { BlockchainTransaction, SupplyChainEvent, Wastage } from '../types';

export interface RecordWastageResult {
  wastage: Wastage;
  event: SupplyChainEvent;
  transaction: BlockchainTransaction;
}

// Maps to POST /api/v1/wastage
export async function recordWastage(
  productId: string,
  quantity: number,
  reason: string
): Promise<RecordWastageResult> {
  if (!USE_MOCK) {
    return apiClient.post<RecordWastageResult>('/api/v1/wastage', {
      productId,
      quantity,
      reason,
    });
  }

  await mockDelay(100);
  if (quantity <= 0) {
    throw new Error('Wastage quantity must be greater than zero.');
  }

  const nowIso = new Date().toISOString();
  const retailer = mockStore.retailers[0];
  const retailerUser = mockStore.users.find((u) => u.role === 'RETAILER') || mockStore.users[0];

  const inv = mockStore.inventory.find((i) => i.productId === productId);
  if (inv && quantity > inv.quantity) {
    throw new Error(`Cannot dispose ${quantity} units; only ${inv.quantity} units in inventory.`);
  }

  mockStore.inventory = mockStore.inventory.map((item) => {
    if (item.productId !== productId) return item;
    return {
      ...item,
      quantity: Math.max(0, item.quantity - quantity),
      lastUpdated: nowIso,
    };
  });
  mockStore.saveInventory();

  mockStore.products = mockStore.products.map((prod) => {
    if (prod.productId !== productId) return prod;
    const updatedInv = mockStore.inventory.find((i) => i.productId === productId);
    if (updatedInv && updatedInv.quantity === 0) {
      return { ...prod, status: 'WASTED', updatedAt: nowIso };
    }
    return { ...prod, updatedAt: nowIso };
  });
  mockStore.saveProducts();

  const event: SupplyChainEvent = {
    eventId: generateUuid(),
    productId,
    userId: retailerUser.userId,
    eventType: 'WASTED',
    location: `${retailer.name} Quarantine & Disposal Bay`,
    quantity,
    description: `Disposed ${quantity} units. Reason: ${reason}.`,
    eventTimestamp: nowIso,
    createdAt: nowIso,
  };
  mockStore.events = [event, ...mockStore.events];
  mockStore.saveEvents();

  const transaction = mockStore.commitFabricTransaction(productId, event.eventId);

  const wastage: Wastage = {
    wastageId: generateUuid(),
    productId,
    retailerId: retailer.retailerId,
    quantity,
    reason,
    recordedAt: nowIso,
    recordedBy: retailerUser.userId,
    blockchainTxId: transaction.txId,
  };
  mockStore.wastage = [wastage, ...mockStore.wastage];
  mockStore.saveWastage();

  return { wastage, event, transaction };
}

// Maps to GET /api/v1/wastage
export async function getWastageRecords(): Promise<Wastage[]> {
  if (!USE_MOCK) {
    return apiClient.get<Wastage[]>('/api/v1/wastage');
  }
  await mockDelay(40);
  return [...mockStore.wastage];
}
