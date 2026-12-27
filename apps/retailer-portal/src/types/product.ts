import { ProductStatus, QrType } from './enums';

export interface Product {
  productId: string;
  name: string;
  description?: string;
  category?: string;
  sku?: string;
  manufacturingDate?: string;
  expiryDate?: string;
  quantityOriginal: number;
  basePrice: number;
  unit: string;
  status: ProductStatus;
  createdBy: string;
  currentOwnerId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface QrCode {
  qrCodeId: string;
  productId: string;
  codeData: string;
  redirectUrl: string;
  qrType: QrType;
  imageUrl?: string;
  generatedAt: string;
  isActive: boolean;
  lastScannedAt?: string;
  scanCount: number;
}

export interface InventoryItem {
  inventoryId: string;
  productId: string;
  retailerId: string;
  quantity: number;
  location?: string;
  lastUpdated: string;
}

export type InventoryRow = InventoryItem & {
  product: Product;
  remainingLife: number;
  pricingStatus: string;
  discountPercent: number;
  currentPrice: number;
};
