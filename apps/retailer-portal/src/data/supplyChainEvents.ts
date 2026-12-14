import { SupplyChainEvent } from '../types';
import { addDaysISO } from '../utils/dateUtils';
import { MOCK_PRODUCTS } from './products';
import {
  CARRIER_USER_ID,
  MANUFACTURER_USER_ID,
  RETAILER_USER_ID,
  SUPPLIER_USER_ID,
} from './users';

function makeUuid(idx: number): string {
  return `f0000001-1111-4000-8000-${String(idx).padStart(12, '0')}`;
}

let eventCounter = 1;

export const MOCK_SUPPLY_CHAIN_EVENTS: SupplyChainEvent[] = MOCK_PRODUCTS.flatMap((product, pIdx) => {
  const mfgDate = product.manufacturingDate;
  const transitDate = addDaysISO(1, mfgDate) > addDaysISO(0) ? addDaysISO(0) : addDaysISO(1, mfgDate);
  const receiptDate = product.updatedAt.slice(0, 10);

  const isBakery = product.category === 'Bakery';
  const tempBase = isBakery ? 21.0 : 3.4;
  const humidityBase = isBakery ? 55.0 : 68.0;

  const events: SupplyChainEvent[] = [
    {
      eventId: makeUuid(eventCounter++),
      productId: product.productId,
      userId: MANUFACTURER_USER_ID,
      eventType: 'MANUFACTURED',
      location: 'Anand Processing Complex, Gujarat',
      temperature: tempBase,
      humidity: humidityBase,
      quantity: product.quantityOriginal,
      description: `Batch produced and QA verified (${product.name}, ${product.quantityOriginal} ${product.unit}).`,
      eventTimestamp: `${mfgDate}T06:00:00.000Z`,
      createdAt: `${mfgDate}T06:00:05.000Z`,
    },
    {
      eventId: makeUuid(eventCounter++),
      productId: product.productId,
      userId: SUPPLIER_USER_ID,
      eventType: 'PACKAGED',
      location: 'Packaging Hall C, Anand',
      temperature: tempBase + 0.2,
      humidity: humidityBase - 1.5,
      quantity: product.quantityOriginal,
      description: `Sealed in tamper-evident retail packaging with Hyperledger Fabric QR reference.`,
      eventTimestamp: `${mfgDate}T08:30:00.000Z`,
      createdAt: `${mfgDate}T08:30:05.000Z`,
    },
    {
      eventId: makeUuid(eventCounter++),
      productId: product.productId,
      userId: CARRIER_USER_ID,
      eventType: 'SHIPPED',
      location: 'Reefer Fleet Route MH-GJ-04',
      temperature: tempBase + 0.3,
      humidity: humidityBase,
      quantity: product.quantityOriginal,
      description: `Dispatched via cold-chain reefer transport with continuous IoT telemetry.`,
      eventTimestamp: `${transitDate}T11:30:00.000Z`,
      createdAt: `${transitDate}T11:30:05.000Z`,
    },
    {
      eventId: makeUuid(eventCounter++),
      productId: product.productId,
      userId: RETAILER_USER_ID,
      eventType: pIdx % 2 === 0 ? 'RECEIVED' : 'DELIVERED',
      location: 'GreenMart Store Receiving Bay, Thane',
      temperature: tempBase + 0.1,
      humidity: humidityBase - 0.5,
      quantity: product.quantityOriginal,
      description: `Custody accepted at GreenMart Store after seal and cold-chain inspection.`,
      eventTimestamp: `${receiptDate}T08:15:00.000Z`,
      createdAt: `${receiptDate}T08:15:05.000Z`,
    },
  ];

  if (product.status === 'EXPIRED') {
    events.push({
      eventId: makeUuid(eventCounter++),
      productId: product.productId,
      userId: RETAILER_USER_ID,
      eventType: 'EXPIRED',
      location: 'GreenMart Store Quarantine Bay Q1',
      temperature: tempBase + 0.4,
      humidity: humidityBase,
      quantity: product.quantityOriginal,
      description: `Shelf-life elapsed on ${product.expiryDate}. Batch locked from POS checkout.`,
      eventTimestamp: `${addDaysISO(0)}T00:10:00.000Z`,
      createdAt: `${addDaysISO(0)}T00:10:05.000Z`,
    });
  }

  return events;
});
