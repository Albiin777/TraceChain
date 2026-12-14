import { apiClient } from './apiClient';
import { USE_MOCK, mockDelay } from './config';
import { generateUuid, mockStore } from './mockStore';
import { Sale, SupplyChainEvent } from '../types';
import {
  allocateFefoInventory,
  buildInventoryRow,
  round2,
} from '../utils/pricing';
import { isExpired } from '../utils/dateUtils';

export interface BillLineRequest {
  productId: string;
  quantity: number;
}

// Maps to POST /api/v1/sales
export async function createBill(items: BillLineRequest[]): Promise<Sale[]> {
  if (!USE_MOCK) {
    return apiClient.post<Sale[]>('/api/v1/sales', { items });
  }

  await mockDelay(120);

  if (!items || items.length === 0) {
    throw new Error('Cannot create bill: cart has no items.');
  }

  const nowIso = new Date().toISOString();
  // TODO: backend needs bill_id column on sales
  const billId = generateUuid();
  const retailer = mockStore.retailers[0];
  const retailerUser = mockStore.users.find((u) => u.role === 'RETAILER') || mockStore.users[0];

  const slabs = mockStore.pricingSlabs;
  const inventoryRows = mockStore.inventory
    .map((inv) => {
      const product = mockStore.products.find((p) => p.productId === inv.productId);
      return product ? buildInventoryRow(inv, product, slabs) : null;
    })
    .filter((row): row is NonNullable<typeof row> => Boolean(row));

  const deductions = new Map<string, number>();
  const resolvedAllocations: { row: (typeof inventoryRows)[number]; quantity: number }[] = [];

  for (const line of items) {
    if (line.quantity <= 0) {
      throw new Error('Sale quantity must be greater than 0.');
    }

    const directRow = inventoryRows.find((r) => r.productId === line.productId);
    if (!directRow) {
      throw new Error(`Product batch ${line.productId.slice(0, 8)} was not found in inventory.`);
    }

    if (isExpired(directRow.product.expiryDate) || directRow.product.status === 'EXPIRED') {
      throw new Error(
        `Sale blocked: "${directRow.product.name}" (${directRow.productId.slice(0, 8)}) expired on ${directRow.product.expiryDate} and cannot be sold.`
      );
    }

    // Build remaining candidate rows for FEFO: prefer exact batch if sufficient, or FEFO across matching SKU/name
    const matchingRows = inventoryRows
      .filter((r) =>
        directRow.product.sku
          ? r.product.sku === directRow.product.sku
          : r.productId === directRow.productId
      )
      .map((r) => ({
        ...r,
        quantity: Math.max(0, r.quantity - (deductions.get(r.inventoryId) ?? 0)),
      }));

    // If user explicitly picked a specific non-expired batch and it has enough stock, allocate from it first;
    // otherwise allocate across all non-expired matching rows strictly via FEFO
    const directRemaining = Math.max(
      0,
      directRow.quantity - (deductions.get(directRow.inventoryId) ?? 0)
    );

    if (directRemaining >= line.quantity) {
      deductions.set(
        directRow.inventoryId,
        (deductions.get(directRow.inventoryId) ?? 0) + line.quantity
      );
      resolvedAllocations.push({ row: directRow, quantity: line.quantity });
    } else {
      const fefo = allocateFefoInventory(matchingRows, line.quantity);
      if (!fefo.isFullySatisfied) {
        throw new Error(
          `Insufficient non-expired stock for ${directRow.product.name} (short by ${fefo.unfulfilledQuantity} units).`
        );
      }
      for (const alloc of fefo.allocations) {
        deductions.set(
          alloc.row.inventoryId,
          (deductions.get(alloc.row.inventoryId) ?? 0) + alloc.quantity
        );
        resolvedAllocations.push(alloc);
      }
    }
  }

  const createdSales: Sale[] = [];

  for (const alloc of resolvedAllocations) {
    const { row, quantity } = alloc;
    const basePrice = round2(row.product.basePrice);
    const unitPrice = round2(row.currentPrice);
    const totalAmount = round2(unitPrice * quantity);

    const event: SupplyChainEvent = {
      eventId: generateUuid(),
      productId: row.productId,
      userId: retailerUser.userId,
      eventType: 'SOLD',
      location: `${retailer.name} Checkout`,
      quantity,
      description: `Sold ${quantity} ${row.product.unit} of ${row.product.name} at ₹${unitPrice.toFixed(2)} (${row.discountPercent}% slab discount).`,
      eventTimestamp: nowIso,
      createdAt: nowIso,
    };
    mockStore.events = [event, ...mockStore.events];

    const tx = mockStore.commitFabricTransaction(row.productId, event.eventId);

    const sale: Sale = {
      saleId: generateUuid(),
      productId: row.productId,
      retailerId: row.retailerId,
      inventoryId: row.inventoryId,
      quantitySold: quantity,
      unitPrice,
      basePrice,
      discountPercent: round2(row.discountPercent),
      totalAmount,
      soldAt: nowIso,
      billedBy: retailerUser.userId,
      blockchainTxId: tx.txId,
      billId,
    };
    createdSales.push(sale);
  }

  mockStore.saveEvents();

  // Decrease inventory & update product status when depleted
  mockStore.inventory = mockStore.inventory.map((inv) => {
    const deduct = deductions.get(inv.inventoryId);
    if (!deduct) return inv;
    const nextQty = Math.max(0, inv.quantity - deduct);
    return {
      ...inv,
      quantity: nextQty,
      lastUpdated: nowIso,
    };
  });
  mockStore.saveInventory();

  mockStore.products = mockStore.products.map((prod) => {
    const inv = mockStore.inventory.find((i) => i.productId === prod.productId);
    if (inv && inv.quantity === 0 && prod.status === 'AT_RETAILER') {
      return { ...prod, status: 'SOLD', updatedAt: nowIso };
    }
    return prod;
  });
  mockStore.saveProducts();

  mockStore.sales = [...createdSales, ...mockStore.sales];
  mockStore.saveSales();

  return createdSales;
}

// Maps to GET /api/v1/sales
export async function getSales(range?: string): Promise<Sale[]> {
  if (!USE_MOCK) {
    const query = range ? `?range=${encodeURIComponent(range)}` : '';
    return apiClient.get<Sale[]>(`/api/v1/sales${query}`);
  }
  await mockDelay(40);
  return [...mockStore.sales];
}
