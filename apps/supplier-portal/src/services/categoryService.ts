import type { CategoryDefinition } from '../types';
import { apiClient } from './apiClient';

export const categoryService = {
  async getCategories(): Promise<CategoryDefinition[]> {
    const res = await apiClient.get<{ categories: CategoryDefinition[] }>('/api/v1/categories');
    return res.categories || [];
  },

  async getCategoryTemplate(categoryKey: string, subcategoryKey?: string) {
    const qs = subcategoryKey ? `?subcategory=${encodeURIComponent(subcategoryKey)}` : '';
    return apiClient.get<{
      category: CategoryDefinition;
      policy: {
        supportsExpiry: boolean;
        requireExpiry: boolean;
        supportsManufacturingDate: boolean;
        supportsBatchNumber: boolean;
        supportsDynamicExpiryPricing: boolean;
      };
    }>(`/api/v1/categories/${encodeURIComponent(categoryKey)}${qs}`);
  },
};
