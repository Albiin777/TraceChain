import { PricingSlab } from '../types';

export const MOCK_PRICING_SLABS: PricingSlab[] = [
  {
    slabId: '22000001-1111-4000-8000-000000000001',
    minRemainingLife: 0.3,
    maxRemainingLife: 1.0,
    discountPercent: 0,
    statusLabel: 'Normal',
    isActive: true,
  },
  {
    slabId: '22000001-1111-4000-8000-000000000002',
    minRemainingLife: 0.1,
    maxRemainingLife: 0.3,
    discountPercent: 15,
    statusLabel: 'Near expiry',
    isActive: true,
  },
  {
    slabId: '22000001-1111-4000-8000-000000000003',
    minRemainingLife: 0.0,
    maxRemainingLife: 0.1,
    discountPercent: 30,
    statusLabel: 'Critical',
    isActive: true,
  },
];
