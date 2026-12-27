import type {
  AttributeDataType,
  BatchDetailsResponse,
  CustomPropertyItem,
  PortalProduct,
  ProductTypeItem,
  ProductUnitItem,
  RecordEventInput,
  RecordEventResponse,
  RegisterBatchInput,
  RegisterBatchResponse,
  TrackingMode,
} from '../types';
import { USE_MOCK, apiClient } from './apiClient';
import { portalService } from './portalService';
import { buildBatchRedirectUrl, generateQrDataUrl } from '../utils/qr';
import { validateBatchRegistration, validateRecordEventInput } from '../utils/validation';

interface BackendProductRecord {
  productId: string;
  publicProductId?: string | null;
  name: string;
  description?: string | null;
  category?: string | null;
  subcategory?: string | null;
  sku?: string | null;
  brand?: string | null;
  manufacturerName?: string | null;
  countryOfOrigin?: string | null;
  batchNumber?: string | null;
  imageUrl?: string | null;
  manufacturingDate?: string | null;
  expiryDate?: string | null;
  quantityOriginal: number;
  basePrice: string | number;
  unit: string;
  attributes?: Record<string, { value: string | number | boolean; dataType: string; unit?: string }> | null;
  manufacturingConditions?: Record<string, string | number | boolean> | null;
  customProperties?: CustomPropertyItem[];
  status: PortalProduct['status'];
  createdBy: string;
  currentOwnerId?: string | null;
  createdAt: string;
  updatedAt: string;
  qrCodes?: Array<{
    qrCodeId: string;
    productId: string;
    codeData: string;
    redirectUrl: string;
    qrType: 'STATIC' | 'DYNAMIC';
    generatedAt: string;
    isActive: boolean;
    lastScannedAt?: string;
    scanCount: number;
  }>;
  qrCode?: {
    qrCodeId: string;
    productId: string;
    codeData: string;
    redirectUrl: string;
    qrType: 'STATIC' | 'DYNAMIC';
    generatedAt: string;
    isActive: boolean;
    lastScannedAt?: string;
    scanCount: number;
  } | null;
  trackingMode?: TrackingMode;
  productTypeId?: string | null;
  batchId?: string | null;
  unitId?: string | null;
  attributeVersion?: number | null;
  productType?: Partial<ProductTypeItem> | null;
  batch?: PortalProduct['batch'];
  productUnit?: ProductUnitItem | null;
  blockchainTransactions?: Array<{ status: PortalProduct['txStatus']; txId?: string | null }>;
  creator?: { userId: string; name: string; organization?: string | null; role: PortalProduct['currentHolderRole'] };
  currentOwner?: { userId: string; name: string; organization?: string | null; role: PortalProduct['currentHolderRole'] } | null;
}

