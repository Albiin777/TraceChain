import { Wastage } from '../types';
import { addDaysISO } from '../utils/dateUtils';
import { PRODUCT_IDS } from './products';
import { PRIMARY_RETAILER_ID } from './retailers';
import { RETAILER_USER_ID } from './users';
import { MOCK_BLOCKCHAIN_TRANSACTIONS } from './blockchainTransactions';

export const MOCK_WASTAGE: Wastage[] = [
  {
    wastageId: '66000001-1111-4000-8000-000000000001',
    productId: PRODUCT_IDS.curdExpired,
    retailerId: PRIMARY_RETAILER_ID,
    quantity: 6,
    reason: 'Expired Shelf-Life Removal',
    recordedAt: `${addDaysISO(-1)}T18:30:00.000Z`,
    recordedBy: RETAILER_USER_ID,
    blockchainTxId: MOCK_BLOCKCHAIN_TRANSACTIONS[MOCK_BLOCKCHAIN_TRANSACTIONS.length - 1]?.txId,
  },
];
