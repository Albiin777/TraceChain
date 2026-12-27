import type {
  RoleName,
  EventTypeName,
  TxStatusName,
  ProductStatus,
  User,
  Product,
  QrCode,
  SupplyChainEvent,
  BlockchainTransaction,
} from './index';

export type OrgApprovalStatus =
  | 'email_unverified'
  | 'draft'
  | 'pending_review'
  | 'more_info_required'
  | 'approved'
  | 'rejected'
  | 'suspended'
  | 'expired';

export interface OrgDocument {
  id: string;
  title: string;
  docType:
    | 'gst_certificate'
    | 'pan_card'
    | 'incorporation_certificate'
    | 'transport_permit'
    | 'fleet_fitness_certificate'
    | 'shop_establishment_act'
    | 'trade_license'
    | 'factory_license'
    | 'other';
  fileName: string;
  fileSize: string;
  uploadedAt: string;
  verificationStatus: 'verified_simulated' | 'pending' | 'flagged' | 'invalid';
  simulatedCheckNotes?: string;
}

export interface SimulatedRegistryData {
  gstin?: {
    legalName: string;
    tradeName: string;
    gstinStatus: 'Active' | 'Suspended' | 'Cancelled';
    taxpayerType: 'Regular' | 'Composition';
    registrationDate: string;
    principalPlace: string;
    jurisdiction: string;
  };
  mca?: {
    cinNumber: string;
    companyName: string;
    rocOffice: string;
    incorporationDate: string;
    companyClass: string;
    status: 'Active' | 'Dormant';
  };
  transport?: {
    permitNumber: string;
    issuingAuthority: string;
    fleetCount: number;
    permitValidity: string;
    vehicleCategory: string;
  };
}

export interface OrganizationAuditEntry {
  id: string;
  timestamp: string;
  action: string;
  actor: string;
  details: string;
}

export type OrganizationRole = Exclude<RoleName, 'ADMIN' | 'CONSUMER'>;

export interface Organization {
  id: string;
  name: string;
  tradeName?: string;
  role: OrganizationRole;
  status: OrgApprovalStatus;
  applicantName: string;
  email: string;
  phone: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  facilityLocation: string;
  city: string;
  state: string;
  industrySector: string;
  gstNumber?: string;
  panNumber?: string;
  cinNumber?: string;
  transportPermit?: string;
  fleetDetails?: string;
  shopRegistration?: string;
  tradeLicense?: string;
  documents: OrgDocument[];
  simulatedRegistry: SimulatedRegistryData;
  submittedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  validUntil?: string;
  rejectionReason?: string;
  correctionNotes?: string;
  suspensionReason?: string;
  auditTrail: OrganizationAuditEntry[];
  authorizedUserCount?: number;
}

/**
 * UI-enriched User session record extending canonical DB User.
 */
export interface PortalUser extends User {
  password?: string;
  organizationId: string;
  approvalStatus: OrgApprovalStatus;
  gstNumber?: string;
  companyRegistrationNumber?: string;
  phoneNumber?: string;
  facilityLocation: string;
  industrySector?: string;
}

export interface NutritionalInfo {
  calories?: string;
  protein?: string;
  carbohydrates?: string;
  fat?: string;
  fiber?: string;
  servingSize?: string;
  customFields?: { label: string; value: string }[];
}

export interface ManufacturingDetails {
  date: string;
  time: string;
  location: string;
  facilityName: string;
  batchNumber: string;
  ambientTemperature?: string;
  humidity?: string;
  qualityControlOfficer?: string;
  notes?: string;
}

export interface PackingDetails {
  packingDate: string;
  packagingType: string;
  unitsPerPack?: number;
  packingLocation?: string;
  packingNotes?: string;
}

export interface QuantityChangeRecord {
  id: string;
  timestamp: string;
  changeType:
    | 'initial_registration'
    | 'dispatch'
    | 'receipt_verified'
    | 'sale'
    | 'wastage'
    | 'damage'
    | 'expiry_writeoff'
    | 'adjustment';
  delta: number;
  quantityBefore: number;
  quantityAfter: number;
  reason: string;
  location: string;
  recordedByOrg: string;
  recordedByRole: RoleName;
  txHash?: string;
}

export interface TelemetryLog {
  id: string;
  timestamp: string;
  location: string;
  temperatureCelsius?: number;
  humidityPercent?: number;
  storageZone?: string;
  transportMode?: string;
  vehicleId?: string;
  recordedByOrg: string;
  recordedByRole: RoleName;
  notes?: string;
}

