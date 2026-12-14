import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allocateFefoInventory,
  buildInventoryRow,
  calculateRemainingLife,
  evaluatePricing,
  formatINR,
  round2,
} from './pricing';
import { addDaysISO, daysToExpiry, formatDate, getTodayISO, isExpired } from './dateUtils';
import { InventoryItem, PricingSlab, Product } from '../types';

const DEFAULT_SLABS: PricingSlab[] = [
  {
    slabId: '11111111-1111-4111-8111-111111111101',
    minRemainingLife: 0.3,
    maxRemainingLife: 1.0,
    discountPercent: 0,
    statusLabel: 'Normal',
    isActive: true,
  },
  {
    slabId: '11111111-1111-4111-8111-111111111102',
    minRemainingLife: 0.1,
    maxRemainingLife: 0.3,
    discountPercent: 15,
    statusLabel: 'Near expiry',
    isActive: true,
  },
  {
    slabId: '11111111-1111-4111-8111-111111111103',
    minRemainingLife: 0.0,
    maxRemainingLife: 0.1,
    discountPercent: 30,
    statusLabel: 'Critical',
    isActive: true,
  },
];

function makeProduct(overrides: Partial<Product>): Product {
  const today = getTodayISO();
  return {
    productId: '00000000-0000-4000-8000-000000000001',
    name: 'Fresh Milk (1L)',
    category: 'Dairy',
    sku: 'SKU-DRY-001',
    manufacturingDate: addDaysISO(-5, today),
    expiryDate: addDaysISO(5, today),
    quantityOriginal: 50,
    basePrice: 50,
    unit: '1 L Pouch',
    status: 'AT_RETAILER',
    createdBy: '00000000-0000-4000-8000-000000000099',
    createdAt: `${today}T06:00:00.000Z`,
    updatedAt: `${today}T06:00:00.000Z`,
    ...overrides,
  };
}

test('dateUtils helpers handle expiry, remaining days, and formatting', () => {
  assert.equal(isExpired('2026-10-14', '2026-10-15'), true);
  assert.equal(isExpired('2026-10-15', '2026-10-15'), false);
  assert.equal(isExpired('2026-10-18', '2026-10-15'), false);

  assert.equal(daysToExpiry('2026-10-18', '2026-10-15'), 3);
  assert.equal(daysToExpiry('2026-10-15', '2026-10-15'), 0);
  assert.equal(daysToExpiry('2026-10-10', '2026-10-15'), 0);

  assert.equal(formatDate('2026-10-18'), '18 Oct 2026');
});

test('calculateRemainingLife computes clamped 0..1 ratio', () => {
  assert.equal(calculateRemainingLife('2026-10-01', '2026-10-21', '2026-10-11'), 0.5);
  assert.equal(calculateRemainingLife('2026-10-01', '2026-10-21', '2026-10-21'), 0);
  assert.equal(calculateRemainingLife('2026-10-01', '2026-10-21', '2026-10-25'), 0);
  assert.equal(calculateRemainingLife('2026-10-10', '2026-10-20', '2026-10-05'), 1);
});

test('evaluatePricing assigns Normal, Near expiry, Critical, and EXPIRED correctly', () => {
  const today = '2026-10-15';

  const normal = evaluatePricing(
    makeProduct({ manufacturingDate: '2026-10-10', expiryDate: '2026-10-30', basePrice: 100 }),
    DEFAULT_SLABS,
    today
  );
  assert.equal(normal.pricingStatus, 'Normal');
  assert.equal(normal.discountPercent, 0);
  assert.equal(normal.currentPrice, 100);

  const nearExpiry = evaluatePricing(
    makeProduct({ manufacturingDate: '2026-10-01', expiryDate: '2026-10-19', basePrice: 100 }),
    DEFAULT_SLABS,
    today
  );
  assert.equal(nearExpiry.pricingStatus, 'Near expiry');
  assert.equal(nearExpiry.discountPercent, 15);
  assert.equal(nearExpiry.currentPrice, 85);

  const critical = evaluatePricing(
    makeProduct({ manufacturingDate: '2026-10-01', expiryDate: '2026-10-16', basePrice: 99 }),
    DEFAULT_SLABS,
    today
  );
  assert.equal(critical.pricingStatus, 'Critical');
  assert.equal(critical.discountPercent, 30);
  assert.equal(critical.currentPrice, round2(99 * 0.7));

  const expired = evaluatePricing(
    makeProduct({ manufacturingDate: '2026-10-01', expiryDate: '2026-10-14', basePrice: 100 }),
    DEFAULT_SLABS,
    today
  );
  assert.equal(expired.pricingStatus, 'EXPIRED');
  assert.equal(expired.expired, true);
});

