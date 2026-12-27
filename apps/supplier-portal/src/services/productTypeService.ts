import type {
  AttributeDataType,
  ProductTypeItem,
  TrackingMode,
} from '../types';
import { apiClient } from './apiClient';

export interface CreateProductTypeInput {
  name: string;
  brand?: string;
  model?: string;
  sku?: string;
  category: string;
  subcategory?: string;
  description?: string;
  manufacturerName?: string;
  countryOfOrigin?: string;
  imageUrl?: string;
  defaultAttributes?: Record<
    string,
    { value: string | number | boolean; dataType: AttributeDataType; unit?: string }
  >;
  attributeDefinitions?: Array<{
    key?: string;
    name: string;
    dataType: AttributeDataType;
    description?: string;
    unit?: string;
    required?: boolean;
  }>;
  defaultTrackingMode?: TrackingMode;
}

export const productTypeService = {
  async search(filters?: {
    search?: string;
    category?: string;
    subcategory?: string;
    mine?: boolean;
  }): Promise<ProductTypeItem[]> {
    const params = new URLSearchParams();
    if (filters?.search) params.set('search', filters.search);
    if (filters?.category && filters.category !== 'all') params.set('category', filters.category);
    if (filters?.subcategory && filters.subcategory !== 'all') {
      params.set('subcategory', filters.subcategory);
    }
    if (filters?.mine) params.set('mine', 'true');
    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await apiClient.get<{ productTypes: ProductTypeItem[] }>(
      `/api/v1/product-types${qs}`
    );
    return res.productTypes || [];
  },

  async getByIdentifier(identifier: string) {
    return apiClient.get<{ productType: ProductTypeItem }>(`/api/v1/product-types/${encodeURIComponent(identifier)}`);
  },

  async create(input: CreateProductTypeInput): Promise<ProductTypeItem> {
    const res = await apiClient.post<{ productType: ProductTypeItem }>(
      '/api/v1/product-types',
      input
    );
    return res.productType;
  },

  async updateDefaults(
    productTypeId: string,
    updates: {
      description?: string;
      defaultAttributes?: Record<string, unknown>;
      attributeDefinitions?: unknown[];
      defaultTrackingMode?: TrackingMode;
      isActive?: boolean;
    }
  ): Promise<ProductTypeItem> {
    const res = await apiClient.patch<{ productType: ProductTypeItem }>(
      `/api/v1/product-types/${encodeURIComponent(productTypeId)}`,
      updates
    );
    return res.productType;
  },
};