export interface SalesRecord {
  id: string;
  productId: string;
  productName: string;
  batchNumber: string;
  category: string;
  quantitySold: number;
  unit: string;
  unitPrice: number;
  totalRevenue: number;
  saleDate: string;
  retailerOrg: string;
  receiptRef: string;
  txHash?: string;
}

/**
 * UI-enriched Product extending canonical DB Product.
 */
export type AttributeDataType = 'TEXT' | 'NUMBER' | 'BOOLEAN' | 'DATE' | 'SELECT';

export interface AttributeDefinition {
  key: string;
  name: string;
  dataType: AttributeDataType;
  description: string;
  unit?: string;
  allowedUnits?: string[];
  required: boolean;
  min?: number;
  max?: number;
  allowedValues?: string[];
  subcategoryKeys?: string[];
  placeholder?: string;
}

export interface ConditionFieldDefinition {
  key: string;
  name: string;
  dataType: Exclude<AttributeDataType, 'DATE'>;
  description: string;
  unit?: string;
  allowedValues?: string[];
  placeholder?: string;
  subcategoryKeys?: string[];
}

export interface SubcategoryDefinition {
  key: string;
  name: string;
  description: string;
  supportsExpiry?: boolean;
  requireExpiry?: boolean;
  supportsManufacturingDate?: boolean;
  supportsBatchNumber?: boolean;
}

export interface CategoryDefinition {
  key: string;
  name: string;
  description: string;
  supportsExpiry: boolean;
  requireExpiry: boolean;
  supportsManufacturingDate: boolean;
  supportsBatchNumber: boolean;
  supportsDynamicExpiryPricing: boolean;
  subcategories: SubcategoryDefinition[];
  attributes: AttributeDefinition[];
  conditionFields: ConditionFieldDefinition[];
}

export interface CustomPropertyItem {
  propertyId?: string;
  key: string;
  name: string;
  dataType: AttributeDataType;
  value: string | number | boolean;
  unit?: string | null;
  description?: string | null;
  promotionStatus?: 'NONE' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED';
  submitForPromotion?: boolean;
}

export interface ManufacturingConditionPresetResponse {
  exists: boolean;
  remainingSeconds: number;
  preset: {
    presetId: string;
    category: string;
    subcategory: string;
    conditions: Record<string, string | number | boolean>;
    createdAt: string;
    updatedAt: string;
    expiresAt: string;
  } | null;
}

export type TrackingMode = 'INDIVIDUAL' | 'BATCH' | 'HYBRID';

export interface ProductTypeItem {
  productTypeId: string;
  publicTypeId: string;
  manufacturerId: string;
  name: string;
  brand?: string | null;
  model?: string | null;
  sku?: string | null;
  category: string;
  subcategory?: string | null;
  description?: string | null;
  manufacturerName?: string | null;
  countryOfOrigin?: string | null;
  imageUrl?: string | null;
  defaultAttributes?: Record<string, { value: string | number | boolean; dataType: string; unit?: string }> | null;
  attributeDefinitions?: AttributeDefinition[] | null;
  attributeVersion: number;
  defaultTrackingMode: TrackingMode;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: { batches: number; units: number; products: number };
}

export interface ProductUnitItem {
  unitId: string;
  publicUnitId: string;
  productTypeId: string;
  batchId?: string | null;
  serialNumber: string;
  imei?: string | null;
  identifiers?: Record<string, string> | null;
  attributeSnapshot?: Record<string, { value: string | number | boolean; dataType: string; unit?: string }> | null;
  manufacturingDate?: string | null;
  warrantyInfo?: { warrantyMonths?: number; startDate?: string; terms?: string } | null;
  status: ProductStatus;
  qrCodes?: QrCode[];
  qrCode?: QrCode | null;
  qrDataUrl?: string;
}

export interface PortalProduct extends Product {
  trackingMode?: TrackingMode;
  productTypeId?: string;
  batchId?: string;
  unitId?: string;
  attributeVersion?: number;
  productType?: Partial<ProductTypeItem> | null;
  batch?: {
    batchId: string;
    publicBatchId: string;
    batchNumber: string;
    units?: ProductUnitItem[];
  } | null;
  productUnit?: ProductUnitItem | null;
  ingredients: string[];
  nutritionalInfo?: NutritionalInfo;
  manufacturingDetails: ManufacturingDetails;
  packingDetails?: PackingDetails;
  customProperties?: CustomPropertyItem[];
  currentQuantity: number;
  soldQuantity: number;
  wastedQuantity: number;
  quantityHistory?: QuantityChangeRecord[];
  telemetryLogs?: TelemetryLog[];
  additionalInfo?: string;
  qrCodeDataUrl?: string;
  redirectUrl?: string;
  txStatus?: TxStatusName;
  txId?: string;
  currentHolderRole: RoleName;
  currentHolderOrg: string;
}

