import { apiClient } from './apiClient';
import { USE_MOCK, mockDelay } from './config';
import { mockStore } from './mockStore';
import {
  BatchDetails,
  BlockchainTransaction,
  FabricGatewayInfo,
  Product,
  QrCode,
  SupplyChainEvent,
} from '../types';

// Maps to GET /api/v1/batches/:productId
export async function getBatch(productId: string): Promise<BatchDetails> {
  if (!USE_MOCK) {
    return apiClient.get<BatchDetails>(`/api/v1/batches/${encodeURIComponent(productId)}`);
  }

  await mockDelay(60);
  const product = mockStore.products.find((p) => p.productId === productId);
  if (!product) {
    throw new Error(`Batch ${productId.slice(0, 8)} was not found.`);
  }

  const qrCode = mockStore.qrCodes.find((q) => q.productId === productId) || null;
  const events = mockStore.events
    .filter((e) => e.productId === productId)
    .sort((a, b) => new Date(a.eventTimestamp).getTime() - new Date(b.eventTimestamp).getTime());
  const transactions = mockStore.transactions
    .filter((t) => t.productId === productId)
    .sort((a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime());

  return { product, qrCode, events, transactions };
}

// Maps to GET /api/v1/qr/:codeData
export async function resolveQr(codeData: string): Promise<string> {
  const cleanCode = codeData.trim();
  if (!cleanCode) {
    throw new Error('QR code data is empty.');
  }

  if (!USE_MOCK) {
    const res = await apiClient.get<string | { productId: string }>(
      `/api/v1/qr/${encodeURIComponent(cleanCode)}`
    );
    return typeof res === 'string' ? res : res.productId;
  }

  await mockDelay(50);
  const normalized = cleanCode.toLowerCase();
  const matchedQr = mockStore.qrCodes.find(
    (q) =>
      q.isActive &&
      (q.codeData.toLowerCase() === normalized ||
        q.productId.toLowerCase() === normalized ||
        q.productId.toLowerCase().startsWith(normalized))
  );

  if (matchedQr) {
    const updatedQr: QrCode = {
      ...matchedQr,
      scanCount: matchedQr.scanCount + 1,
      lastScannedAt: new Date().toISOString(),
    };
    mockStore.qrCodes = mockStore.qrCodes.map((q) =>
      q.qrCodeId === updatedQr.qrCodeId ? updatedQr : q
    );
    mockStore.saveQrCodes();
    return matchedQr.productId;
  }

  const matchedProduct = mockStore.products.find(
    (p) =>
      p.productId.toLowerCase() === normalized ||
      p.productId.toLowerCase().startsWith(normalized)
  );
  if (matchedProduct) {
    return matchedProduct.productId;
  }

  throw new Error(`No active batch found matching QR "${cleanCode}".`);
}

// Maps to GET /api/v1/batches
export async function getAllBatches(): Promise<Product[]> {
  if (!USE_MOCK) {
    return apiClient.get<Product[]>('/api/v1/batches');
  }
  await mockDelay(40);
  return [...mockStore.products];
}

// Maps to GET /api/v1/qr
export async function getAllQrCodes(): Promise<QrCode[]> {
  if (!USE_MOCK) {
    return apiClient.get<QrCode[]>('/api/v1/qr');
  }
  await mockDelay(30);
  return [...mockStore.qrCodes];
}

// Maps to GET /api/v1/events
export async function getAllEvents(): Promise<SupplyChainEvent[]> {
  if (!USE_MOCK) {
    return apiClient.get<SupplyChainEvent[]>('/api/v1/events');
  }
  await mockDelay(40);
  return [...mockStore.events];
}

// Maps to GET /api/v1/transactions
export async function getAllTransactions(): Promise<BlockchainTransaction[]> {
  if (!USE_MOCK) {
    return apiClient.get<BlockchainTransaction[]>('/api/v1/transactions');
  }
  await mockDelay(40);
  return [...mockStore.transactions];
}

// Maps to GET /api/v1/ledger/status
export async function getFabricGatewayInfo(): Promise<FabricGatewayInfo> {
  if (!USE_MOCK) {
    return apiClient.get<FabricGatewayInfo>('/api/v1/ledger/status');
  }
  await mockDelay(30);
  return mockStore.getFabricGatewayInfo();
}
