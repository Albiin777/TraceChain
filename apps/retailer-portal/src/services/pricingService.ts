import { apiClient } from './apiClient';
import { USE_MOCK, mockDelay } from './config';
import { mockStore } from './mockStore';
import { PricingSlab } from '../types';

// Maps to GET /api/v1/pricing-slabs
export async function getSlabs(): Promise<PricingSlab[]> {
  if (!USE_MOCK) {
    return apiClient.get<PricingSlab[]>('/api/v1/pricing-slabs');
  }
  await mockDelay(40);
  return [...mockStore.pricingSlabs];
}

// Maps to PUT /api/v1/pricing-slabs
export async function updateSlabs(slabs: PricingSlab[]): Promise<PricingSlab[]> {
  if (!USE_MOCK) {
    return apiClient.put<PricingSlab[]>('/api/v1/pricing-slabs', { slabs });
  }
  await mockDelay(60);
  mockStore.pricingSlabs = [...slabs];
  mockStore.savePricingSlabs();
  return [...mockStore.pricingSlabs];
}