export type ShipmentStatus =
  | 'dispatched'
  | 'received_by_supplier'
  | 'assigned_to_carrier'
  | 'picked_up'
  | 'in_transit'
  | 'out_for_delivery'
  | 'received_by_retailer'
  | 'delivered';

export interface Shipment {
  id: string;
  productId: string;
  productName: string;
  quantity?: number;
  unit?: string;
  senderRole: RoleName;
  senderOrg: string;
  senderName: string;
  receiverRole: RoleName;
  receiverOrg: string;
  receiverId?: string;
  carrierId?: string;
  carrierOrg?: string;
  dispatchDate: string;
  dispatchLocation: string;
  pickupLocation?: string;
  destinationLocation: string;
  status: ShipmentStatus;
  transportConditions?: string;
  temperatureLog?: string;
  temperatureCelsius?: number;
  storageZone?: string;
  vehicleId?: string;
  notes?: string;
  currentLocation: string;
  updatedAt: string;
}

/**
 * UI-enriched Event extending canonical DB SupplyChainEvent.
 */
export interface PortalEvent extends SupplyChainEvent {
  organizationId?: string;
  shipmentId?: string;
  title: string;
  recordedByName: string;
  recordedByRole: RoleName;
  recordedByOrg: string;
  metadata?: Record<string, unknown>;
  txHash: string;
}

/**
 * UI-enriched Transaction extending canonical DB BlockchainTransaction.
 */
export interface PortalTransaction extends BlockchainTransaction {
  blockNumber: number;
  eventType: EventTypeName;
  contractAddress: string;
  fromAddress: string;
  gasUsed: number;
  confirmations: number;
  payloadSummary: string;
  errorMessage?: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  roleTarget: RoleName | 'all';
  userIdTarget?: string;
  productId?: string;
  txHash?: string;
  read: boolean;
  type: 'info' | 'success' | 'warning' | 'alert';
}

export interface SampleAccountOption {
  label: string;
  email: string;
  pass: string;
  badge: string;
  desc: string;
  role: RoleName;
}

export interface OrgApplicationPreset {
  orgName: string;
  tradeName: string;
  name: string;
  email: string;
  phone: string;
  sector: string;
  facility: string;
  city: string;
  state: string;
  gst: string;
  pan: string;
  cin: string;
  tradeLicense: string;
  transportPermit: string;
  fleetDetails: string;
  shopReg: string;
  docs: OrgDocument[];
}

// Service DTOs
export interface AuthLoginResponse {
  token: string;
  user: PortalUser;
}

export interface RegisterBatchInput {
  name: string;
  category: string;
  subcategory?: string;
  description?: string;
  sku?: string;
  brand?: string;
  manufacturerName?: string;
  countryOfOrigin?: string;
  batchNumber?: string;
  imageUrl?: string;
  manufacturingDate?: string;
  expiryDate?: string;
  quantity: number;
  basePrice: number;
  unit: string;
  attributes?: Record<string, { value: string | number | boolean; dataType: AttributeDataType; unit?: string }>;
  manufacturingConditions?: Record<string, string | number | boolean>;
  customProperties?: CustomPropertyItem[];
}

export interface RegisterBatchResponse {
  productId: string;
  publicProductId?: string;
  batchId?: string;
  unitId?: string;
  trackingMode?: TrackingMode;
  redirectUrl: string;
  qrDataUrl: string;
  txStatus: TxStatusName;
  txId: string;
  product?: PortalProduct;
  units?: Array<ProductUnitItem & { qrDataUrl?: string }>;
}

export interface BatchDetailsResponse {
  product: Product;
  qrCode: QrCode | null;
  events: SupplyChainEvent[];
  transactions: BlockchainTransaction[];
}

export interface RecordEventInput {
  eventType: EventTypeName;
  location?: string;
  temperature?: number;
  humidity?: number;
  quantity?: number;
  description?: string;
}

export interface RecordEventResponse {
  eventId: string;
  transactionId: string;
  txId: string;
  blockHash: string;
}

export type { ProductStatus };
