export type RoleName =
  | 'MANUFACTURER'
  | 'SUPPLIER'
  | 'CARRIER'
  | 'RETAILER'
  | 'CONSUMER'
  | 'ADMIN';

export type EventTypeName =
  | 'MANUFACTURED'
  | 'PACKAGED'
  | 'SHIPPED'
  | 'RECEIVED'
  | 'DELIVERED'
  | 'UPDATED'
  | 'OWNERSHIP_TRANSFER'
  | 'SOLD'
  | 'EXPIRED'
  | 'WASTED'
  | 'RECALLED';

export type TxStatusName = 'PENDING' | 'CONFIRMED' | 'FAILED';

export type ProductStatus =
  | 'REGISTERED'
  | 'IN_TRANSIT'
  | 'IN_STORAGE'
  | 'AT_RETAILER'
  | 'SOLD'
  | 'EXPIRED'
  | 'WASTED'
  | 'RECALLED'
  | 'DONATED'
  | 'RECYCLED';

export interface User {
  userId: string;
  name: string;
  email: string;
  role: RoleName;
  organization?: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface Product {
  productId: string;
  name: string;
  description?: string;
  category?: string;
  sku?: string;
  manufacturingDate: string; // yyyy-mm-dd
  expiryDate: string; // yyyy-mm-dd
  quantityOriginal: number;
  basePrice: number;
  unit: string;
  status: ProductStatus;
  createdBy: string; // UUID userId
  currentOwnerId?: string; // UUID userId
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
}

export interface QrCode {
  qrCodeId: string;
  productId: string;
  codeData: string;
  redirectUrl: string;
  qrType: 'STATIC' | 'DYNAMIC';
  generatedAt: string;
  isActive: boolean;
  lastScannedAt?: string;
  scanCount: number;
}

export interface SupplyChainEvent {
  eventId: string;
  productId: string;
  userId: string;
  eventType: EventTypeName;
  location?: string;
  temperature?: number;
  humidity?: number;
  quantity?: number;
  description?: string;
  eventTimestamp: string;
  createdAt: string;
}

export interface BlockchainTransaction {
  transactionId: string;
  productId: string;
  eventId?: string;
  blockHash?: string;
  txId?: string;
  status: TxStatusName;
  recordedAt: string;
}

export * from './portal';
