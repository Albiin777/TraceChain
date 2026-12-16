import type {
  BatchDetailsResponse,
  RecordEventInput,
  RecordEventResponse,
  RegisterBatchInput,
  RegisterBatchResponse,
} from '../types';
import { USE_MOCK, apiClient } from './apiClient';
import { portalService } from './portalService';
import { validateBatchRegistration, validateRecordEventInput } from '../utils/validation';

export const batchService = {
  async registerBatch(input: RegisterBatchInput): Promise<RegisterBatchResponse> {
    const validationErr = validateBatchRegistration(input);
    if (validationErr) {
      throw new Error(validationErr);
    }

    if (!USE_MOCK) {
      return apiClient.post<RegisterBatchResponse>('/api/v1/batches', input);
    }

    const { response } = await portalService.registerBatchMock(input);
    return response;
  },

  async getBatch(productId: string): Promise<BatchDetailsResponse> {
    if (!productId.trim()) {
      throw new Error('Product ID is required.');
    }

    if (!USE_MOCK) {
      return apiClient.get<BatchDetailsResponse>(`/api/v1/batches/${encodeURIComponent(productId)}`);
    }

    return portalService.getBatchDetailsMock(productId);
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
      return apiClient.post<RecordEventResponse>(
        `/api/v1/batches/${encodeURIComponent(productId)}/events`,
        input
      );
    }

    return portalService.recordEventMock(productId, input);
  },

  async resolveQr(codeData: string): Promise<string> {
    const trimmed = codeData.trim();
    if (!trimmed) {
      throw new Error('QR code payload is empty.');
    }

    if (!USE_MOCK) {
      const res = await apiClient.get<{ productId: string } | string>(
        `/api/v1/qr/${encodeURIComponent(trimmed)}`
      );
      if (typeof res === 'string') return res;
      if (res && typeof res.productId === 'string') return res.productId;
      throw new Error('Backend QR resolver returned an invalid response.');
    }

    return portalService.resolveQrCode(trimmed);
  },
};
