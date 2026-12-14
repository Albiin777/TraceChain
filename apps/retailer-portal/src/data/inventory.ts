import { InventoryItem } from '../types';
import { addDaysISO } from '../utils/dateUtils';
import { PRODUCT_IDS } from './products';
import { PRIMARY_RETAILER_ID } from './retailers';

const nowIso = `${addDaysISO(0)}T08:30:00.000Z`;

export const MOCK_INVENTORY: InventoryItem[] = [
  {
    inventoryId: 'e0000001-1111-4000-8000-000000000001',
    productId: PRODUCT_IDS.milkCritical,
    retailerId: PRIMARY_RETAILER_ID,
    quantity: 12,
    location: 'Dairy Chiller A1',
    lastUpdated: nowIso,
  },
  {
    inventoryId: 'e0000001-1111-4000-8000-000000000002',
    productId: PRODUCT_IDS.milkNormal,
    retailerId: PRIMARY_RETAILER_ID,
    quantity: 85,
    location: 'Dairy Chiller A2',
    lastUpdated: nowIso,
  },
  {
    inventoryId: 'e0000001-1111-4000-8000-000000000003',
    productId: PRODUCT_IDS.paneerNear,
    retailerId: PRIMARY_RETAILER_ID,
    quantity: 8,
    location: 'Dairy Chiller B1',
    lastUpdated: nowIso,
  },
  {
    inventoryId: 'e0000001-1111-4000-8000-000000000004',
    productId: PRODUCT_IDS.cheeseNear,
    retailerId: PRIMARY_RETAILER_ID,
    quantity: 10,
    location: 'Dairy Chiller B2',
    lastUpdated: nowIso,
  },
  {
    inventoryId: 'e0000001-1111-4000-8000-000000000005',
    productId: PRODUCT_IDS.juiceCritical,
    retailerId: PRIMARY_RETAILER_ID,
    quantity: 7,
    location: 'Beverage Cooler C1',
    lastUpdated: nowIso,
  },
  {
    inventoryId: 'e0000001-1111-4000-8000-000000000006',
    productId: PRODUCT_IDS.yogurtNormal,
    retailerId: PRIMARY_RETAILER_ID,
    quantity: 58,
    location: 'Dairy Chiller A3',
    lastUpdated: nowIso,
  },
  {
    inventoryId: 'e0000001-1111-4000-8000-000000000007',
    productId: PRODUCT_IDS.butterNormal,
    retailerId: PRIMARY_RETAILER_ID,
    quantity: 55,
    location: 'Dairy Chiller B3',
    lastUpdated: nowIso,
  },
  {
    inventoryId: 'e0000001-1111-4000-8000-000000000008',
    productId: PRODUCT_IDS.breadNormal,
    retailerId: PRIMARY_RETAILER_ID,
    quantity: 28,
    location: 'Bakery Shelf D1',
    lastUpdated: nowIso,
  },
  {
    inventoryId: 'e0000001-1111-4000-8000-000000000009',
    productId: PRODUCT_IDS.yogurtExpired,
    retailerId: PRIMARY_RETAILER_ID,
    quantity: 25,
    location: 'Quarantine Bay Q1',
    lastUpdated: nowIso,
  },
  {
    inventoryId: 'e0000001-1111-4000-8000-000000000010',
    productId: PRODUCT_IDS.curdExpired,
    retailerId: PRIMARY_RETAILER_ID,
    quantity: 14,
    location: 'Quarantine Bay Q1',
    lastUpdated: nowIso,
  },
];
