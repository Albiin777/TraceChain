export type RoleName =
  | 'MANUFACTURER'
  | 'SUPPLIER'
  | 'CARRIER'
  | 'RETAILER'
  | 'CONSUMER'
  | 'ADMIN';

export type UserStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';

export type ProductStatus =
  | 'REGISTERED'
  | 'IN_TRANSIT'
  | 'IN_STORAGE'
  | 'AT_RETAILER'
  | 'SOLD'
  | 'EXPIRED'
  | 'WASTED'
  | 'RECALLED'
  | 'DONATED'
  | 'RECYCLED';

export type EventTypeName =
  | 'MANUFACTURED'
  | 'PACKAGED'
  | 'SHIPPED'
  | 'RECEIVED'
  | 'DELIVERED'
  | 'UPDATED'
  | 'OWNERSHIP_TRANSFER'
  | 'SOLD'
  | 'EXPIRED'
  | 'WASTED'
  | 'RECALLED';

export type TxStatusName = 'PENDING' | 'CONFIRMED' | 'FAILED';

export type AlertType =
  | 'NEAR_EXPIRY'
  | 'EXPIRED'
  | 'RECALL'
  | 'LOW_STOCK'
  | 'TEMPERATURE_BREACH';

export type Severity = 'LOW' | 'MEDIUM' | 'HIGH';

export type QrType = 'STATIC' | 'DYNAMIC';
