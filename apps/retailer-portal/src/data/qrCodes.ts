import { QrCode } from '../types';
import { MOCK_PRODUCTS } from './products';

export const MOCK_QR_CODES: QrCode[] = MOCK_PRODUCTS.map((product, index) => {
  const num = String(index + 1).padStart(2, '0');
  return {
    qrCodeId: `d0000001-1111-4000-8000-0000000000${num}`,
    productId: product.productId,
    codeData: product.productId,
    redirectUrl: `https://tracechain.app/batch/${product.productId}`,
    qrType: 'STATIC',
    generatedAt: product.createdAt,
    isActive: true,
    lastScannedAt: product.updatedAt,
    scanCount: 4 + index * 2,
  };
});
