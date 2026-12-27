import type { ManufacturingConditionPresetResponse } from '../types';
import { apiClient } from './apiClient';

export const conditionsService = {
  async getActivePreset(
    category: string,
    subcategory: string
  ): Promise<ManufacturingConditionPresetResponse> {
    if (!category || !subcategory) {
      return { exists: false, preset: null, remainingSeconds: 0 };
    }
    const qs = `category=${encodeURIComponent(category)}&subcategory=${encodeURIComponent(subcategory)}`;
    return apiClient.get<ManufacturingConditionPresetResponse>(
      `/api/v1/manufacturing-conditions/presets?${qs}`
    );
  },

  async savePreset(
    category: string,
    subcategory: string,
    conditions: Record<string, string | number | boolean>
  ): Promise<ManufacturingConditionPresetResponse> {
    return apiClient.post<ManufacturingConditionPresetResponse>(
      '/api/v1/manufacturing-conditions/presets',
      { category, subcategory, conditions }
    );
  },

  async deletePreset(category: string, subcategory: string): Promise<void> {
    const qs = `category=${encodeURIComponent(category)}&subcategory=${encodeURIComponent(subcategory)}`;
    await apiClient.delete(`/api/v1/manufacturing-conditions/presets?${qs}`);
  },
};
