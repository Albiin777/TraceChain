import { Alert } from '../types';
import { addDaysISO } from '../utils/dateUtils';
import { PRODUCT_IDS } from './products';
import { PRIMARY_RETAILER_ID } from './retailers';

export const MOCK_ALERTS: Alert[] = [
  {
    alertId: '55000001-1111-4000-8000-000000000001',
    productId: PRODUCT_IDS.milkCritical,
    retailerId: PRIMARY_RETAILER_ID,
    alertType: 'NEAR_EXPIRY',
    message: 'Fresh Milk (1L) has entered Critical shelf-life window (<10% remaining life). 30% FEFO discount active.',
    severity: 'HIGH',
    isRead: false,
    createdAt: `${addDaysISO(0)}T07:30:00.000Z`,
  },
  {
    alertId: '55000001-1111-4000-8000-000000000002',
    productId: PRODUCT_IDS.juiceCritical,
    retailerId: PRIMARY_RETAILER_ID,
    alertType: 'LOW_STOCK',
    message: 'Cold Pressed Orange Juice has only 7 units left and is in Critical expiry window.',
    severity: 'MEDIUM',
    isRead: false,
    createdAt: `${addDaysISO(0)}T06:45:00.000Z`,
  },
  {
    alertId: '55000001-1111-4000-8000-000000000003',
    productId: PRODUCT_IDS.yogurtExpired,
    retailerId: PRIMARY_RETAILER_ID,
    alertType: 'EXPIRED',
    message: 'Yogurt (500g) batch expired and has been quarantined from POS checkout.',
    severity: 'HIGH',
    isRead: false,
    createdAt: `${addDaysISO(0)}T00:15:00.000Z`,
  },
  {
    alertId: '55000001-1111-4000-8000-000000000004',
    productId: PRODUCT_IDS.paneerNear,
    retailerId: PRIMARY_RETAILER_ID,
    alertType: 'NEAR_EXPIRY',
    message: 'Paneer (200g) is in Near expiry slab (15% markdown active) with 8 units remaining.',
    severity: 'MEDIUM',
    isRead: true,
    createdAt: `${addDaysISO(-1)}T12:00:00.000Z`,
    resolvedAt: `${addDaysISO(0)}T08:00:00.000Z`,
  },
  {
    alertId: '55000001-1111-4000-8000-000000000005',
    productId: PRODUCT_IDS.cheeseNear,
    retailerId: PRIMARY_RETAILER_ID,
    alertType: 'TEMPERATURE_BREACH',
    message: 'Chiller B2 sensor briefly peaked at 9.2°C during restocking; restored to 4.2°C.',
    severity: 'LOW',
    isRead: true,
    createdAt: `${addDaysISO(-2)}T15:20:00.000Z`,
    resolvedAt: `${addDaysISO(-2)}T15:45:00.000Z`,
  },
];