test('allocateFefoInventory prioritizes earliest expiry with FIFO fallback and skips expired/zero', () => {
  const today = getTodayISO();
  const invBase: Omit<InventoryItem, 'inventoryId' | 'productId' | 'quantity'> = {
    retailerId: '22222222-2222-4222-8222-222222222201',
    location: 'Chiller A',
    lastUpdated: `${today}T08:00:00.000Z`,
  };

  const pFar = makeProduct({
    productId: 'aaaa0001-0000-4000-8000-000000000001',
    manufacturingDate: addDaysISO(-2, today),
    expiryDate: addDaysISO(10, today),
    createdAt: `${today}T05:00:00.000Z`,
  });
  const pEarlyOlder = makeProduct({
    productId: 'aaaa0002-0000-4000-8000-000000000002',
    manufacturingDate: addDaysISO(-18, today),
    expiryDate: addDaysISO(1, today),
    createdAt: `${today}T04:00:00.000Z`,
  });
  const pEarlyNewer = makeProduct({
    productId: 'aaaa0003-0000-4000-8000-000000000003',
    manufacturingDate: addDaysISO(-18, today),
    expiryDate: addDaysISO(1, today),
    createdAt: `${today}T09:00:00.000Z`,
  });
  const pExpired = makeProduct({
    productId: 'aaaa0004-0000-4000-8000-000000000004',
    manufacturingDate: addDaysISO(-20, today),
    expiryDate: addDaysISO(-1, today),
    status: 'EXPIRED',
  });

  const rows = [
    buildInventoryRow({ ...invBase, inventoryId: 'inv-1', productId: pFar.productId, quantity: 30 }, pFar, DEFAULT_SLABS, today),
    buildInventoryRow({ ...invBase, inventoryId: 'inv-2', productId: pEarlyNewer.productId, quantity: 4 }, pEarlyNewer, DEFAULT_SLABS, today),
    buildInventoryRow({ ...invBase, inventoryId: 'inv-3', productId: pEarlyOlder.productId, quantity: 6 }, pEarlyOlder, DEFAULT_SLABS, today),
    buildInventoryRow({ ...invBase, inventoryId: 'inv-4', productId: pExpired.productId, quantity: 20 }, pExpired, DEFAULT_SLABS, today),
  ];

  const res = allocateFefoInventory(rows, 15, today);
  assert.equal(res.isFullySatisfied, true);
  assert.equal(res.allocations.length, 3);
  assert.equal(res.allocations[0].row.productId, pEarlyOlder.productId);
  assert.equal(res.allocations[0].quantity, 6);
  assert.equal(res.allocations[1].row.productId, pEarlyNewer.productId);
  assert.equal(res.allocations[1].quantity, 4);
  assert.equal(res.allocations[2].row.productId, pFar.productId);
  assert.equal(res.allocations[2].quantity, 5);
});

test('formatINR formats whole and decimal INR amounts', () => {
  assert.equal(formatINR(12430), '₹ 12,430');
  assert.equal(formatINR(248900), '₹ 2,48,900');
  assert.equal(formatINR(173.25), '₹ 173.25');
});
