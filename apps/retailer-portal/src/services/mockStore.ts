import {
  Alert,
  BlockchainTransaction,
  FabricGatewayInfo,
  InventoryItem,
  PricingSlab,
  Product,
  QrCode,
  Retailer,
  Sale,
  SupplyChainEvent,
  User,
  Wastage,
} from '../types';
import { MOCK_USERS } from '../data/users';
import { MOCK_RETAILERS } from '../data/retailers';
import { MOCK_PRODUCTS } from '../data/products';
import { MOCK_QR_CODES } from '../data/qrCodes';
import { MOCK_INVENTORY } from '../data/inventory';
import { MOCK_SUPPLY_CHAIN_EVENTS } from '../data/supplyChainEvents';
import { MOCK_BLOCKCHAIN_TRANSACTIONS } from '../data/blockchainTransactions';
import { MOCK_PRICING_SLABS } from '../data/pricingSlabs';
import { MOCK_SALES } from '../data/sales';
import { MOCK_ALERTS } from '../data/alerts';
import { MOCK_WASTAGE } from '../data/wastage';

export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function generateHexHash(prefix: string, length: number = 48): string {
  const chars = '0123456789abcdef';
  let result = prefix;
  for (let i = 0; i < length; i++) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return result;
}

function readStorage<T>(key: string, fallback: T): T {
  if (typeof localStorage === 'undefined') {
    return structuredClone(fallback);
  }
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return structuredClone(fallback);
    const parsed = JSON.parse(raw) as T;
    if (Array.isArray(fallback) && !Array.isArray(parsed)) {
      return structuredClone(fallback);
    }
    return parsed ?? structuredClone(fallback);
  } catch {
    return structuredClone(fallback);
  }
}

function writeStorage<T>(key: string, value: T): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in mock mode
  }
}

class MockDatabaseStore {
  users: User[];
  retailers: Retailer[];
  products: Product[];
  qrCodes: QrCode[];
  inventory: InventoryItem[];
  events: SupplyChainEvent[];
  transactions: BlockchainTransaction[];
  pricingSlabs: PricingSlab[];
  sales: Sale[];
  alerts: Alert[];
  wastage: Wastage[];

  constructor() {
    this.users = readStorage<User[]>('tc_v2_users', MOCK_USERS);
    this.retailers = readStorage<Retailer[]>('tc_v2_retailers', MOCK_RETAILERS);
    this.products = readStorage<Product[]>('tc_v2_products', MOCK_PRODUCTS);
    this.qrCodes = readStorage<QrCode[]>('tc_v2_qr_codes', MOCK_QR_CODES);
    this.inventory = readStorage<InventoryItem[]>('tc_v2_inventory', MOCK_INVENTORY);
    this.events = readStorage<SupplyChainEvent[]>('tc_v2_events', MOCK_SUPPLY_CHAIN_EVENTS);
    this.transactions = readStorage<BlockchainTransaction[]>(
      'tc_v2_transactions',
      MOCK_BLOCKCHAIN_TRANSACTIONS
    );
    this.pricingSlabs = readStorage<PricingSlab[]>('tc_v2_pricing_slabs', MOCK_PRICING_SLABS);
    this.sales = readStorage<Sale[]>('tc_v2_sales', MOCK_SALES);
    this.alerts = readStorage<Alert[]>('tc_v2_alerts', MOCK_ALERTS);
    this.wastage = readStorage<Wastage[]>('tc_v2_wastage', MOCK_WASTAGE);
  }

  saveRetailers() {
    writeStorage('tc_v2_retailers', this.retailers);
  }

  saveProducts() {
    writeStorage('tc_v2_products', this.products);
  }

  saveQrCodes() {
    writeStorage('tc_v2_qr_codes', this.qrCodes);
  }

  saveInventory() {
    writeStorage('tc_v2_inventory', this.inventory);
  }

  saveEvents() {
    writeStorage('tc_v2_events', this.events);
  }

  saveTransactions() {
    writeStorage('tc_v2_transactions', this.transactions);
  }

  savePricingSlabs() {
    writeStorage('tc_v2_pricing_slabs', this.pricingSlabs);
  }

  saveSales() {
    writeStorage('tc_v2_sales', this.sales);
  }

  saveAlerts() {
    writeStorage('tc_v2_alerts', this.alerts);
  }

  saveWastage() {
    writeStorage('tc_v2_wastage', this.wastage);
  }

  commitFabricTransaction(productId: string, eventId?: string): BlockchainTransaction {
    const tx: BlockchainTransaction = {
      transactionId: generateUuid(),
      productId,
      eventId,
      blockHash: generateHexHash('0xblk', 48),
      txId: generateHexHash('0x', 48),
      status: 'CONFIRMED',
      smartContractId: 'retailtrace-cc@2.4.1',
      recordedAt: new Date().toISOString(),
    };
    this.transactions = [tx, ...this.transactions];
    this.saveTransactions();
    return tx;
  }

  getFabricGatewayInfo(): FabricGatewayInfo {
    const confirmed = this.transactions.filter((t) => t.status === 'CONFIRMED');
    return {
      connected: true,
      channel: 'foodtrace-consortium',
      chaincode: 'retailtrace-cc',
      chaincodeVersion: '2.4.1',
      mspId: 'RetailerMSP',
      peerEndpoint: 'peer0.org1.greenmart.internal:7051',
      ordererEndpoint: 'orderer1.consortium.net:7050',
      totalConfirmedTransactions: 489400 + confirmed.length,
      lastRecordedAt: confirmed[0]?.recordedAt || new Date().toISOString(),
      mode: 'MOCK_HYPERLEDGER_FABRIC',
    };
  }
}

export const mockStore = new MockDatabaseStore();
