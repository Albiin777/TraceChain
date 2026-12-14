import { EventTypeName, TxStatusName } from './enums';
import { Product, QrCode } from './product';

export interface SupplyChainEvent {
  eventId: string;
  productId: string;
  userId: string;
  eventType: EventTypeName;
  location?: string;
  temperature?: number;
  humidity?: number;
  quantity?: number;
  description?: string;
  eventTimestamp: string;
  createdAt: string;
}

export interface BlockchainTransaction {
  transactionId: string;
  productId: string;
  eventId?: string;
  blockHash?: string;
  txId?: string;
  status: TxStatusName;
  smartContractId?: string;
  recordedAt: string;
}

export interface BatchDetails {
  product: Product;
  qrCode: QrCode | null;
  events: SupplyChainEvent[];
  transactions: BlockchainTransaction[];
}

export interface FabricGatewayInfo {
  connected: boolean;
  channel: string;
  chaincode: string;
  chaincodeVersion: string;
  mspId: string;
  peerEndpoint: string;
  ordererEndpoint: string;
  totalConfirmedTransactions: number;
  lastRecordedAt: string;
  mode: string;
}