export function mapBackendProductToPortal(raw: BackendProductRecord): PortalProduct {
  const mfgDate = raw.manufacturingDate ? raw.manufacturingDate.slice(0, 10) : undefined;
  const expDate = raw.expiryDate ? raw.expiryDate.slice(0, 10) : undefined;
  const qr = raw.qrCode || (raw.qrCodes && raw.qrCodes[0]) || null;
  const ingredientsRaw = raw.attributes?.ingredients?.value;
  const ingredients =
    typeof ingredientsRaw === 'string'
      ? ingredientsRaw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

  return {
    productId: raw.productId,
    publicProductId: raw.publicProductId || undefined,
    trackingMode: raw.trackingMode,
    productTypeId: raw.productTypeId || undefined,
    batchId: raw.batchId || undefined,
    unitId: raw.unitId || undefined,
    attributeVersion: raw.attributeVersion || undefined,
    productType: raw.productType || undefined,
    batch: raw.batch || undefined,
    productUnit: raw.productUnit || undefined,
    name: raw.name,
    description: raw.description || undefined,
    category: raw.category || undefined,
    subcategory: raw.subcategory || undefined,
    sku: raw.sku || undefined,
    brand: raw.brand || undefined,
    manufacturerName: raw.manufacturerName || raw.creator?.organization || raw.creator?.name || undefined,
    countryOfOrigin: raw.countryOfOrigin || undefined,
    batchNumber: raw.batchNumber || undefined,
    imageUrl: raw.imageUrl || undefined,
    manufacturingDate: mfgDate,
    expiryDate: expDate,
    quantityOriginal: raw.quantityOriginal,
    basePrice: Number(raw.basePrice),
    unit: raw.unit,
    attributes: raw.attributes || undefined,
    manufacturingConditions: raw.manufacturingConditions || undefined,
    customProperties: raw.customProperties || [],
    status: raw.status,
    createdBy: raw.createdBy,
    currentOwnerId: raw.currentOwnerId || undefined,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    ingredients,
    manufacturingDetails: {
      date: mfgDate || raw.createdAt.slice(0, 10),
      time: new Date(raw.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      location: raw.countryOfOrigin || 'Registered Facility',
      facilityName: raw.manufacturerName || raw.creator?.organization || raw.creator?.name || 'Manufacturer',
      batchNumber: raw.batchNumber || raw.publicProductId || raw.productId.slice(0, 8),
      ambientTemperature:
        raw.manufacturingConditions?.storageTemperature !== undefined
          ? String(raw.manufacturingConditions.storageTemperature)
          : undefined,
      humidity:
        raw.manufacturingConditions?.humidity !== undefined
          ? String(raw.manufacturingConditions.humidity)
          : undefined,
      notes:
        raw.manufacturingConditions?.handlingInstructions !== undefined
          ? String(raw.manufacturingConditions.handlingInstructions)
          : undefined,
    },
    packingDetails: raw.manufacturingConditions?.packagingConditions
      ? {
          packingDate: mfgDate || raw.createdAt.slice(0, 10),
          packagingType: String(raw.manufacturingConditions.packagingConditions),
          packingLocation: raw.countryOfOrigin || undefined,
        }
      : undefined,
    currentQuantity: raw.quantityOriginal,
    soldQuantity: 0,
    wastedQuantity: 0,
    redirectUrl: qr?.redirectUrl || buildBatchRedirectUrl(raw.productId),
    txStatus: raw.blockchainTransactions?.[0]?.status || 'PENDING',
    txId: raw.blockchainTransactions?.[0]?.txId || undefined,
    currentHolderRole: raw.currentOwner?.role || raw.creator?.role || 'MANUFACTURER',
    currentHolderOrg:
      raw.currentOwner?.organization ||
      raw.currentOwner?.name ||
      raw.creator?.organization ||
      raw.creator?.name ||
      'Manufacturer',
  };
}

export const batchService = {
  async listProducts(filters?: { category?: string; search?: string; mine?: boolean }): Promise<PortalProduct[]> {
    if (USE_MOCK) {
      return portalService.getProducts();
    }

    const params = new URLSearchParams();
    if (filters?.category && filters.category !== 'all') params.set('category', filters.category);
    if (filters?.search) params.set('search', filters.search);
    if (filters?.mine) params.set('mine', 'true');
    const qs = params.toString() ? `?${params.toString()}` : '';

    const res = await apiClient.get<{ products: BackendProductRecord[] }>(`/api/products${qs}`);
    return (res.products || []).map(mapBackendProductToPortal);
  },

  async registerBatch(
    input: RegisterBatchInput,
    options?: { requireExpiry?: boolean }
  ): Promise<RegisterBatchResponse> {
    const validationErr = validateBatchRegistration(input, options);
    if (validationErr) {
      throw new Error(validationErr);
    }

    if (!USE_MOCK) {
      const payload = {
        name: input.name,
        category: input.category,
        subcategory: input.subcategory,
        description: input.description,
        sku: input.sku,
        brand: input.brand,
        manufacturerName: input.manufacturerName,
        countryOfOrigin: input.countryOfOrigin,
        batchNumber: input.batchNumber,
        imageUrl: input.imageUrl,
        manufacturingDate: input.manufacturingDate || undefined,
        expiryDate: input.expiryDate || undefined,
        quantityOriginal: input.quantity,
        basePrice: input.basePrice,
        unit: input.unit,
        attributes: input.attributes,
        manufacturingConditions: input.manufacturingConditions,
        customProperties: input.customProperties,
      };

      const res = await apiClient.post<{
        message: string;
        product: BackendProductRecord;
        qrCode: { codeData: string; redirectUrl: string };
      }>('/api/products/register', payload);

      const redirectUrl = res.qrCode?.redirectUrl || buildBatchRedirectUrl(res.product.productId);
      const qrDataUrl = await generateQrDataUrl(redirectUrl);

      return {
        productId: res.product.productId,
        publicProductId: res.product.publicProductId || res.qrCode?.codeData,
        redirectUrl,
        qrDataUrl,
        txStatus: 'PENDING',
        txId: res.qrCode?.codeData || res.product.productId,
        product: mapBackendProductToPortal(res.product),
      };
    }

    const { response } = await portalService.registerBatchMock({
      name: input.name,
      category: input.category,
      description: input.description,
      manufacturingDate: input.manufacturingDate || new Date().toISOString().slice(0, 10),
      expiryDate: input.expiryDate || new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
      quantity: input.quantity,
      basePrice: input.basePrice,
      unit: input.unit,
    });
    return response;
  },

  async registerBatchMode(payload: {
    productTypeId: string;
    batchNumber: string;
    quantity: number;
    unit: string;
    basePrice: number;
    manufacturingDate?: string;
    expiryDate?: string;
    description?: string;
    attributes?: Record<string, unknown>;
    manufacturingConditions?: Record<string, string | number | boolean>;
    customProperties?: CustomPropertyItem[];
    updateProductTypeDefaults?: boolean;
  }): Promise<RegisterBatchResponse> {
    const res = await apiClient.post<{
      batch: { batchId: string; publicBatchId: string };
      product: BackendProductRecord;
      qrCode: { codeData: string; redirectUrl: string };
      blockchainTx?: { status: PortalProduct['txStatus']; transactionId: string };
      blockchainTransaction?: { status: PortalProduct['txStatus']; transactionId: string };
    }>('/api/v1/registrations/batch', payload);

    const redirectUrl = res.qrCode?.redirectUrl || buildBatchRedirectUrl(res.batch.batchId);
    const qrDataUrl = await generateQrDataUrl(redirectUrl);
    const ledgerTx = res.blockchainTransaction || res.blockchainTx;

    return {
      productId: res.product.productId,
      publicProductId: res.batch.publicBatchId,
      batchId: res.batch.batchId,
      trackingMode: 'BATCH',
      redirectUrl,
      qrDataUrl,
      txStatus: ledgerTx?.status || 'PENDING',
      txId: ledgerTx?.transactionId || res.batch.publicBatchId,
      product: mapBackendProductToPortal(res.product),
    };
  },

  async registerIndividualMode(payload: {
    productTypeId: string;
    serialNumber: string;
    imei?: string;
    identifiers?: Record<string, string>;
    warrantyInfo?: { warrantyMonths?: number; startDate?: string; terms?: string };
    manufacturingDate?: string;
    expiryDate?: string;
    basePrice: number;
    unit?: string;
    description?: string;
    attributes?: Record<string, unknown>;
    manufacturingConditions?: Record<string, string | number | boolean>;
    customProperties?: CustomPropertyItem[];
    updateProductTypeDefaults?: boolean;
  }): Promise<RegisterBatchResponse> {
    const res = await apiClient.post<{
      productUnit: { unitId: string; publicUnitId: string };
      product: BackendProductRecord;
      qrCode: { codeData: string; redirectUrl: string };
      blockchainTx?: { status: PortalProduct['txStatus']; transactionId: string };
      blockchainTransaction?: { status: PortalProduct['txStatus']; transactionId: string };
    }>('/api/v1/registrations/individual', payload);

    const redirectUrl = res.qrCode?.redirectUrl || buildBatchRedirectUrl(res.productUnit.unitId);
    const qrDataUrl = await generateQrDataUrl(redirectUrl);
    const ledgerTx = res.blockchainTransaction || res.blockchainTx;

    return {
      productId: res.product.productId,
      publicProductId: res.productUnit.publicUnitId,
      unitId: res.productUnit.unitId,
      trackingMode: 'INDIVIDUAL',
      redirectUrl,
      qrDataUrl,
      txStatus: ledgerTx?.status || 'PENDING',
      txId: ledgerTx?.transactionId || res.productUnit.publicUnitId,
      product: mapBackendProductToPortal(res.product),
    };
  },

  async registerHybridMode(payload: {
    productTypeId: string;
    batchNumber: string;
    quantity: number;
    unit: string;
    basePrice: number;
    manufacturingDate?: string;
    expiryDate?: string;
    description?: string;
    attributes?: Record<string, unknown>;
    manufacturingConditions?: Record<string, string | number | boolean>;
    customProperties?: CustomPropertyItem[];
    updateProductTypeDefaults?: boolean;
    units: Array<{
      serialNumber: string;
      imei?: string;
      warrantyInfo?: { warrantyMonths?: number };
    }>;
  }): Promise<RegisterBatchResponse> {
    const res = await apiClient.post<{
      batch: { batchId: string; publicBatchId: string };
      product: BackendProductRecord;
      qrCode: { codeData: string; redirectUrl: string };
      units: Array<ProductUnitItem & { qrCode?: { redirectUrl: string } }>;
      blockchainTransaction?: { status: PortalProduct['txStatus']; transactionId: string };
    }>('/api/v1/registrations/hybrid', payload);

    const redirectUrl = res.qrCode?.redirectUrl || buildBatchRedirectUrl(res.batch.batchId);
    const qrDataUrl = await generateQrDataUrl(redirectUrl);

    const unitsWithQr = await Promise.all(
      (res.units || []).map(async (u) => ({
        ...u,
        qrDataUrl: u.qrCode?.redirectUrl ? await generateQrDataUrl(u.qrCode.redirectUrl) : undefined,
      }))
    );

    return {
      productId: res.product.productId,
      publicProductId: res.batch.publicBatchId,
      batchId: res.batch.batchId,
      trackingMode: 'HYBRID',
      redirectUrl,
      qrDataUrl,
      txStatus: res.blockchainTransaction?.status || 'PENDING',
      txId: res.blockchainTransaction?.transactionId || res.batch.publicBatchId,
      product: mapBackendProductToPortal(res.product),
      units: unitsWithQr,
    };
  },

  async getBatch(identifier: string): Promise<BatchDetailsResponse & { portalProduct?: PortalProduct }> {
    if (!identifier.trim()) {
      throw new Error('Product ID is required.');
    }

    if (!USE_MOCK) {
      const trimmed = identifier.trim();
      let lookupTarget = trimmed;

      // Support looking up ITEM-... or BAT-... via QR resolver fallback if not directly a productId
      if (/^(ITEM-|BAT-)/i.test(trimmed)) {
        try {
          const qrRes = await apiClient.get<{ productId?: string | null }>(
            `/api/v1/qr/${encodeURIComponent(trimmed)}`
          );
          if (qrRes.productId) lookupTarget = qrRes.productId;
        } catch {
          // Fall through to direct product lookup
        }
      }

      const res = await apiClient.get<{
        product: BackendProductRecord;
        qrCode: BackendProductRecord['qrCode'];
        events: BatchDetailsResponse['events'];
        transactions: BatchDetailsResponse['transactions'];
      }>(`/api/products/${encodeURIComponent(lookupTarget)}`);

      const mapped = mapBackendProductToPortal({
        ...res.product,
        qrCode: res.qrCode,
      });

      return {
        product: mapped,
        portalProduct: mapped,
        qrCode: res.qrCode || null,
        events: res.events || [],
        transactions: res.transactions || [],
      };
    }

    return portalService.getBatchDetailsMock(identifier);
  },

  async addCustomProperty(
    productId: string,
    prop: {
      name: string;
      dataType: AttributeDataType;
      value: string | number | boolean;
      unit?: string;
      description?: string;
      submitForPromotion?: boolean;
    }
  ): Promise<CustomPropertyItem> {
    const res = await apiClient.post<{ property: CustomPropertyItem }>(
      `/api/products/${encodeURIComponent(productId)}/custom-properties`,
      prop
    );
    return res.property;
  },

  async promoteCustomProperty(
    productId: string,
    propertyId: string,
    status: 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED'
  ): Promise<CustomPropertyItem> {
    const res = await apiClient.patch<{ property: CustomPropertyItem }>(
      `/api/products/${encodeURIComponent(productId)}/custom-properties/${encodeURIComponent(propertyId)}/promote`,
      { status }
    );
    return res.property;
  },

  async recordEvent(productId: string, input: RecordEventInput): Promise<RecordEventResponse> {
    if (!productId.trim()) {
      throw new Error('Product ID is required.');
    }

    const validationErr = validateRecordEventInput(input);
    if (validationErr) {
      throw new Error(validationErr);
    }

    if (!USE_MOCK) {
      const res = await apiClient.post<{
        event: { eventId: string };
        blockchainTransaction?: { transactionId?: string; txId?: string | null; blockHash?: string | null };
      }>('/api/v1/lifecycle/events', {
        targetType: 'PRODUCT',
        targetId: productId,
        ...input,
      });

      return {
        eventId: res.event.eventId,
        transactionId: res.blockchainTransaction?.transactionId || '',
        txId: res.blockchainTransaction?.txId || '',
        blockHash: res.blockchainTransaction?.blockHash || '',
      };
    }

    return portalService.recordEventMock(productId, input);
  },

  async resolveQr(codeData: string): Promise<string> {
    const trimmed = codeData.trim();
    if (!trimmed) {
      throw new Error('QR code payload is empty.');
    }

    if (!USE_MOCK) {
      const res = await apiClient.get<
        { productId?: string | null; unitId?: string | null; batchId?: string | null } | string
      >(`/api/v1/qr/${encodeURIComponent(trimmed)}`);
      if (typeof res === 'string') return res;
      const resolvedId = res?.productId || res?.unitId || res?.batchId;
      if (typeof resolvedId === 'string' && resolvedId) return resolvedId;
      throw new Error('Backend QR resolver returned an invalid response.');
    }

    return portalService.resolveQrCode(trimmed);
  },
};
