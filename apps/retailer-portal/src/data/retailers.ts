import { Retailer } from '../types';
import { addDaysISO } from '../utils/dateUtils';
import { RETAILER_USER_ID } from './users';

export const PRIMARY_RETAILER_ID = 'b0000001-1111-4000-8000-000000000001';

export const MOCK_RETAILERS: Retailer[] = [
  {
    retailerId: PRIMARY_RETAILER_ID,
    userId: RETAILER_USER_ID,
    name: 'GreenMart Store',
    contactEmail: 'contact@greenmart.in',
    contactNumber: '+91 22 4920 1888',
    address: 'Plot 42, Hiranandani Estate, Thane West, Mumbai, Maharashtra 400607',
    createdAt: `${addDaysISO(-60)}T08:00:00.000Z`,
  },
];

export const DEFAULT_RETAILER = MOCK_RETAILERS[0];
