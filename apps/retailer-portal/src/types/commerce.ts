import { AlertType, Severity } from './enums';

export interface Sale {
  saleId: string;
  productId: string;
  retailerId: string;
  inventoryId?: string;
  quantitySold: number;
  unitPrice: number;
  basePrice: number;
  discountPercent: number;
  totalAmount: number;
  soldAt: string;
  billedBy?: string;
  blockchainTxId?: string;
  // TODO: backend needs bill_id column on sales
  billId?: string;
}

export interface PricingSlab {
  slabId: string;
  category?: string;
  minRemainingLife: number;
  maxRemainingLife: number;
  discountPercent: number;
  statusLabel: string;
  isActive: boolean;
}

export interface Alert {
  alertId: string;
  productId: string;
  retailerId?: string;
  alertType: AlertType;
  message: string;
  severity: Severity;
  isRead: boolean;
  createdAt: string;
  resolvedAt?: string;
}

export interface Wastage {
  wastageId: string;
  productId: string;
  retailerId?: string;
  quantity: number;
  reason: string;
  recordedAt: string;
  recordedBy?: string;
  blockchainTxId?: string;
}
