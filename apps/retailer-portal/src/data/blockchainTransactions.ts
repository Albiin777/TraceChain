import { BlockchainTransaction } from '../types';
import { MOCK_SUPPLY_CHAIN_EVENTS } from './supplyChainEvents';

function makeTxUuid(idx: number): string {
  return `11000001-1111-4000-8000-${String(idx).padStart(12, '0')}`;
}

function makeHex(seed: number, prefix: string): string {
  const base = `${seed.toString(16).padStart(8, '0')}a48b71d4e058c49e7721df2410a8b9e12847592c3f9e`;
  return `${prefix}${base.slice(0, 48)}`;
}

export const MOCK_BLOCKCHAIN_TRANSACTIONS: BlockchainTransaction[] =
  MOCK_SUPPLY_CHAIN_EVENTS.map((evt, index) => ({
    transactionId: makeTxUuid(index + 1),
    productId: evt.productId,
    eventId: evt.eventId,
    blockHash: makeHex(489150 + index, '0xblk'),
    txId: makeHex(910000 + index * 17, '0x'),
    status: 'CONFIRMED',
    smartContractId: 'retailtrace-cc@2.4.1',
    recordedAt: evt.createdAt,
  }));
