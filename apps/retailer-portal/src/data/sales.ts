import { Sale } from '../types';
import { addDaysISO } from '../utils/dateUtils';
import { round2 } from '../utils/pricing';
import { PRODUCT_IDS } from './products';
import { PRIMARY_RETAILER_ID } from './retailers';
import { RETAILER_USER_ID } from './users';
import { MOCK_BLOCKCHAIN_TRANSACTIONS } from './blockchainTransactions';

const BILL_1_ID = '33000001-1111-4000-8000-000000000101';
const BILL_2_ID = '33000001-1111-4000-8000-000000000102';
const BILL_3_ID = '33000001-1111-4000-8000-000000000103';

const tx1 = MOCK_BLOCKCHAIN_TRANSACTIONS[3]?.txId;
const tx2 = MOCK_BLOCKCHAIN_TRANSACTIONS[7]?.txId;
const tx3 = MOCK_BLOCKCHAIN_TRANSACTIONS[15]?.txId;

export const MOCK_SALES: Sale[] = [
  {
    saleId: '44000001-1111-4000-8000-000000000001',
    productId: PRODUCT_IDS.milkCritical,
    retailerId: PRIMARY_RETAILER_ID,
    inventoryId: 'e0000001-1111-4000-8000-000000000001',
    quantitySold: 4,
    unitPrice: 35.0,
    basePrice: 50.0,
    discountPercent: 30,
    totalAmount: round2(4 * 35.0),
    soldAt: `${addDaysISO(0)}T09:15:00.000Z`,
    billedBy: RETAILER_USER_ID,
    blockchainTxId: tx1,
    billId: BILL_1_ID,
  },
  {
    saleId: '44000001-1111-4000-8000-000000000002',
    productId: PRODUCT_IDS.yogurtNormal,
    retailerId: PRIMARY_RETAILER_ID,
    inventoryId: 'e0000001-1111-4000-8000-000000000006',
    quantitySold: 2,
    unitPrice: 85.0,
    basePrice: 85.0,
    discountPercent: 0,
    totalAmount: round2(2 * 85.0),
    soldAt: `${addDaysISO(0)}T09:15:00.000Z`,
    billedBy: RETAILER_USER_ID,
    blockchainTxId: tx1,
    billId: BILL_1_ID,
  },
  {
    saleId: '44000001-1111-4000-8000-000000000003',
    productId: PRODUCT_IDS.cheeseNear,
    retailerId: PRIMARY_RETAILER_ID,
    inventoryId: 'e0000001-1111-4000-8000-000000000004',
    quantitySold: 2,
    unitPrice: 102.0,
    basePrice: 120.0,
    discountPercent: 15,
    totalAmount: round2(2 * 102.0),
    soldAt: `${addDaysISO(-1)}T16:40:00.000Z`,
    billedBy: RETAILER_USER_ID,
    blockchainTxId: tx2,
    billId: BILL_2_ID,
  },
  {
    saleId: '44000001-1111-4000-8000-000000000004',
    productId: PRODUCT_IDS.butterNormal,
    retailerId: PRIMARY_RETAILER_ID,
    inventoryId: 'e0000001-1111-4000-8000-000000000007',
    quantitySold: 5,
    unitPrice: 56.0,
    basePrice: 56.0,
    discountPercent: 0,
    totalAmount: round2(5 * 56.0),
    soldAt: `${addDaysISO(-2)}T13:10:00.000Z`,
    billedBy: RETAILER_USER_ID,
    blockchainTxId: tx3,
    billId: BILL_3_ID,
  },
];
