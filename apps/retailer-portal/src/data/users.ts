import { MockAuthAccount, User } from '../types';
import { addDaysISO } from '../utils/dateUtils';

const createdIso = `${addDaysISO(-60)}T08:00:00.000Z`;
const updatedIso = `${addDaysISO(-1)}T09:00:00.000Z`;

export const RETAILER_USER_ID = 'a0000001-1111-4000-8000-000000000001';
export const MANUFACTURER_USER_ID = 'a0000001-1111-4000-8000-000000000002';
export const SUPPLIER_USER_ID = 'a0000001-1111-4000-8000-000000000003';
export const CARRIER_USER_ID = 'a0000001-1111-4000-8000-000000000004';

export const MOCK_USERS: User[] = [
  {
    userId: RETAILER_USER_ID,
    name: 'Albin Thomas',
    email: 'albin.thomas@greenmart.in',
    role: 'RETAILER',
    organization: 'GreenMart Store (RetailerMSP)',
    status: 'ACTIVE',
    createdAt: createdIso,
    updatedAt: updatedIso,
  },
  {
    userId: MANUFACTURER_USER_ID,
    name: 'Dr. R. K. Patel',
    email: 'qa.anand@amuldairy.in',
    role: 'MANUFACTURER',
    organization: 'Amul Dairy Plant Anand (Org1MSP)',
    status: 'ACTIVE',
    createdAt: createdIso,
    updatedAt: updatedIso,
  },
  {
    userId: SUPPLIER_USER_ID,
    name: 'Sunita Sharma',
    email: 'dispatch@coldhub.in',
    role: 'SUPPLIER',
    organization: 'Amul & Epigamia Cold Hub (SupplierMSP)',
    status: 'ACTIVE',
    createdAt: createdIso,
    updatedAt: updatedIso,
  },
  {
    userId: CARRIER_USER_ID,
    name: 'Rajesh Meena',
    email: 'fleet@coldlogistics.in',
    role: 'CARRIER',
    organization: 'Metro Cold Logistics Fleet (LogisticsMSP)',
    status: 'ACTIVE',
    createdAt: createdIso,
    updatedAt: updatedIso,
  },
];

export const DEFAULT_RETAILER_USER: User = MOCK_USERS[0];

// Mock-auth-only credential wrapper; never includes passwordHash on User
export const MOCK_AUTH_ACCOUNTS: MockAuthAccount[] = [
  {
    user: MOCK_USERS[0],
    title: 'Retailer Portal Admin',
    subtitle: 'Full Inventory, FEFO Billing, Pricing & Fabric Ledger',
    password: 'demo-retailer-password',
  },
];
