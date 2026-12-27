import type {
  AppNotification,
  BatchDetailsResponse,
  BlockchainTransaction,
  EventTypeName,
  OrgApplicationPreset,
  OrgDocument,
  Organization,
  OrganizationRole,
  PortalEvent,
  PortalProduct,
  PortalTransaction,
  PortalUser,
  ProductStatus,
  QrCode,
  QuantityChangeRecord,
  RecordEventInput,
  RecordEventResponse,
  RegisterBatchInput,
  RegisterBatchResponse,
  RoleName,
  SalesRecord,
  SampleAccountOption,
  Shipment,
  SimulatedRegistryData,
  TxStatusName,
} from '../types';
import {
  DEFAULT_ORGANIZATIONS,
  DEFAULT_USERS,
  INDUSTRY_SECTORS,
  SAMPLE_ACCOUNTS,
  buildOrgApplicationPresets,
  getSeedDemoBatches,
} from '../data/mockData';
import {
  SMART_CONTRACT_ADDRESS,
  generateBlockHash,
  generateTxHash,
  generateWalletAddress,
} from './crypto';
import { buildBatchRedirectUrl, extractQrCodeData, generateQrDataUrl } from '../utils/qr';
import { validateBatchRegistration, validateRecordEventInput } from '../utils/validation';

const STORAGE_KEYS = {
  CURRENT_USER: 'tracechain_current_user',
  ORGANIZATIONS: 'tracechain_organizations',
  USERS: 'tracechain_registered_users',
  PRODUCTS: 'tracechain_products',
  QR_CODES: 'tracechain_qr_codes',
  SHIPMENTS: 'tracechain_shipments',
  EVENTS: 'tracechain_events',
  TRANSACTIONS: 'tracechain_transactions',
  NOTIFICATIONS: 'tracechain_notifications',
  SALES_RECORDS: 'tracechain_sales_records',
  LATEST_BLOCK: 'tracechain_latest_block',
};

function normalizeRole(role?: string): RoleName {
  const upper = (role || 'CONSUMER').toUpperCase();
  switch (upper) {
    case 'MANUFACTURER':
    case 'SUPPLIER':
    case 'CARRIER':
    case 'RETAILER':
    case 'CONSUMER':
    case 'ADMIN':
      return upper;
    default:
      return 'CONSUMER';
  }
}

function normalizeProductStatus(status?: string): ProductStatus {
  const upper = (status || 'REGISTERED').toUpperCase();
  switch (upper) {
    case 'REGISTERED':
    case 'IN_TRANSIT':
    case 'IN_STORAGE':
    case 'AT_RETAILER':
    case 'SOLD':
    case 'EXPIRED':
    case 'WASTED':
    case 'RECALLED':
    case 'DONATED':
    case 'RECYCLED':
      return upper;
    case 'DISPATCHED_TO_SUPPLIER':
    case 'HANDED_OVER_TO_CARRIER':
    case 'OUT_FOR_DELIVERY':
      return 'IN_TRANSIT';
    case 'RECEIVED_BY_SUPPLIER':
      return 'IN_STORAGE';
    case 'RECEIVED_BY_RETAILER':
    case 'STOCKED_ON_SHELF':
    case 'DELIVERED':
      return 'AT_RETAILER';
    case 'SOLD_TO_CONSUMER':
      return 'SOLD';
    default:
      return 'REGISTERED';
  }
}

function normalizeEventType(eventType?: string): EventTypeName {
  const upper = (eventType || 'UPDATED').toUpperCase();
  switch (upper) {
    case 'MANUFACTURED':
    case 'PACKAGED':
    case 'SHIPPED':
    case 'RECEIVED':
    case 'DELIVERED':
    case 'UPDATED':
    case 'OWNERSHIP_TRANSFER':
    case 'SOLD':
    case 'EXPIRED':
    case 'WASTED':
    case 'RECALLED':
      return upper;
    case 'PRODUCT_REGISTERED':
      return 'MANUFACTURED';
    case 'DISPATCH_TO_SUPPLIER':
    case 'CARRIER_ASSIGNED':
    case 'CARRIER_PICKUP_CONFIRMED':
      return 'SHIPPED';
    case 'SUPPLIER_RECEIPT_CONFIRMED':
    case 'RETAILER_RECEIPT_CONFIRMED':
      return 'RECEIVED';
    case 'PRODUCT_DELIVERED':
      return 'DELIVERED';
    case 'CONSUMER_PURCHASE_VERIFIED':
      return 'SOLD';
    case 'WASTAGE_RECORDED':
      return 'WASTED';
    default:
      return 'UPDATED';
  }
}

function normalizeTxStatus(status?: string): TxStatusName {
  const upper = (status || 'CONFIRMED').toUpperCase();
  if (upper === 'PENDING' || upper === 'CONFIRMED' || upper === 'FAILED') {
    return upper;
  }
  return 'CONFIRMED';
}

function newUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

class PortalService {
  private listeners: Set<() => void> = new Set();

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify() {
    this.listeners.forEach((fn) => {
      try {
        fn();
      } catch (err) {
        console.error('Listener notification error:', err);
      }
    });
  }

  // --- Static reference data getters (sourced strictly from src/data) ---
  public getIndustrySectors(): string[] {
    return INDUSTRY_SECTORS;
  }

  public getSampleAccounts(): SampleAccountOption[] {
    return SAMPLE_ACCOUNTS;
  }

  public getOrgApplicationPresets(uniqueSuffix: number): Record<OrganizationRole, OrgApplicationPreset> {
    return buildOrgApplicationPresets(uniqueSuffix);
  }

  // --- Organizations & Onboarding ---
  public getOrganizations(): Organization[] {
    const raw = localStorage.getItem(STORAGE_KEYS.ORGANIZATIONS);
    if (!raw) {
      localStorage.setItem(STORAGE_KEYS.ORGANIZATIONS, JSON.stringify(DEFAULT_ORGANIZATIONS));
      return DEFAULT_ORGANIZATIONS;
    }
    try {
      const parsed = JSON.parse(raw) as Array<Organization & { role?: string }>;
      if (!Array.isArray(parsed) || parsed.length === 0) {
        localStorage.setItem(STORAGE_KEYS.ORGANIZATIONS, JSON.stringify(DEFAULT_ORGANIZATIONS));
        return DEFAULT_ORGANIZATIONS;
      }
      let changed = false;
      const normalized = parsed.map((org) => {
        const nextRole = normalizeRole(org.role) as OrganizationRole;
        if (nextRole !== org.role) changed = true;
        return { ...org, role: nextRole };
      });
      const existingIds = new Set(normalized.map((o) => o.id));
      for (const defOrg of DEFAULT_ORGANIZATIONS) {
        if (!existingIds.has(defOrg.id)) {
          normalized.push(defOrg);
          changed = true;
        }
      }
      if (changed) {
        localStorage.setItem(STORAGE_KEYS.ORGANIZATIONS, JSON.stringify(normalized));
      }
      return normalized;
    } catch {
      localStorage.setItem(STORAGE_KEYS.ORGANIZATIONS, JSON.stringify(DEFAULT_ORGANIZATIONS));
      return DEFAULT_ORGANIZATIONS;
    }
  }

  public getOrganizationById(id: string): Organization | undefined {
    return this.getOrganizations().find((o) => o.id === id);
  }

  public saveOrganizations(orgs: Organization[]): void {
    localStorage.setItem(STORAGE_KEYS.ORGANIZATIONS, JSON.stringify(orgs));
    this.notify();
  }

  public updateOrganization(updated: Organization): void {
    const orgs = this.getOrganizations().map((o) => (o.id === updated.id ? updated : o));
    this.saveOrganizations(orgs);

    const nextStatus = updated.status === 'approved' ? 'ACTIVE' : updated.status.toUpperCase();
    const users = this.getRegisteredUsers().map((u) => {
      if (u.organizationId === updated.id) {
        return {
          ...u,
          approvalStatus: updated.status,
          status: nextStatus,
          organization: updated.name,
          role: updated.role,
          updatedAt: new Date().toISOString(),
        };
      }
      return u;
    });
    this.saveUsers(users);

    const current = this.getCurrentUser();
    if (current && current.organizationId === updated.id) {
      this.setCurrentUser({
        ...current,
        approvalStatus: updated.status,
        status: nextStatus,
        organization: updated.name,
        role: updated.role,
        updatedAt: new Date().toISOString(),
      });
    }
  }

  public approveOrganization(
    orgId: string,
    reviewerName: string,
    validityMonths: number = 12,
    adminNotes?: string
  ): Organization {
    const org = this.getOrganizationById(orgId);
    if (!org) throw new Error('Organization not found');

    const validUntilDate = new Date();
    validUntilDate.setMonth(validUntilDate.getMonth() + validityMonths);
    const nowIso = new Date().toISOString();

    const updatedOrg: Organization = {
      ...org,
      status: 'approved',
      reviewedAt: nowIso,
      reviewedBy: reviewerName,
      validUntil: validUntilDate.toISOString(),
      rejectionReason: undefined,
      correctionNotes: undefined,
      suspensionReason: undefined,
      auditTrail: [
        {
          id: `AUD-${Date.now()}`,
          timestamp: nowIso,
          action: 'APPLICATION_APPROVED',
          actor: reviewerName,
          details: `Organization certified and granted ${org.role} operational permissions until ${validUntilDate.toLocaleDateString()}. ${adminNotes ? `Admin notes: ${adminNotes}` : ''}`.trim(),
        },
        ...org.auditTrail,
      ],
    };

    this.updateOrganization(updatedOrg);

    this.recordBlockchainTransaction({
      eventType: 'UPDATED',
      productId: org.id,
      fromAddress: generateWalletAddress(`ADMIN_${reviewerName}`),
      payloadSummary: `Approved and issued certificate for ${org.name} (${org.id}) as ${org.role}`,
      status: 'CONFIRMED',
    });

    this.addEvent({
      productId: org.id,
      organizationId: org.id,
      userId: DEFAULT_USERS[0].userId,
      eventType: 'UPDATED',
      title: `Organization Certified: ${org.name}`,
      location: org.facilityLocation,
      recordedByName: reviewerName,
      recordedByRole: 'ADMIN',
      recordedByOrg: 'TraceChain Compliance & Verification Authority',
      description: `Compliance audit verified statutory credentials. Certified active node ID ${org.id}.`,
    });

    this.addNotification({
      title: 'Organization Certified & Approved',
      message: `${org.name} (${org.id}) has been verified and granted ${org.role} portal access.`,
      roleTarget: 'all',
      type: 'success',
    });

    return updatedOrg;
  }

  public rejectOrganization(orgId: string, reason: string, reviewerName: string): Organization {
    const org = this.getOrganizationById(orgId);
    if (!org) throw new Error('Organization not found');
    if (!reason.trim()) throw new Error('A mandatory rejection reason is required for compliance audit.');

    const nowIso = new Date().toISOString();
    const updatedOrg: Organization = {
      ...org,
      status: 'rejected',
      reviewedAt: nowIso,
      reviewedBy: reviewerName,
      rejectionReason: reason.trim(),
      auditTrail: [
        {
          id: `AUD-${Date.now()}`,
          timestamp: nowIso,
          action: 'APPLICATION_REJECTED',
          actor: reviewerName,
          details: `Application rejected. Compliance reason: ${reason.trim()}`,
        },
        ...org.auditTrail,
      ],
    };

    this.updateOrganization(updatedOrg);

    this.addNotification({
      title: 'Application Rejected',
      message: `Onboarding application for ${org.name} was rejected. Reason: ${reason}`,
      roleTarget: 'all',
      type: 'alert',
    });

    return updatedOrg;
  }

  public requestCorrections(orgId: string, notes: string, reviewerName: string): Organization {
    const org = this.getOrganizationById(orgId);
    if (!org) throw new Error('Organization not found');
    if (!notes.trim()) throw new Error('Correction notes specifying required amendments are required.');

    const nowIso = new Date().toISOString();
    const updatedOrg: Organization = {
      ...org,
      status: 'more_info_required',
      reviewedAt: nowIso,
      reviewedBy: reviewerName,
      correctionNotes: notes.trim(),
      auditTrail: [
        {
          id: `AUD-${Date.now()}`,
          timestamp: nowIso,
          action: 'CORRECTIONS_REQUESTED',
          actor: reviewerName,
          details: `Requested applicant corrections: ${notes.trim()}`,
        },
        ...org.auditTrail,
      ],
    };

    this.updateOrganization(updatedOrg);

    this.addNotification({
      title: 'Corrections Requested',
      message: `Admin requested updated documentation for ${org.name}: ${notes}`,
      roleTarget: 'all',
      type: 'warning',
    });

    return updatedOrg;
  }

  public suspendOrganization(orgId: string, reason: string, reviewerName: string): Organization {
    const org = this.getOrganizationById(orgId);
    if (!org) throw new Error('Organization not found');

    const nowIso = new Date().toISOString();
    const updatedOrg: Organization = {
      ...org,
      status: 'suspended',
      reviewedAt: nowIso,
      reviewedBy: reviewerName,
      suspensionReason: reason.trim() || 'Suspended by compliance authority pending inquiry.',
      auditTrail: [
        {
          id: `AUD-${Date.now()}`,
          timestamp: nowIso,
          action: 'ORGANIZATION_SUSPENDED',
          actor: reviewerName,
          details: `Operational access revoked. Suspension reason: ${reason}`,
        },
        ...org.auditTrail,
      ],
    };

    this.updateOrganization(updatedOrg);

    this.recordBlockchainTransaction({
      eventType: 'UPDATED',
      productId: org.id,
      fromAddress: generateWalletAddress(`ADMIN_${reviewerName}`),
      payloadSummary: `Suspended operational access for ${org.name} (${org.id}). Reason: ${reason}`,
      status: 'CONFIRMED',
    });

    this.addEvent({
      productId: org.id,
      organizationId: org.id,
      userId: DEFAULT_USERS[0].userId,
      eventType: 'UPDATED',
      title: `Organization Suspended: ${org.name}`,
      location: org.facilityLocation,
      recordedByName: reviewerName,
      recordedByRole: 'ADMIN',
      recordedByOrg: 'TraceChain Compliance & Verification Authority',
      description: `Administrative suspension executed. Operational supply chain access revoked. Cause: ${reason}`,
    });

    this.addNotification({
      title: 'Organization Suspended',
      message: `Operational access for ${org.name} was suspended by compliance admin.`,
      roleTarget: 'all',
      type: 'alert',
    });

    return updatedOrg;
  }

  public reinstateOrganization(orgId: string, reviewerName: string): Organization {
    const org = this.getOrganizationById(orgId);
    if (!org) throw new Error('Organization not found');

    const nowIso = new Date().toISOString();
    const updatedOrg: Organization = {
      ...org,
      status: 'approved',
      suspensionReason: undefined,
      reviewedAt: nowIso,
      reviewedBy: reviewerName,
      auditTrail: [
        {
          id: `AUD-${Date.now()}`,
          timestamp: nowIso,
          action: 'ORGANIZATION_REINSTATED',
          actor: reviewerName,
          details: 'Suspension lifted after compliance verification clearance.',
        },
        ...org.auditTrail,
      ],
    };

    this.updateOrganization(updatedOrg);
    return updatedOrg;
  }

  public submitApplicantResponse(
    orgId: string,
    updatedFields: Partial<Organization>,
    responseNotes: string,
    applicantName: string
  ): Organization {
    const org = this.getOrganizationById(orgId);
    if (!org) throw new Error('Organization not found');

    const nowIso = new Date().toISOString();
    const updatedOrg: Organization = {
      ...org,
      ...updatedFields,
      status: 'pending_review',
      auditTrail: [
        {
          id: `AUD-${Date.now()}`,
          timestamp: nowIso,
          action: 'APPLICANT_AMENDMENTS_SUBMITTED',
          actor: `${applicantName} (Applicant)`,
          details: `Applicant submitted requested amendments & re-applied for review. Remarks: ${responseNotes}`,
        },
        ...org.auditTrail,
      ],
    };

    this.updateOrganization(updatedOrg);

    this.addNotification({
      title: 'Applicant Responded to Corrections',
      message: `${org.name} uploaded requested credentials and resubmitted for admin review.`,
      roleTarget: 'ADMIN',
      type: 'info',
    });

    return updatedOrg;
  }

  public registerOrganizationApplication(data: {
    applicantName: string;
    email: string;
    phone: string;
    password?: string;
    organizationName: string;
    tradeName?: string;
    requestedRole: OrganizationRole;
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
  }): { organization: Organization; user: PortalUser } {
    const orgs = this.getOrganizations();
    const users = this.getRegisteredUsers();

    if (users.some((u) => u.email.toLowerCase() === data.email.toLowerCase().trim())) {
      throw new Error('An account with this email address already exists.');
    }

    const orgSeq = orgs.length + 1;
    const orgId = `TC-ORG-${String(orgSeq).padStart(3, '0')}`;
    const role = normalizeRole(data.requestedRole) as OrganizationRole;
    const nowIso = new Date().toISOString();

    const simulatedRegistry: SimulatedRegistryData = {};
    if (data.gstNumber) {
      simulatedRegistry.gstin = {
        legalName: data.organizationName.toUpperCase(),
        tradeName: data.tradeName || data.organizationName,
        gstinStatus: 'Active',
        taxpayerType: 'Regular',
        registrationDate: '10/01/2022',
        principalPlace: `${data.facilityLocation}, ${data.city}, ${data.state}`,
        jurisdiction: `${data.state} State Jurisdiction / Central Division`,
      };
    }
    if (data.cinNumber) {
      simulatedRegistry.mca = {
        cinNumber: data.cinNumber,
        companyName: data.organizationName.toUpperCase(),
        rocOffice: `RoC-${data.city}`,
        incorporationDate: '12/04/2021',
        companyClass: 'Private Limited by Shares',
        status: 'Active',
      };
    }
    if (role === 'CARRIER' && data.transportPermit) {
      simulatedRegistry.transport = {
        permitNumber: data.transportPermit,
        issuingAuthority: `State Transport Authority (${data.state})`,
        fleetCount: data.fleetDetails ? 20 : 12,
        permitValidity: '20/10/2030',
        vehicleCategory: 'Commercial Goods Carriage (Heavy/Reefer)',
      };
    }

    const newOrg: Organization = {
      id: orgId,
      name: data.organizationName.trim(),
      tradeName: data.tradeName?.trim() || undefined,
      role,
      status: 'pending_review',
      applicantName: data.applicantName.trim(),
      email: data.email.trim().toLowerCase(),
      phone: data.phone.trim(),
      emailVerified: true,
      phoneVerified: true,
      facilityLocation: data.facilityLocation.trim(),
      city: data.city.trim(),
      state: data.state.trim(),
      industrySector: data.industrySector,
      gstNumber: data.gstNumber?.trim().toUpperCase(),
      panNumber: data.panNumber?.trim().toUpperCase(),
      cinNumber: data.cinNumber?.trim().toUpperCase(),
      transportPermit: data.transportPermit?.trim(),
      fleetDetails: data.fleetDetails?.trim(),
      shopRegistration: data.shopRegistration?.trim(),
      tradeLicense: data.tradeLicense?.trim(),
      documents: data.documents,
      simulatedRegistry,
      submittedAt: nowIso,
      authorizedUserCount: 1,
      auditTrail: [
        {
          id: `AUD-${Date.now()}`,
          timestamp: nowIso,
          action: 'APPLICATION_SUBMITTED',
          actor: `${data.applicantName} (Applicant)`,
          details: `Application submitted for ${role} verification. Contains ${data.documents.length} supporting credentials.`,
        },
      ],
    };

    orgs.push(newOrg);
    this.saveOrganizations(orgs);

    const newUser: PortalUser = {
      userId: newUuid(),
      name: data.applicantName.trim(),
      email: data.email.trim().toLowerCase(),
      password: data.password || 'password123',
      role,
      organizationId: orgId,
      organization: data.organizationName.trim(),
      status: 'PENDING_REVIEW',
      approvalStatus: 'pending_review',
      gstNumber: data.gstNumber?.trim().toUpperCase(),
      phoneNumber: data.phone.trim(),
      facilityLocation: `${data.facilityLocation}, ${data.city}`,
      industrySector: data.industrySector,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    users.push(newUser);
    this.saveUsers(users);
    this.setCurrentUser(newUser);

    this.addNotification({
      title: 'New Organization Pending Review',
      message: `${newOrg.name} (${newOrg.role}) applied for TraceChain certified access.`,
      roleTarget: 'ADMIN',
      type: 'info',
    });

    this.notify();
    return { organization: newOrg, user: newUser };
  }

  // --- Registered Users & Session ---
  public getRegisteredUsers(): PortalUser[] {
    const raw = localStorage.getItem(STORAGE_KEYS.USERS);
    const orgs = this.getOrganizations();
    let list: Array<PortalUser & { id?: string }> = [];
    let changed = false;

    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          list = parsed;
        }
      } catch {
        list = [];
      }
    }

    if (list.length === 0) {
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(DEFAULT_USERS));
      return DEFAULT_USERS;
    }

    const defaultByEmail = new Map(DEFAULT_USERS.map((u) => [u.email.toLowerCase(), u]));
    const normalized: PortalUser[] = list.map((u) => {
      const emailKey = (u.email || '').trim().toLowerCase();
      const defMatch = defaultByEmail.get(emailKey);
      const nextRole = normalizeRole(u.role);
      const resolvedId = u.userId || (defMatch ? defMatch.userId : newUuid());

      if (!u.userId || u.role !== nextRole || !u.status || !u.updatedAt) {
        changed = true;
      }

      const org = u.organizationId ? orgs.find((o) => o.id === u.organizationId) : undefined;
      const approvalStatus =
        nextRole === 'ADMIN' || nextRole === 'CONSUMER'
          ? 'approved'
          : org
          ? org.status
          : u.approvalStatus || defMatch?.approvalStatus || 'approved';

      return {
        ...(defMatch || {}),
        ...u,
        userId: resolvedId,
        role: nextRole,
        organizationId: u.organizationId || defMatch?.organizationId || 'TC-ORG-CUSTOM',
        organization: org ? org.name : u.organization || defMatch?.organization || 'Independent Organization',
        approvalStatus,
        status: u.status || (approvalStatus === 'approved' ? 'ACTIVE' : approvalStatus.toUpperCase()),
        facilityLocation: u.facilityLocation || defMatch?.facilityLocation || 'Registered Facility',
        createdAt: u.createdAt || new Date().toISOString(),
        updatedAt: u.updatedAt || u.createdAt || new Date().toISOString(),
      };
    });

    const existingEmails = new Set(normalized.map((u) => u.email.trim().toLowerCase()));
    for (const defUser of DEFAULT_USERS) {
      if (!existingEmails.has(defUser.email.toLowerCase())) {
        normalized.push(defUser);
        changed = true;
      }
    }

    if (changed) {
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(normalized));
    }

    return normalized;
  }

  public saveUsers(users: PortalUser[]): void {
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
    this.notify();
  }

  public getCurrentUser(): PortalUser | null {
    const raw = localStorage.getItem(STORAGE_KEYS.CURRENT_USER);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as PortalUser & { id?: string };
      if (!parsed) return null;
      const role = normalizeRole(parsed.role);
      const users = this.getRegisteredUsers();
      const matched = users.find((u) => u.email.toLowerCase() === (parsed.email || '').toLowerCase());
      const userId = parsed.userId || matched?.userId || newUuid();
      let approvalStatus = parsed.approvalStatus;
      if (role === 'ADMIN' || role === 'CONSUMER') {
        approvalStatus = 'approved';
      } else if (parsed.organizationId) {
        const org = this.getOrganizationById(parsed.organizationId);
        approvalStatus = org ? org.status : approvalStatus || 'approved';
      } else if (!approvalStatus) {
        approvalStatus = 'approved';
      }
      const normalized: PortalUser = {
        ...parsed,
        userId,
        role,
        approvalStatus,
        status: parsed.status || (approvalStatus === 'approved' ? 'ACTIVE' : approvalStatus.toUpperCase()),
        updatedAt: parsed.updatedAt || parsed.createdAt || new Date().toISOString(),
      };
      return normalized;
    } catch {
      return null;
    }
  }

  public setCurrentUser(user: PortalUser | null): void {
    if (user) {
      const normalized: PortalUser = {
        ...user,
        role: normalizeRole(user.role),
        userId: user.userId || newUuid(),
      };
      localStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(normalized));
    } else {
      localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
    }
    this.notify();
  }

  // --- Block Height ---
  public getLatestBlockNumber(): number {
    const raw = localStorage.getItem(STORAGE_KEYS.LATEST_BLOCK);
    return raw ? parseInt(raw, 10) : 489210;
  }

  private incrementBlockNumber(): number {
    const next = this.getLatestBlockNumber() + 1;
    localStorage.setItem(STORAGE_KEYS.LATEST_BLOCK, next.toString());
    return next;
  }

  // --- QR Codes ---
  public getQrCodes(): QrCode[] {
    const raw = localStorage.getItem(STORAGE_KEYS.QR_CODES);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  public saveQrCodes(codes: QrCode[]): void {
    localStorage.setItem(STORAGE_KEYS.QR_CODES, JSON.stringify(codes));
    this.notify();
  }

  public getQrCodeByProductId(productId: string): QrCode | null {
    return this.getQrCodes().find((q) => q.productId === productId) || null;
  }

  public resolveQrCode(codeData: string): string {
    const token = extractQrCodeData(codeData);
    if (!token) {
      throw new Error('QR payload is empty or invalid.');
    }

    const qrCodes = this.getQrCodes();
    const matchedQr = qrCodes.find(
      (q) =>
        q.productId.toLowerCase() === token.toLowerCase() ||
        q.codeData.toLowerCase() === token.toLowerCase() ||
        q.redirectUrl.toLowerCase() === codeData.trim().toLowerCase()
    );

    if (matchedQr) {
      const updated = qrCodes.map((q) =>
        q.qrCodeId === matchedQr.qrCodeId
          ? {
              ...q,
              lastScannedAt: new Date().toISOString(),
              scanCount: (q.scanCount || 0) + 1,
            }
          : q
      );
      this.saveQrCodes(updated);
      return matchedQr.productId;
    }

    const products = this.getProducts();
    const matchedProd = products.find(
      (p) =>
        p.productId.toLowerCase() === token.toLowerCase() ||
        p.productId.slice(0, 8).toLowerCase() === token.toLowerCase() ||
        (p.sku && p.sku.toLowerCase() === token.toLowerCase()) ||
        p.manufacturingDetails?.batchNumber?.toLowerCase() === token.toLowerCase()
    );

    if (!matchedProd) {
      throw new Error(`No batch found matching QR token "${token}".`);
    }
    return matchedProd.productId;
  }

  // --- Products ---
  public getProducts(): PortalProduct[] {
    const raw = localStorage.getItem(STORAGE_KEYS.PRODUCTS);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw) as Array<
        PortalProduct & {
          id?: string;
          initialQuantity?: number;
          unitPrice?: number;
          currentStatus?: string;
        }
      >;
      if (!Array.isArray(parsed)) return [];
      let changed = false;
      const mapped = parsed.map((p) => {
        const productId = p.productId || p.id || newUuid();
        const quantityOriginal =
          typeof p.quantityOriginal === 'number'
            ? p.quantityOriginal
            : typeof p.initialQuantity === 'number'
            ? p.initialQuantity
            : 100;
        const status = normalizeProductStatus(p.status || p.currentStatus);
        const soldQuantity =
          typeof p.soldQuantity === 'number'
            ? p.soldQuantity
            : status === 'SOLD'
            ? quantityOriginal
            : 0;
        const wastedQuantity = typeof p.wastedQuantity === 'number' ? p.wastedQuantity : 0;
        const currentQuantity =
          typeof p.currentQuantity === 'number'
            ? p.currentQuantity
            : Math.max(0, quantityOriginal - soldQuantity - wastedQuantity);
        const basePrice =
          typeof p.basePrice === 'number'
            ? p.basePrice
            : typeof p.unitPrice === 'number'
            ? p.unitPrice
            : 25;
        const redirectUrl = p.redirectUrl || buildBatchRedirectUrl(productId);
        if (!p.productId || !p.status || typeof p.quantityOriginal !== 'number') {
          changed = true;
        }
        return {
          ...p,
          productId,
          name: p.name,
          description: p.description,
          category: p.category || 'General',
          sku: p.sku,
          manufacturingDate: p.manufacturingDate,
          expiryDate: p.expiryDate || p.manufacturingDate,
          quantityOriginal,
          currentQuantity,
          soldQuantity,
          wastedQuantity,
          basePrice,
          unit: p.unit || 'units',
          status,
          createdBy: p.createdBy || DEFAULT_USERS[1].userId,
          currentOwnerId: p.currentOwnerId || p.createdBy || DEFAULT_USERS[1].userId,
          createdAt: p.createdAt || new Date().toISOString(),
          updatedAt: p.updatedAt || p.createdAt || new Date().toISOString(),
          redirectUrl,
          txStatus: normalizeTxStatus(p.txStatus),
          currentHolderRole: normalizeRole(p.currentHolderRole),
          quantityHistory: (p.quantityHistory || []).map((q) => ({
            ...q,
            recordedByRole: normalizeRole(q.recordedByRole),
          })),
          telemetryLogs: (p.telemetryLogs || []).map((t) => ({
            ...t,
            recordedByRole: normalizeRole(t.recordedByRole),
          })),
        } as PortalProduct;
      });
      if (changed) {
        localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(mapped));
      }
      return mapped;
    } catch {
      return [];
    }
  }

  public getProductById(productId: string): PortalProduct | undefined {
    return this.getProducts().find((p) => p.productId === productId);
  }

  public saveProducts(products: PortalProduct[]): void {
    localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(products));
    this.notify();
  }

  public async registerBatchMock(
    input: RegisterBatchInput,
    options?: {
      forcedProductId?: string;
      user?: PortalUser;
      sku?: string;
      ingredients?: string[];
      nutritionalInfo?: PortalProduct['nutritionalInfo'];
      packingDetails?: PortalProduct['packingDetails'];
      manufacturingDetails?: PortalProduct['manufacturingDetails'];
      additionalInfo?: string;
    }
  ): Promise<{ product: PortalProduct; response: RegisterBatchResponse }> {
    const validationError = validateBatchRegistration(input);
    if (validationError) {
      throw new Error(validationError);
    }

    const activeUser = options?.user || this.getCurrentUser();
    if (!activeUser) {
      throw new Error('Authentication required to register a batch.');
    }

    const productId = options?.forcedProductId || newUuid();
    const redirectUrl = buildBatchRedirectUrl(productId);
    const qrDataUrl = await generateQrDataUrl(redirectUrl);
    const nowIso = new Date().toISOString();

    const qrCodeRecord: QrCode = {
      qrCodeId: newUuid(),
      productId,
      codeData: productId,
      redirectUrl,
      qrType: 'STATIC',
      generatedAt: nowIso,
      isActive: true,
      scanCount: 0,
    };
    this.saveQrCodes([qrCodeRecord, ...this.getQrCodes().filter((q) => q.productId !== productId)]);

    const manufacturingDetails = options?.manufacturingDetails || {
      date: input.manufacturingDate || nowIso.slice(0, 10),
      time: new Date().toTimeString().slice(0, 5),
      location: activeUser.facilityLocation || 'Registered Manufacturing Facility',
      facilityName: activeUser.organization || 'Certified Manufacturing Facility',
      batchNumber: `BATCH-${productId.slice(0, 8).toUpperCase()}`,
      ambientTemperature: '21°C',
      humidity: '42%',
      qualityControlOfficer: activeUser.name,
      notes: 'Verified manufacturer batch release.',
    };

    const packingDetails = options?.packingDetails || {
      packingDate: input.manufacturingDate || nowIso.slice(0, 10),
      packagingType: 'Tamper-Evident Sealed Batch Unit',
      packingLocation: manufacturingDetails.location,
    };

    const tx = this.recordBlockchainTransaction({
      eventType: 'MANUFACTURED',
      productId,
      fromAddress: generateWalletAddress(activeUser.userId),
      payloadSummary: `Genesis Registration: ${input.name} (Batch: ${manufacturingDetails.batchNumber}, Qty: ${input.quantity} ${input.unit}) by ${activeUser.organization || activeUser.name}`,
      status: 'CONFIRMED',
    });

    const parsedTemp = manufacturingDetails.ambientTemperature
      ? parseFloat(manufacturingDetails.ambientTemperature)
      : undefined;
    const parsedHumidity = manufacturingDetails.humidity
      ? parseFloat(manufacturingDetails.humidity)
      : undefined;

    const newProduct: PortalProduct = {
      productId,
      name: input.name.trim(),
      description: input.description?.trim(),
      category: input.category,
      sku: options?.sku || `SKU-${productId.slice(0, 8).toUpperCase()}`,
      manufacturingDate: input.manufacturingDate,
      expiryDate: input.expiryDate,
      quantityOriginal: input.quantity,
      basePrice: input.basePrice,
      unit: input.unit || 'units',
      status: 'REGISTERED',
      createdBy: activeUser.userId,
      currentOwnerId: activeUser.userId,
      createdAt: nowIso,
      updatedAt: nowIso,
      ingredients: options?.ingredients && options.ingredients.length > 0 ? options.ingredients : ['Verified Batch Component'],
      nutritionalInfo: options?.nutritionalInfo,
      manufacturingDetails,
      packingDetails,
      currentQuantity: input.quantity,
      soldQuantity: 0,
      wastedQuantity: 0,
      quantityHistory: [
        {
          id: newUuid(),
          timestamp: nowIso,
          changeType: 'initial_registration',
          delta: input.quantity,
          quantityBefore: 0,
          quantityAfter: input.quantity,
          reason: `Genesis batch registered & packed (${input.quantity} ${input.unit})`,
          location: manufacturingDetails.location,
          recordedByOrg: activeUser.organization || 'Manufacturer',
          recordedByRole: activeUser.role,
          txHash: tx.txId,
        },
      ],
      telemetryLogs: [
        {
          id: newUuid(),
          timestamp: nowIso,
          location: manufacturingDetails.location,
          temperatureCelsius: Number.isFinite(parsedTemp) ? parsedTemp : undefined,
          humidityPercent: Number.isFinite(parsedHumidity) ? parsedHumidity : undefined,
          storageZone: manufacturingDetails.facilityName,
          recordedByOrg: activeUser.organization || 'Manufacturer',
          recordedByRole: activeUser.role,
          notes: `Manufacturing & packing environment logged (${packingDetails.packagingType})`,
        },
      ],
      additionalInfo: options?.additionalInfo,
      qrCodeDataUrl: qrDataUrl,
      redirectUrl,
      txStatus: tx.status,
      txId: tx.txId,
      currentHolderRole: activeUser.role,
      currentHolderOrg: activeUser.organization || activeUser.name,
    };

    const existing = this.getProducts().filter((p) => p.productId !== productId);
    this.saveProducts([newProduct, ...existing]);

    const event = this.addEvent({
      productId,
      userId: activeUser.userId,
      eventType: 'MANUFACTURED',
      title: `Batch Registered: ${newProduct.name}`,
      location: manufacturingDetails.location,
      temperature: Number.isFinite(parsedTemp) ? parsedTemp : undefined,
      humidity: Number.isFinite(parsedHumidity) ? parsedHumidity : undefined,
      quantity: input.quantity,
      recordedByName: activeUser.name,
      recordedByRole: activeUser.role,
      recordedByOrg: activeUser.organization || activeUser.name,
      description: `Genesis product & batch registration completed. Batch: ${manufacturingDetails.batchNumber}. Quantity: ${input.quantity} ${input.unit}. Expiry: ${input.expiryDate}.`,
      txHash: tx.txId,
    });

    this.linkTransactionEvent(tx.transactionId, event.eventId);

    this.addNotification({
      title: 'Batch Registered On-Chain',
      message: `${newProduct.name} [${productId.slice(0, 8)}] (${input.quantity} ${input.unit}) registered with verifiable QR code.`,
      roleTarget: 'all',
      productId,
      txHash: tx.txId,
      type: 'success',
    });

    return {
      product: newProduct,
      response: {
        productId,
        redirectUrl,
        qrDataUrl,
        txStatus: tx.status,
        txId: tx.txId || '',
      },
    };
  }

  public enrichBatchMetadata(
    productId: string,
    extra: {
      sku?: string;
      ingredients?: string[];
      nutritionalInfo?: PortalProduct['nutritionalInfo'];
      packingDetails?: PortalProduct['packingDetails'];
      manufacturingDetails?: Partial<PortalProduct['manufacturingDetails']>;
      additionalInfo?: string;
    }
  ): void {
    const products = this.getProducts();
    const target = products.find((p) => p.productId === productId);
    if (!target) return;

    const updated: PortalProduct = {
      ...target,
      sku: extra.sku?.trim() || target.sku,
      ingredients:
        extra.ingredients && extra.ingredients.length > 0 ? extra.ingredients : target.ingredients,
      nutritionalInfo: extra.nutritionalInfo || target.nutritionalInfo,
      packingDetails: extra.packingDetails || target.packingDetails,
      manufacturingDetails: {
        ...target.manufacturingDetails,
        ...(extra.manufacturingDetails || {}),
      },
      additionalInfo: extra.additionalInfo?.trim() || target.additionalInfo,
    };

    this.saveProducts(products.map((p) => (p.productId === productId ? updated : p)));
  }

  public getBatchDetailsMock(productId: string): BatchDetailsResponse {
    const product = this.getProductById(productId);
    if (!product) {
      throw new Error(`Batch "${productId}" was not found.`);
    }
    const qrCode = this.getQrCodeByProductId(productId);
    const events = this.getEvents().filter((e) => e.productId === productId);
    const transactions = this.getTransactions().filter((t) => t.productId === productId);
    return {
      product,
      qrCode,
      events,
      transactions,
    };
  }

  public recordEventMock(
    productId: string,
    input: RecordEventInput,
    userOverride?: PortalUser
  ): RecordEventResponse {
    const validationErr = validateRecordEventInput(input);
    if (validationErr) {
      throw new Error(validationErr);
    }

    const activeUser = userOverride || this.getCurrentUser();
    if (!activeUser) {
      throw new Error('Authentication required to record a supply-chain event.');
    }

    const product = this.getProductById(productId);
    if (!product) {
      throw new Error(`Batch "${productId}" not found.`);
    }

    const nowIso = new Date().toISOString();
    const location = input.location?.trim() || activeUser.facilityLocation || product.currentHolderOrg;

    // Derive status / inventory changes cleanly from canonical eventType
    let nextStatus: ProductStatus = product.status;
    let nextHolderOrg = product.currentHolderOrg;
    let nextHolderRole = product.currentHolderRole;
    let nextOwnerId = product.currentOwnerId;

    switch (input.eventType) {
      case 'SHIPPED':
        nextStatus = 'IN_TRANSIT';
        break;
      case 'RECEIVED':
        nextStatus = activeUser.role === 'RETAILER' ? 'AT_RETAILER' : 'IN_STORAGE';
        nextHolderOrg = activeUser.organization || activeUser.name;
        nextHolderRole = activeUser.role;
        nextOwnerId = activeUser.userId;
        break;
      case 'DELIVERED':
        nextStatus = 'AT_RETAILER';
        break;
      case 'OWNERSHIP_TRANSFER':
        nextHolderOrg = activeUser.organization || activeUser.name;
        nextHolderRole = activeUser.role;
        nextOwnerId = activeUser.userId;
        break;
      case 'SOLD':
        nextStatus = 'SOLD';
        break;
      case 'EXPIRED':
        nextStatus = 'EXPIRED';
        break;
      case 'WASTED': {
        const deduct = Math.min(product.currentQuantity, Math.max(0, input.quantity || 0));
        if (deduct > 0) {
          const before = product.currentQuantity;
          product.currentQuantity = Math.max(0, before - deduct);
          product.wastedQuantity = (product.wastedQuantity || 0) + deduct;
          product.quantityHistory = [
            {
              id: newUuid(),
              timestamp: nowIso,
              changeType: 'wastage',
              delta: -deduct,
              quantityBefore: before,
              quantityAfter: product.currentQuantity,
              reason: input.description || 'Wastage event recorded',
              location,
              recordedByOrg: activeUser.organization || activeUser.name,
              recordedByRole: activeUser.role,
            },
            ...(product.quantityHistory || []),
          ];
        }
        if (product.currentQuantity === 0) {
          nextStatus = 'WASTED';
        }
        break;
      }
      case 'RECALLED':
        nextStatus = 'RECALLED';
        break;
      default:
        break;
    }

    if (typeof input.temperature === 'number' || typeof input.humidity === 'number' || input.location) {
      product.telemetryLogs = [
        {
          id: newUuid(),
          timestamp: nowIso,
          location,
          temperatureCelsius: input.temperature,
          humidityPercent: input.humidity,
          recordedByOrg: activeUser.organization || activeUser.name,
          recordedByRole: activeUser.role,
          notes: input.description || `Event ${input.eventType} recorded`,
        },
        ...(product.telemetryLogs || []),
      ];
    }

    product.status = nextStatus;
    product.currentHolderOrg = nextHolderOrg;
    product.currentHolderRole = nextHolderRole;
    product.currentOwnerId = nextOwnerId;
    product.updatedAt = nowIso;

    this.saveProducts(this.getProducts().map((p) => (p.productId === product.productId ? product : p)));

    const tx = this.recordBlockchainTransaction({
      eventType: input.eventType,
      productId: product.productId,
      fromAddress: generateWalletAddress(activeUser.userId),
      payloadSummary: `${input.eventType} at ${location}${typeof input.temperature === 'number' ? ` (${input.temperature}°C)` : ''}${input.description ? ` — ${input.description}` : ''}`,
      status: 'CONFIRMED',
    });

    const event = this.addEvent({
      productId: product.productId,
      userId: activeUser.userId,
      eventType: input.eventType,
      title: `${input.eventType.replace(/_/g, ' ')}: ${product.name}`,
      location,
      temperature: input.temperature,
      humidity: input.humidity,
      quantity: input.quantity,
      recordedByName: activeUser.name,
      recordedByRole: activeUser.role,
      recordedByOrg: activeUser.organization || activeUser.name,
      description: input.description || `Supply-chain event ${input.eventType} recorded at ${location}.`,
      txHash: tx.txId,
    });

    this.linkTransactionEvent(tx.transactionId, event.eventId);

    this.addNotification({
      title: `Supply-Chain Event: ${input.eventType}`,
      message: `${activeUser.organization || activeUser.name} logged ${input.eventType} for ${product.name} at ${location}.`,
      roleTarget: 'all',
      productId: product.productId,
      txHash: tx.txId,
      type: 'info',
    });

    return {
      eventId: event.eventId,
      transactionId: tx.transactionId,
      txId: tx.txId || '',
      blockHash: tx.blockHash || '',
    };
  }

  public recordQuantityChange(params: {
    productId: string;
    changeType: 'wastage' | 'damage' | 'expiry_writeoff' | 'adjustment';
    quantityDelta: number;
    reason: string;
    location: string;
    user: PortalUser;
  }): PortalProduct {
    const product = this.getProductById(params.productId);
    if (!product) throw new Error('Product batch not found');

    const before = product.currentQuantity;
    let signedDelta = params.quantityDelta;
    if (params.changeType === 'wastage' || params.changeType === 'damage' || params.changeType === 'expiry_writeoff') {
      signedDelta = -Math.abs(params.quantityDelta);
    }

    const after = Math.max(0, before + signedDelta);
    const actualDelta = after - before;

    if (params.changeType !== 'adjustment' && actualDelta < 0) {
      product.wastedQuantity = (product.wastedQuantity || 0) + Math.abs(actualDelta);
    }
    product.currentQuantity = after;
    if (params.changeType === 'expiry_writeoff' && after === 0) {
      product.status = 'EXPIRED';
    } else if (params.changeType !== 'adjustment' && after === 0) {
      product.status = 'WASTED';
    }
    product.updatedAt = new Date().toISOString();

    const isWastage = params.changeType === 'wastage' || params.changeType === 'damage' || params.changeType === 'expiry_writeoff';
    const eventType: EventTypeName =
      params.changeType === 'expiry_writeoff' ? 'EXPIRED' : isWastage ? 'WASTED' : 'UPDATED';

    const tx = this.recordBlockchainTransaction({
      eventType,
      productId: product.productId,
      fromAddress: generateWalletAddress(params.user.userId),
      payloadSummary: `${isWastage ? 'Wastage/Loss' : 'Inventory Adjustment'}: ${actualDelta > 0 ? `+${actualDelta}` : actualDelta} ${product.unit} (${before} -> ${after}) — ${params.reason}`,
      status: 'CONFIRMED',
    });

    const record: QuantityChangeRecord = {
      id: newUuid(),
      timestamp: new Date().toISOString(),
      changeType: params.changeType,
      delta: actualDelta,
      quantityBefore: before,
      quantityAfter: after,
      reason: params.reason,
      location: params.location,
      recordedByOrg: params.user.organization || params.user.name,
      recordedByRole: params.user.role,
      txHash: tx.txId,
    };

    product.quantityHistory = [record, ...(product.quantityHistory || [])];
    this.saveProducts(this.getProducts().map((p) => (p.productId === product.productId ? product : p)));

    const event = this.addEvent({
      productId: product.productId,
      userId: params.user.userId,
      eventType,
      title: isWastage
        ? `Batch Wastage Logged (${Math.abs(actualDelta)} ${product.unit})`
        : `Batch Quantity Adjusted (${actualDelta >= 0 ? `+${actualDelta}` : actualDelta} ${product.unit})`,
      location: params.location,
      quantity: Math.abs(actualDelta),
      recordedByName: params.user.name,
      recordedByRole: params.user.role,
      recordedByOrg: params.user.organization || params.user.name,
      description: `Quantity changed from ${before} ${product.unit} to ${after} ${product.unit}. Type: ${params.changeType.replace(/_/g, ' ')}. Reason: ${params.reason}.`,
      metadata: { changeType: params.changeType, before, after, delta: actualDelta },
      txHash: tx.txId,
    });
    this.linkTransactionEvent(tx.transactionId, event.eventId);

    return product;
  }

  // --- Shipments ---
  public getShipments(): Shipment[] {
    const raw = localStorage.getItem(STORAGE_KEYS.SHIPMENTS);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw) as Shipment[];
      if (!Array.isArray(parsed)) return [];
      return parsed.map((s) => ({
        ...s,
        senderRole: normalizeRole(s.senderRole),
        receiverRole: normalizeRole(s.receiverRole),
      }));
    } catch {
      return [];
    }
  }

  public getShipmentById(id: string): Shipment | undefined {
    return this.getShipments().find((s) => s.id === id);
  }

  public saveShipments(shipments: Shipment[]): void {
    localStorage.setItem(STORAGE_KEYS.SHIPMENTS, JSON.stringify(shipments));
    this.notify();
  }

  public initiateDispatch(params: {
    productId: string;
    destinationSupplierOrg: string;
    dispatchLocation: string;
    destinationLocation: string;
    quantity?: number;
    temperatureCelsius?: number;
    notes?: string;
    user: PortalUser;
  }): Shipment {
    const product = this.getProductById(params.productId);
    if (!product) throw new Error('Product not found');

    const dispatchQty =
      params.quantity && params.quantity > 0
        ? Math.min(params.quantity, product.currentQuantity)
        : product.currentQuantity;

    const shipments = this.getShipments();
    const shipId = `TC-SHIP-${Math.floor(10000 + Math.random() * 90000)}`;
    const nowIso = new Date().toISOString();

    const newShipment: Shipment = {
      id: shipId,
      productId: product.productId,
      productName: product.name,
      quantity: dispatchQty,
      unit: product.unit,
      senderRole: params.user.role,
      senderOrg: params.user.organization || params.user.name,
      senderName: params.user.name,
      receiverRole: 'SUPPLIER',
      receiverOrg: params.destinationSupplierOrg,
      dispatchDate: nowIso,
      dispatchLocation: params.dispatchLocation,
      destinationLocation: params.destinationLocation,
      status: 'dispatched',
      temperatureCelsius: params.temperatureCelsius,
      notes: params.notes,
      currentLocation: params.dispatchLocation,
      updatedAt: nowIso,
    };

    shipments.unshift(newShipment);
    this.saveShipments(shipments);

    product.status = 'IN_TRANSIT';
    product.updatedAt = nowIso;
    if (typeof params.temperatureCelsius === 'number') {
      product.telemetryLogs = [
        {
          id: newUuid(),
          timestamp: nowIso,
          location: params.dispatchLocation,
          temperatureCelsius: params.temperatureCelsius,
          transportMode: 'Outbound Dispatch Dock',
          recordedByOrg: params.user.organization || params.user.name,
          recordedByRole: params.user.role,
          notes: `Dispatched ${dispatchQty} ${product.unit} to ${params.destinationSupplierOrg}`,
        },
        ...(product.telemetryLogs || []),
      ];
    }
    this.saveProducts(this.getProducts().map((p) => (p.productId === product.productId ? product : p)));

    const tx = this.recordBlockchainTransaction({
      eventType: 'SHIPPED',
      productId: product.productId,
      fromAddress: generateWalletAddress(params.user.userId),
      payloadSummary: `Dispatch (${dispatchQty} ${product.unit}) from ${params.user.organization} to ${params.destinationSupplierOrg}`,
      status: 'CONFIRMED',
    });

    const event = this.addEvent({
      productId: product.productId,
      shipmentId: shipId,
      userId: params.user.userId,
      eventType: 'SHIPPED',
      title: `Dispatched to Supplier (${dispatchQty} ${product.unit})`,
      location: params.dispatchLocation,
      temperature: params.temperatureCelsius,
      quantity: dispatchQty,
      recordedByName: params.user.name,
      recordedByRole: params.user.role,
      recordedByOrg: params.user.organization || params.user.name,
      description: `Cargo (${dispatchQty} ${product.unit}) handed over to outbound facility dispatch. Target recipient: ${params.destinationSupplierOrg}. Destination: ${params.destinationLocation}. Notes: ${params.notes || 'None'}.`,
      txHash: tx.txId,
    });
    this.linkTransactionEvent(tx.transactionId, event.eventId);

    this.addNotification({
      title: 'Incoming Product Dispatch',
      message: `${params.user.organization} dispatched ${product.name} (${dispatchQty} ${product.unit}) to ${params.destinationSupplierOrg}.`,
      roleTarget: 'SUPPLIER',
      productId: product.productId,
      txHash: tx.txId,
      type: 'info',
    });

    return newShipment;
  }

  public confirmSupplierReceipt(params: {
    shipmentId: string;
    receiptLocation: string;
    recordedConditions?: string;
    temperatureCelsius?: number;
    storageZone?: string;
    receivedQuantity?: number;
    damagedQuantity?: number;
    remarks?: string;
    user: PortalUser;
  }): Shipment {
    const shipment = this.getShipmentById(params.shipmentId);
    if (!shipment) throw new Error('Shipment not found');

    const product = this.getProductById(shipment.productId);
    if (!product) throw new Error('Associated product not found');

    const previousOwner = product.currentHolderOrg;
    const damagedQty = Math.max(0, Number(params.damagedQuantity) || 0);
    const nowIso = new Date().toISOString();

    shipment.status = 'received_by_supplier';
    shipment.currentLocation = params.receiptLocation;
    shipment.transportConditions = params.recordedConditions;
    if (typeof params.temperatureCelsius === 'number') shipment.temperatureCelsius = params.temperatureCelsius;
    if (params.storageZone) shipment.storageZone = params.storageZone;
    shipment.notes = params.remarks;
    shipment.updatedAt = nowIso;
    this.saveShipments(this.getShipments().map((s) => (s.id === shipment.id ? shipment : s)));

    if (damagedQty > 0) {
      const before = product.currentQuantity;
      const after = Math.max(0, before - damagedQty);
      product.currentQuantity = after;
      product.wastedQuantity = (product.wastedQuantity || 0) + (before - after);
      product.quantityHistory = [
        {
          id: newUuid(),
          timestamp: nowIso,
          changeType: 'damage',
          delta: -(before - after),
          quantityBefore: before,
          quantityAfter: after,
          reason: `Supplier intake inspection damage (${damagedQty} ${product.unit})`,
          location: params.receiptLocation,
          recordedByOrg: params.user.organization || params.user.name,
          recordedByRole: params.user.role,
        },
        ...(product.quantityHistory || []),
      ];
    }

    product.telemetryLogs = [
      {
        id: newUuid(),
        timestamp: nowIso,
        location: params.receiptLocation,
        temperatureCelsius: params.temperatureCelsius,
        storageZone: params.storageZone || 'Supplier Receiving Bay',
        recordedByOrg: params.user.organization || params.user.name,
        recordedByRole: params.user.role,
        notes: params.recordedConditions || params.remarks,
      },
      ...(product.telemetryLogs || []),
    ];

    product.status = 'IN_STORAGE';
    product.currentHolderRole = params.user.role;
    product.currentHolderOrg = params.user.organization || params.user.name;
    product.currentOwnerId = params.user.userId;
    product.updatedAt = nowIso;
    this.saveProducts(this.getProducts().map((p) => (p.productId === product.productId ? product : p)));

    const tx = this.recordBlockchainTransaction({
      eventType: 'RECEIVED',
      productId: product.productId,
      fromAddress: generateWalletAddress(params.user.userId),
      payloadSummary: `Ownership transferred from ${previousOwner} to ${params.user.organization} at ${params.receiptLocation}${damagedQty > 0 ? ` (Damaged: ${damagedQty} ${product.unit})` : ''}`,
      status: 'CONFIRMED',
    });

    const event = this.addEvent({
      productId: product.productId,
      shipmentId: shipment.id,
      userId: params.user.userId,
      eventType: 'RECEIVED',
      title: 'Supplier Receipt & Ownership Transfer Confirmed',
      location: params.receiptLocation,
      temperature: params.temperatureCelsius,
      quantity: product.currentQuantity,
      recordedByName: params.user.name,
      recordedByRole: params.user.role,
      recordedByOrg: params.user.organization || params.user.name,
      description: `Ownership transferred: ${previousOwner} -> ${params.user.organization}. Storage zone: ${params.storageZone || 'Receiving Warehouse'}. Conditions: ${params.recordedConditions || 'Normal'}${typeof params.temperatureCelsius === 'number' ? ` (${params.temperatureCelsius}°C)` : ''}.${damagedQty > 0 ? ` Intake wastage/damage logged: ${damagedQty} ${product.unit}.` : ''} Remarks: ${params.remarks || 'Accepted without discrepancy'}.`,
      txHash: tx.txId,
    });
    this.linkTransactionEvent(tx.transactionId, event.eventId);

    this.addNotification({
      title: 'Supplier Receipt Confirmed',
      message: `${params.user.organization} verified inbound receipt of ${product.name}.`,
      roleTarget: 'all',
      productId: product.productId,
      txHash: tx.txId,
      type: 'success',
    });

    return shipment;
  }

  public handoverToCarrier(params: {
    shipmentId: string;
    carrierOrg: string;
    carrierId?: string;
    pickupLocation: string;
    destinationLocation: string;
    transportDetails?: string;
    vehicleId?: string;
    user: PortalUser;
  }): Shipment {
    const shipment = this.getShipmentById(params.shipmentId);
    if (!shipment) throw new Error('Shipment not found');

    const product = this.getProductById(shipment.productId);
    if (!product) throw new Error('Associated product not found');

    const nowIso = new Date().toISOString();
    shipment.status = 'assigned_to_carrier';
    shipment.carrierOrg = params.carrierOrg;
    shipment.carrierId = params.carrierId;
    shipment.pickupLocation = params.pickupLocation;
    shipment.destinationLocation = params.destinationLocation;
    shipment.transportConditions = params.transportDetails;
    if (params.vehicleId) shipment.vehicleId = params.vehicleId;
    shipment.updatedAt = nowIso;
    this.saveShipments(this.getShipments().map((s) => (s.id === shipment.id ? shipment : s)));

    product.status = 'IN_TRANSIT';
    product.updatedAt = nowIso;
    this.saveProducts(this.getProducts().map((p) => (p.productId === product.productId ? product : p)));

    const tx = this.recordBlockchainTransaction({
      eventType: 'OWNERSHIP_TRANSFER',
      productId: product.productId,
      fromAddress: generateWalletAddress(params.user.userId),
      payloadSummary: `Carrier assignment to ${params.carrierOrg} for transit to ${params.destinationLocation}`,
      status: 'CONFIRMED',
    });

    const event = this.addEvent({
      productId: product.productId,
      shipmentId: shipment.id,
      userId: params.user.userId,
      eventType: 'OWNERSHIP_TRANSFER',
      title: 'Assigned to Freight Carrier',
      location: params.pickupLocation,
      recordedByName: params.user.name,
      recordedByRole: params.user.role,
      recordedByOrg: params.user.organization || params.user.name,
      description: `Consignment staged for carrier pickup. Designated carrier: ${params.carrierOrg}. Transport guidelines: ${params.transportDetails || 'Standard handling'}.`,
      txHash: tx.txId,
    });
    this.linkTransactionEvent(tx.transactionId, event.eventId);

    this.addNotification({
      title: 'Freight Assignment Created',
      message: `Shipment ${shipment.id} assigned to carrier ${params.carrierOrg} for pickup.`,
      roleTarget: 'CARRIER',
      productId: product.productId,
      txHash: tx.txId,
      type: 'info',
    });

    return shipment;
  }

  public confirmCarrierPickup(params: {
    shipmentId: string;
    pickupLocation: string;
    temperatureCelsius?: number;
    vehicleId?: string;
    remarks?: string;
    user: PortalUser;
  }): Shipment {
    const shipment = this.getShipmentById(params.shipmentId);
    if (!shipment) throw new Error('Shipment not found');

    const product = this.getProductById(shipment.productId);
    if (!product) throw new Error('Product not found');

    const previousOwner = product.currentHolderOrg;
    const nowIso = new Date().toISOString();

    shipment.status = 'picked_up';
    shipment.carrierOrg = params.user.organization || params.user.name;
    shipment.carrierId = params.user.userId;
    shipment.currentLocation = params.pickupLocation;
    if (typeof params.temperatureCelsius === 'number') shipment.temperatureCelsius = params.temperatureCelsius;
    if (params.vehicleId) shipment.vehicleId = params.vehicleId;
    shipment.updatedAt = nowIso;
    this.saveShipments(this.getShipments().map((s) => (s.id === shipment.id ? shipment : s)));

    product.telemetryLogs = [
      {
        id: newUuid(),
        timestamp: nowIso,
        location: params.pickupLocation,
        temperatureCelsius: params.temperatureCelsius,
        transportMode: 'Freight Carrier Pickup',
        vehicleId: params.vehicleId || shipment.vehicleId,
        recordedByOrg: params.user.organization || params.user.name,
        recordedByRole: params.user.role,
        notes: params.remarks || 'Cargo loaded & sealed',
      },
      ...(product.telemetryLogs || []),
    ];

    product.status = 'IN_TRANSIT';
    product.currentHolderRole = params.user.role;
    product.currentHolderOrg = params.user.organization || params.user.name;
    product.currentOwnerId = params.user.userId;
    product.updatedAt = nowIso;
    this.saveProducts(this.getProducts().map((p) => (p.productId === product.productId ? product : p)));

    const tx = this.recordBlockchainTransaction({
      eventType: 'SHIPPED',
      productId: product.productId,
      fromAddress: generateWalletAddress(params.user.userId),
      payloadSummary: `Carrier custody accepted (${previousOwner} -> ${params.user.organization}) at ${params.pickupLocation}`,
      status: 'CONFIRMED',
    });

    const event = this.addEvent({
      productId: product.productId,
      shipmentId: shipment.id,
      userId: params.user.userId,
      eventType: 'SHIPPED',
      title: 'Carrier Pickup & Custody Transfer Confirmed',
      location: params.pickupLocation,
      temperature: params.temperatureCelsius,
      recordedByName: params.user.name,
      recordedByRole: params.user.role,
      recordedByOrg: params.user.organization || params.user.name,
      description: `Custody transferred: ${previousOwner} -> ${params.user.organization}. Vehicle: ${params.vehicleId || shipment.vehicleId || 'Standard Fleet'}.${typeof params.temperatureCelsius === 'number' ? ` Cargo Temp: ${params.temperatureCelsius}°C.` : ''} Driver notes: ${params.remarks || 'Cargo loaded and secured'}.`,
      txHash: tx.txId,
    });
    this.linkTransactionEvent(tx.transactionId, event.eventId);

    this.addNotification({
      title: 'Cargo In Transit',
      message: `${params.user.organization} confirmed pickup of ${product.name}. Shipment is now in transit.`,
      roleTarget: 'all',
      productId: product.productId,
      txHash: tx.txId,
      type: 'info',
    });

    return shipment;
  }

  public updateDeliveryStatus(params: {
    shipmentId: string;
    newStatus: 'in_transit' | 'out_for_delivery' | 'received_by_retailer' | 'delivered';
    location: string;
    conditions?: string;
    temperatureCelsius?: number;
    notes?: string;
    user: PortalUser;
  }): Shipment {
    const shipment = this.getShipmentById(params.shipmentId);
    if (!shipment) throw new Error('Shipment not found');

    const product = this.getProductById(shipment.productId);
    if (!product) throw new Error('Product not found');

    const nowIso = new Date().toISOString();
    shipment.status = params.newStatus;
    shipment.currentLocation = params.location;
    if (params.conditions) shipment.temperatureLog = params.conditions;
    if (typeof params.temperatureCelsius === 'number') shipment.temperatureCelsius = params.temperatureCelsius;
    if (params.notes) shipment.notes = params.notes;
    shipment.updatedAt = nowIso;
    this.saveShipments(this.getShipments().map((s) => (s.id === shipment.id ? shipment : s)));

    product.telemetryLogs = [
      {
        id: newUuid(),
        timestamp: nowIso,
        location: params.location,
        temperatureCelsius: params.temperatureCelsius,
        transportMode: params.newStatus.replace(/_/g, ' '),
        vehicleId: shipment.vehicleId,
        recordedByOrg: params.user.organization || params.user.name,
        recordedByRole: params.user.role,
        notes: `${params.conditions || ''} ${params.notes || ''}`.trim(),
      },
      ...(product.telemetryLogs || []),
    ];

    if (params.newStatus === 'delivered' || params.newStatus === 'received_by_retailer') {
      product.status = 'AT_RETAILER';
      product.currentHolderOrg = shipment.destinationLocation;
    } else {
      product.status = 'IN_TRANSIT';
    }
    product.updatedAt = nowIso;
    this.saveProducts(this.getProducts().map((p) => (p.productId === product.productId ? product : p)));

    const eventType: EventTypeName =
      params.newStatus === 'delivered'
        ? 'DELIVERED'
        : params.newStatus === 'received_by_retailer'
        ? 'RECEIVED'
        : 'UPDATED';

    const tx = this.recordBlockchainTransaction({
      eventType,
      productId: product.productId,
      fromAddress: generateWalletAddress(params.user.userId),
      payloadSummary: `Status updated to ${params.newStatus.toUpperCase()} at ${params.location}${typeof params.temperatureCelsius === 'number' ? ` (${params.temperatureCelsius}°C)` : ''}`,
      status: 'CONFIRMED',
    });

    const event = this.addEvent({
      productId: product.productId,
      shipmentId: shipment.id,
      userId: params.user.userId,
      eventType,
      title: `Transit Update: ${params.newStatus.replace(/_/g, ' ').toUpperCase()}`,
      location: params.location,
      temperature: params.temperatureCelsius,
      recordedByName: params.user.name,
      recordedByRole: params.user.role,
      recordedByOrg: params.user.organization || params.user.name,
      description: `Waypoint log: ${params.location}.${typeof params.temperatureCelsius === 'number' ? ` Temp: ${params.temperatureCelsius}°C.` : ''} Environmental conditions: ${params.conditions || 'Normal'}. Notes: ${params.notes || 'Routine checkpoint clearance'}.`,
      txHash: tx.txId,
    });
    this.linkTransactionEvent(tx.transactionId, event.eventId);

    this.addNotification({
      title: `Shipment ${params.newStatus.replace(/_/g, ' ')}`,
      message: `Cargo ${shipment.id} (${product.name}) recorded at ${params.location}.`,
      roleTarget: 'all',
      productId: product.productId,
      txHash: tx.txId,
      type: params.newStatus === 'delivered' ? 'success' : 'info',
    });

    return shipment;
  }

  public recordTransportationLog(params: {
    shipmentId?: string;
    productId?: string;
    location: string;
    conditions: string;
    temperatureCelsius?: number;
    humidityPercent?: number;
    storageZone?: string;
    vehicleId?: string;
    notes?: string;
    remarks?: string;
    user: PortalUser;
  }): Shipment | void {
    const shipment = params.shipmentId
      ? this.getShipmentById(params.shipmentId)
      : this.getShipments().find((s) => s.productId === params.productId);

    const targetProductId = params.productId || shipment?.productId;
    const nowIso = new Date().toISOString();

    if (targetProductId) {
      const product = this.getProductById(targetProductId);
      if (product) {
        product.telemetryLogs = [
          {
            id: newUuid(),
            timestamp: nowIso,
            location: params.location,
            temperatureCelsius: params.temperatureCelsius,
            humidityPercent: params.humidityPercent,
            storageZone: params.storageZone,
            vehicleId: params.vehicleId || shipment?.vehicleId,
            recordedByOrg: params.user.organization || params.user.name,
            recordedByRole: params.user.role,
            notes: `${params.conditions}. ${params.notes || params.remarks || ''}`.trim(),
          },
          ...(product.telemetryLogs || []),
        ];
        product.updatedAt = nowIso;
        this.saveProducts(this.getProducts().map((p) => (p.productId === product.productId ? product : p)));
      }
    }

    if (!shipment) {
      if (params.productId) {
        const tx = this.recordBlockchainTransaction({
          eventType: 'UPDATED',
          productId: params.productId,
          fromAddress: generateWalletAddress(params.user.userId),
          payloadSummary: `Storage & telemetry logged at ${params.location} (${params.conditions}${typeof params.temperatureCelsius === 'number' ? `, ${params.temperatureCelsius}°C` : ''})`,
          status: 'CONFIRMED',
        });
        const event = this.addEvent({
          productId: params.productId,
          userId: params.user.userId,
          eventType: 'UPDATED',
          title: 'Storage & Environmental Conditions Logged',
          location: params.location,
          temperature: params.temperatureCelsius,
          humidity: params.humidityPercent,
          recordedByName: params.user.name,
          recordedByRole: params.user.role,
          recordedByOrg: params.user.organization || params.user.name,
          description: `Facility environmental monitoring: ${params.location}.${params.storageZone ? ` Zone: ${params.storageZone}.` : ''}${typeof params.temperatureCelsius === 'number' ? ` Temp: ${params.temperatureCelsius}°C.` : ''} Conditions: ${params.conditions}. Notes: ${params.notes || params.remarks || 'Normal parameters'}.`,
          txHash: tx.txId,
        });
        this.linkTransactionEvent(tx.transactionId, event.eventId);
      }
      return;
    }

    shipment.currentLocation = params.location;
    shipment.transportConditions = params.conditions;
    if (typeof params.temperatureCelsius === 'number') shipment.temperatureCelsius = params.temperatureCelsius;
    if (params.storageZone) shipment.storageZone = params.storageZone;
    if (params.vehicleId) shipment.vehicleId = params.vehicleId;
    if (params.notes || params.remarks) shipment.notes = params.notes || params.remarks;
    shipment.updatedAt = nowIso;
    this.saveShipments(this.getShipments().map((s) => (s.id === shipment.id ? shipment : s)));

    const tx = this.recordBlockchainTransaction({
      eventType: 'UPDATED',
      productId: shipment.productId,
      fromAddress: generateWalletAddress(params.user.userId),
      payloadSummary: `Transportation telemetry logged at ${params.location}${typeof params.temperatureCelsius === 'number' ? ` (${params.temperatureCelsius}°C)` : ''}`,
      status: 'CONFIRMED',
    });

    const event = this.addEvent({
      productId: shipment.productId,
      shipmentId: shipment.id,
      userId: params.user.userId,
      eventType: 'UPDATED',
      title: 'Transportation & Storage Telemetry Logged',
      location: params.location,
      temperature: params.temperatureCelsius,
      humidity: params.humidityPercent,
      recordedByName: params.user.name,
      recordedByRole: params.user.role,
      recordedByOrg: params.user.organization || params.user.name,
      description: `In-transit / storage condition monitoring recorded. Waypoint: ${params.location}.${typeof params.temperatureCelsius === 'number' ? ` Temperature: ${params.temperatureCelsius}°C.` : ''}${typeof params.humidityPercent === 'number' ? ` Humidity: ${params.humidityPercent}%.` : ''} Environmental status: ${params.conditions}. Details: ${params.notes || params.remarks || 'Normal route parameters'}.`,
      txHash: tx.txId,
    });
    this.linkTransactionEvent(tx.transactionId, event.eventId);

    return shipment;
  }

  // --- Retailer Handlers ---
  public confirmRetailerReceipt(params: {
    productId: string;
    storeLocation: string;
    inspectionNotes?: string;
    shelfLocation?: string;
    temperatureCelsius?: number;
    damagedQuantity?: number;
    user: PortalUser;
  }): PortalProduct {
    const product = this.getProductById(params.productId);
    if (!product) throw new Error('Product not found');

    const previousOwner = product.currentHolderOrg;
    const damagedQty = Math.max(0, Number(params.damagedQuantity) || 0);
    const nowIso = new Date().toISOString();

    if (damagedQty > 0) {
      const before = product.currentQuantity;
      const after = Math.max(0, before - damagedQty);
      product.currentQuantity = after;
      product.wastedQuantity = (product.wastedQuantity || 0) + (before - after);
      product.quantityHistory = [
        {
          id: newUuid(),
          timestamp: nowIso,
          changeType: 'damage',
          delta: -(before - after),
          quantityBefore: before,
          quantityAfter: after,
          reason: `Retailer intake inspection spoilage/damage (${damagedQty} ${product.unit})`,
          location: params.storeLocation,
          recordedByOrg: params.user.organization || params.user.name,
          recordedByRole: params.user.role,
        },
        ...(product.quantityHistory || []),
      ];
    }

    product.telemetryLogs = [
      {
        id: newUuid(),
        timestamp: nowIso,
        location: params.storeLocation,
        temperatureCelsius: params.temperatureCelsius,
        storageZone: params.shelfLocation || 'Retail Stockroom',
        recordedByOrg: params.user.organization || params.user.name,
        recordedByRole: params.user.role,
        notes: params.inspectionNotes || 'Retail intake verified',
      },
      ...(product.telemetryLogs || []),
    ];

    product.status = 'AT_RETAILER';
    product.currentHolderRole = 'RETAILER';
    product.currentHolderOrg = params.user.organization || params.user.name;
    product.currentOwnerId = params.user.userId;
    product.updatedAt = nowIso;
    this.saveProducts(this.getProducts().map((p) => (p.productId === product.productId ? product : p)));

    const tx = this.recordBlockchainTransaction({
      eventType: 'RECEIVED',
      productId: product.productId,
      fromAddress: generateWalletAddress(params.user.userId),
      payloadSummary: `Retail ownership transfer (${previousOwner} -> ${params.user.organization}) confirmed`,
      status: 'CONFIRMED',
    });

    const event = this.addEvent({
      productId: product.productId,
      userId: params.user.userId,
      eventType: 'RECEIVED',
      title: `Retail Store Receipt & Ownership Transfer: ${product.name}`,
      location: params.storeLocation,
      temperature: params.temperatureCelsius,
      quantity: product.currentQuantity,
      recordedByName: params.user.name,
      recordedByRole: params.user.role,
      recordedByOrg: params.user.organization || params.user.name,
      description: `Ownership transferred: ${previousOwner} -> ${params.user.organization}. Shelf: ${params.shelfLocation || 'Aisle 3'}.${typeof params.temperatureCelsius === 'number' ? ` Store temp: ${params.temperatureCelsius}°C.` : ''}${damagedQty > 0 ? ` Intake wastage: ${damagedQty} ${product.unit}.` : ''} Remarks: ${params.inspectionNotes || 'Intact barcode verification'}.`,
      txHash: tx.txId,
    });
    this.linkTransactionEvent(tx.transactionId, event.eventId);

    this.addNotification({
      title: 'Retailer Stock Received',
      message: `${params.user.organization} verified product arrival at retail premises.`,
      roleTarget: 'all',
      productId: product.productId,
      txHash: tx.txId,
      type: 'success',
    });

    return product;
  }

  public recordShelfStocking(params: {
    productId: string;
    aisleShelf: string;
    shelfTemp?: string;
    user: PortalUser;
  }): PortalProduct {
    const product = this.getProductById(params.productId);
    if (!product) throw new Error('Product not found');

    const nowIso = new Date().toISOString();
    const parsedTemp = params.shelfTemp ? parseFloat(params.shelfTemp) : undefined;
    product.telemetryLogs = [
      {
        id: newUuid(),
        timestamp: nowIso,
        location: `${params.user.facilityLocation} - ${params.aisleShelf}`,
        temperatureCelsius: Number.isFinite(parsedTemp) ? parsedTemp : undefined,
        storageZone: params.aisleShelf,
        recordedByOrg: params.user.organization || params.user.name,
        recordedByRole: params.user.role,
        notes: `Placed on consumer retail shelf (${params.aisleShelf})`,
      },
      ...(product.telemetryLogs || []),
    ];

    product.status = 'AT_RETAILER';
    product.updatedAt = nowIso;
    this.saveProducts(this.getProducts().map((p) => (p.productId === product.productId ? product : p)));

    const tx = this.recordBlockchainTransaction({
      eventType: 'UPDATED',
      productId: product.productId,
      fromAddress: generateWalletAddress(params.user.userId),
      payloadSummary: `Stocked on store shelf: ${params.aisleShelf} (Temp: ${params.shelfTemp || 'Amb.'})`,
      status: 'CONFIRMED',
    });

    const event = this.addEvent({
      productId: product.productId,
      userId: params.user.userId,
      eventType: 'UPDATED',
      title: 'Stocked on Consumer Retail Shelf',
      location: `${params.user.facilityLocation} - ${params.aisleShelf}`,
      temperature: Number.isFinite(parsedTemp) ? parsedTemp : undefined,
      recordedByName: params.user.name,
      recordedByRole: params.user.role,
      recordedByOrg: params.user.organization || params.user.name,
      description: `Product placed on display shelf ${params.aisleShelf}. Monitored ambient temp: ${params.shelfTemp || '20°C'}. Available quantity: ${product.currentQuantity} ${product.unit}.`,
      txHash: tx.txId,
    });
    this.linkTransactionEvent(tx.transactionId, event.eventId);

    return product;
  }

  // --- Sales Records ---
  public getSalesRecords(): SalesRecord[] {
    const raw = localStorage.getItem(STORAGE_KEYS.SALES_RECORDS);
    if (!raw) return [];
    try {
      return JSON.parse(raw);
    } catch {
      return [];
    }
  }

  public saveSalesRecords(records: SalesRecord[]): void {
    localStorage.setItem(STORAGE_KEYS.SALES_RECORDS, JSON.stringify(records));
    this.notify();
  }

  public verifyConsumerPurchase(params: {
    productId: string;
    receiptRef: string;
    storeName: string;
    quantitySold?: number;
    saleDate?: string;
    user: PortalUser;
  }): PortalProduct {
    const product = this.getProductById(params.productId);
    if (!product) throw new Error('Product not found');

    const qtyRequested =
      params.quantitySold && params.quantitySold > 0
        ? params.quantitySold
        : Math.max(1, product.currentQuantity);
    const actualSold =
      product.currentQuantity > 0
        ? Math.min(qtyRequested, product.currentQuantity)
        : qtyRequested;
    const before = product.currentQuantity;
    const after = Math.max(0, before - actualSold);
    const nowIso = new Date().toISOString();

    product.currentQuantity = after;
    product.soldQuantity = (product.soldQuantity || 0) + actualSold;
    if (after === 0) {
      product.status = 'SOLD';
    }
    product.updatedAt = nowIso;

    const tx = this.recordBlockchainTransaction({
      eventType: 'SOLD',
      productId: product.productId,
      fromAddress: generateWalletAddress(params.user.userId),
      payloadSummary: `POS Sale (${actualSold} ${product.unit}). Receipt: ${params.receiptRef} at ${params.storeName}`,
      status: 'CONFIRMED',
    });

    product.quantityHistory = [
      {
        id: newUuid(),
        timestamp: params.saleDate || nowIso,
        changeType: 'sale',
        delta: -actualSold,
        quantityBefore: before,
        quantityAfter: after,
        reason: `POS consumer sale (Ref: ${params.receiptRef})`,
        location: params.storeName,
        recordedByOrg: params.user.organization || params.user.name,
        recordedByRole: params.user.role,
        txHash: tx.txId,
      },
      ...(product.quantityHistory || []),
    ];

    this.saveProducts(this.getProducts().map((p) => (p.productId === product.productId ? product : p)));

    const unitPrice = product.basePrice || 25;
    const sales = this.getSalesRecords();
    const saleRecord: SalesRecord = {
      id: newUuid(),
      productId: product.productId,
      productName: product.name,
      batchNumber: product.manufacturingDetails.batchNumber,
      category: product.category || 'General',
      quantitySold: actualSold,
      unit: product.unit,
      unitPrice,
      totalRevenue: actualSold * unitPrice,
      saleDate: params.saleDate || nowIso,
      retailerOrg: params.storeName,
      receiptRef: params.receiptRef,
      txHash: tx.txId,
    };
    sales.unshift(saleRecord);
    this.saveSalesRecords(sales);

    const event = this.addEvent({
      productId: product.productId,
      userId: params.user.userId,
      eventType: 'SOLD',
      title: `Consumer Purchase Verified (${actualSold} ${product.unit})`,
      location: params.storeName,
      quantity: actualSold,
      recordedByName: params.user.name,
      recordedByRole: params.user.role,
      recordedByOrg: params.user.organization || params.user.name,
      description: `POS transaction verified authentic product origin (${actualSold} ${product.unit} sold, ${after} ${product.unit} remaining). Receipt Ref: ${params.receiptRef}.`,
      txHash: tx.txId,
    });
    this.linkTransactionEvent(tx.transactionId, event.eventId);

    return product;
  }

  // --- Events ---
  public getEvents(): PortalEvent[] {
    const raw = localStorage.getItem(STORAGE_KEYS.EVENTS);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw) as Array<
        PortalEvent & {
          id?: string;
          timestamp?: string;
          recordedByUserId?: string;
          details?: string;
        }
      >;
      if (!Array.isArray(parsed)) return [];
      return parsed.map((e) => ({
        ...e,
        eventId: e.eventId || e.id || newUuid(),
        productId: e.productId,
        userId: e.userId || e.recordedByUserId || DEFAULT_USERS[0].userId,
        eventType: normalizeEventType(e.eventType),
        eventTimestamp: e.eventTimestamp || e.timestamp || new Date().toISOString(),
        createdAt: e.createdAt || e.timestamp || new Date().toISOString(),
        description: e.description || e.details,
        recordedByRole: normalizeRole(e.recordedByRole),
        txHash: e.txHash || '',
      }));
    } catch {
      return [];
    }
  }

  public addEvent(
    eventData: Omit<PortalEvent, 'eventId' | 'eventTimestamp' | 'createdAt' | 'txHash'> & {
      txHash?: string;
    }
  ): PortalEvent {
    const events = this.getEvents();
    const nowIso = new Date().toISOString();
    const newEvent: PortalEvent = {
      ...eventData,
      eventId: newUuid(),
      eventTimestamp: nowIso,
      createdAt: nowIso,
      txHash: eventData.txHash || generateTxHash(),
    };

    events.unshift(newEvent);
    localStorage.setItem(STORAGE_KEYS.EVENTS, JSON.stringify(events));
    this.notify();
    return newEvent;
  }

  // --- Blockchain Transactions ---
  public getTransactions(): PortalTransaction[] {
    const raw = localStorage.getItem(STORAGE_KEYS.TRANSACTIONS);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw) as Array<
        PortalTransaction & {
          txHash?: string;
          timestamp?: string;
        }
      >;
      if (!Array.isArray(parsed)) return [];
      return parsed.map((t) => ({
        ...t,
        transactionId: t.transactionId || newUuid(),
        txId: t.txId || t.txHash || generateTxHash(),
        status: normalizeTxStatus(t.status),
        eventType: normalizeEventType(t.eventType),
        recordedAt: t.recordedAt || t.timestamp || new Date().toISOString(),
      }));
    } catch {
      return [];
    }
  }

  public recordBlockchainTransaction(params: {
    eventType: EventTypeName;
    productId: string;
    eventId?: string;
    fromAddress: string;
    payloadSummary: string;
    status?: TxStatusName;
  }): PortalTransaction {
    const transactions = this.getTransactions();
    const blockNumber = this.incrementBlockNumber();
    const blockHash = generateBlockHash(blockNumber);
    const txId = generateTxHash();

    const newTx: PortalTransaction = {
      transactionId: newUuid(),
      productId: params.productId,
      eventId: params.eventId,
      blockHash,
      txId,
      status: params.status || 'CONFIRMED',
      recordedAt: new Date().toISOString(),
      blockNumber,
      eventType: params.eventType,
      contractAddress: SMART_CONTRACT_ADDRESS,
      fromAddress: params.fromAddress,
      gasUsed: Math.floor(45000 + Math.random() * 25000),
      confirmations: 1,
      payloadSummary: params.payloadSummary,
    };

    transactions.unshift(newTx);
    localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(transactions));
    this.notify();
    return newTx;
  }

  private linkTransactionEvent(transactionId: string, eventId: string): void {
    const txs = this.getTransactions().map((t) =>
      t.transactionId === transactionId ? { ...t, eventId } : t
    );
    localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(txs));
  }

  // --- Notifications ---
  public getNotifications(): AppNotification[] {
    const raw = localStorage.getItem(STORAGE_KEYS.NOTIFICATIONS);
    if (!raw) return [];
    try {
      return JSON.parse(raw);
    } catch {
      return [];
    }
  }

  public addNotification(notif: Omit<AppNotification, 'id' | 'timestamp' | 'read'>): AppNotification {
    const notifications = this.getNotifications();
    const newNotif: AppNotification = {
      ...notif,
      id: `NOTIF-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`,
      timestamp: new Date().toISOString(),
      read: false,
    };

    notifications.unshift(newNotif);
    localStorage.setItem(STORAGE_KEYS.NOTIFICATIONS, JSON.stringify(notifications));
    this.notify();
    return newNotif;
  }

  public markNotificationAsRead(id: string): void {
    const notifs = this.getNotifications().map((n) => (n.id === id ? { ...n, read: true } : n));
    localStorage.setItem(STORAGE_KEYS.NOTIFICATIONS, JSON.stringify(notifs));
    this.notify();
  }

  public clearAllNotifications(): void {
    localStorage.setItem(STORAGE_KEYS.NOTIFICATIONS, JSON.stringify([]));
    this.notify();
  }

  public clearAllData(): void {
    localStorage.removeItem(STORAGE_KEYS.PRODUCTS);
    localStorage.removeItem(STORAGE_KEYS.QR_CODES);
    localStorage.removeItem(STORAGE_KEYS.SHIPMENTS);
    localStorage.removeItem(STORAGE_KEYS.EVENTS);
    localStorage.removeItem(STORAGE_KEYS.TRANSACTIONS);
    localStorage.removeItem(STORAGE_KEYS.NOTIFICATIONS);
    localStorage.removeItem(STORAGE_KEYS.SALES_RECORDS);
    localStorage.removeItem(STORAGE_KEYS.ORGANIZATIONS);
    localStorage.removeItem(STORAGE_KEYS.USERS);
    localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
    this.notify();
  }

  // --- Demo Seeding (sourced strictly from src/data/mockData.ts) ---
  public async seedDemoData(): Promise<void> {
    const users = this.getRegisteredUsers();
    const mfgUser = users.find((u) => u.role === 'MANUFACTURER' && u.approvalStatus === 'approved') || users[1];
    const supUser = users.find((u) => u.role === 'SUPPLIER' && u.approvalStatus === 'approved') || users[2];
    const carUser = users.find((u) => u.role === 'CARRIER' && u.approvalStatus === 'approved') || users[3];
    const retUser = users.find((u) => u.role === 'RETAILER' && u.approvalStatus === 'approved') || users[4];

    const { batches, dates } = getSeedDemoBatches();
    const [b1, b2, b3, b4] = batches;

    // Batch 1: Complete end-to-end trace with healthy expiry & partial sales
    const { product: prod1 } = await this.registerBatchMock(
      {
        name: b1.name,
        category: b1.category,
        description: b1.description,
        manufacturingDate: b1.manufacturingDate,
        expiryDate: b1.expiryDate,
        quantity: b1.quantityOriginal,
        basePrice: b1.basePrice,
        unit: b1.unit,
      },
      {
        forcedProductId: b1.productId,
        user: mfgUser,
        sku: b1.sku,
        ingredients: b1.ingredients,
        nutritionalInfo: b1.nutritionalInfo,
        packingDetails: b1.packingDetails,
        manufacturingDetails: b1.manufacturingDetails,
        additionalInfo: b1.additionalInfo,
      }
    );

    const ship1 = this.initiateDispatch({
      productId: prod1.productId,
      destinationSupplierOrg: supUser.organization || 'FreshMart Distributors',
      dispatchLocation: 'Munich Cleanroom Fab-4, Germany',
      destinationLocation: supUser.facilityLocation,
      quantity: 500,
      temperatureCelsius: 20.5,
      notes: 'Temperature-monitored pharmaceutical cold shipment.',
      user: mfgUser,
    });

    this.confirmSupplierReceipt({
      shipmentId: ship1.id,
      receiptLocation: supUser.facilityLocation,
      recordedConditions: 'Loggers checked: sustained 19.8°C to 21.2°C.',
      temperatureCelsius: 20.4,
      storageZone: 'Climate Chamber B-4',
      damagedQuantity: 10,
      remarks: '10 boxes outer carton crushed on pallet corner; 490 boxes cleared.',
      user: supUser,
    });

    this.handoverToCarrier({
      shipmentId: ship1.id,
      carrierOrg: carUser.organization || 'TransContinental Freight',
      carrierId: carUser.userId,
      pickupLocation: 'Hub A-3 Dock 4, Delhi NCR',
      destinationLocation: retUser.facilityLocation,
      transportDetails: 'Dedicated GPS-tracked reefer container.',
      vehicleId: 'MH-04-TRK-8812',
      user: supUser,
    });

    this.confirmCarrierPickup({
      shipmentId: ship1.id,
      pickupLocation: 'Hub A-3 Dock 4, Delhi NCR',
      temperatureCelsius: 20.0,
      vehicleId: 'MH-04-TRK-8812',
      remarks: 'Driver logged GPS telemetry tracker ID TRK-8812.',
      user: carUser,
    });

    this.updateDeliveryStatus({
      shipmentId: ship1.id,
      newStatus: 'in_transit',
      location: 'Western Express Highway Transit Hub, Mumbai',
      conditions: 'Internal reefer temp 20.1°C',
      temperatureCelsius: 20.1,
      notes: 'Cleared interstate highway toll plaza checkpoint.',
      user: carUser,
    });

    this.updateDeliveryStatus({
      shipmentId: ship1.id,
      newStatus: 'received_by_retailer',
      location: retUser.facilityLocation,
      conditions: 'Unloaded into pharmacy stockroom. Ambient 20.4°C.',
      temperatureCelsius: 20.4,
      notes: 'Custody handed over to certified retail store manager.',
      user: carUser,
    });

    this.confirmRetailerReceipt({
      productId: prod1.productId,
      storeLocation: retUser.facilityLocation,
      inspectionNotes: 'Box tamper seals intact. QR matrix scanned successfully.',
      shelfLocation: 'Aisle 2 - Specialty Health & Botanicals',
      temperatureCelsius: 20.4,
      damagedQuantity: 5,
      user: retUser,
    });

    this.recordShelfStocking({
      productId: prod1.productId,
      aisleShelf: 'Aisle 2 / Bay 4',
      shelfTemp: '21.0°C',
      user: retUser,
    });

    this.verifyConsumerPurchase({
      productId: prod1.productId,
      receiptRef: 'POS-910211',
      storeName: retUser.organization || 'Retail Store #12',
      quantitySold: 95,
      saleDate: dates.dMinus65,
      user: retUser,
    });
    this.verifyConsumerPurchase({
      productId: prod1.productId,
      receiptRef: 'POS-910482',
      storeName: retUser.organization || 'Retail Store #12',
      quantitySold: 120,
      saleDate: dates.dMinus32,
      user: retUser,
    });
    this.verifyConsumerPurchase({
      productId: prod1.productId,
      receiptRef: 'POS-910893',
      storeName: retUser.organization || 'Retail Store #12',
      quantitySold: 135,
      saleDate: dates.dMinus5,
      user: retUser,
    });

    // Batch 2: Expiring soon
    const { product: prod2 } = await this.registerBatchMock(
      {
        name: b2.name,
        category: b2.category,
        description: b2.description,
        manufacturingDate: b2.manufacturingDate,
        expiryDate: b2.expiryDate,
        quantity: b2.quantityOriginal,
        basePrice: b2.basePrice,
        unit: b2.unit,
      },
      {
        forcedProductId: b2.productId,
        user: mfgUser,
        sku: b2.sku,
        ingredients: b2.ingredients,
        nutritionalInfo: b2.nutritionalInfo,
        packingDetails: b2.packingDetails,
        manufacturingDetails: b2.manufacturingDetails,
        additionalInfo: b2.additionalInfo,
      }
    );

    const ship2 = this.initiateDispatch({
      productId: prod2.productId,
      destinationSupplierOrg: supUser.organization || 'FreshMart Distributors',
      dispatchLocation: 'Pune Processing Complex, Maharashtra',
      destinationLocation: retUser.facilityLocation,
      quantity: 300,
      temperatureCelsius: 4.1,
      notes: 'Chilled cold-chain priority dispatch.',
      user: mfgUser,
    });

    this.confirmSupplierReceipt({
      shipmentId: ship2.id,
      receiptLocation: supUser.facilityLocation,
      recordedConditions: 'Cold room verified at 3.9°C',
      temperatureCelsius: 3.9,
      storageZone: 'Chiller Vault C-1',
      remarks: 'All 300 bottles intact.',
      user: supUser,
    });

    this.handoverToCarrier({
      shipmentId: ship2.id,
      carrierOrg: carUser.organization || 'TransContinental Freight',
      carrierId: carUser.userId,
      pickupLocation: 'Hub A-3 Chiller Dock, Delhi NCR',
      destinationLocation: retUser.facilityLocation,
      transportDetails: 'Chilled transport +4°C',
      vehicleId: 'DL-01-COLD-402',
      user: supUser,
    });

    this.confirmCarrierPickup({
      shipmentId: ship2.id,
      pickupLocation: 'Hub A-3 Chiller Dock, Delhi NCR',
      temperatureCelsius: 4.3,
      vehicleId: 'DL-01-COLD-402',
      user: carUser,
    });

    this.updateDeliveryStatus({
      shipmentId: ship2.id,
      newStatus: 'received_by_retailer',
      location: retUser.facilityLocation,
      conditions: 'Chilled store intake 4.5°C',
      temperatureCelsius: 4.5,
      user: carUser,
    });

    this.confirmRetailerReceipt({
      productId: prod2.productId,
      storeLocation: retUser.facilityLocation,
      shelfLocation: 'Chilled Beverage Cooler 2',
      temperatureCelsius: 4.5,
      damagedQuantity: 15,
      inspectionNotes: '15 bottles suffered minor seal looseness during unloading.',
      user: retUser,
    });

    this.recordShelfStocking({
      productId: prod2.productId,
      aisleShelf: 'Chilled Beverage Cooler 2',
      shelfTemp: '4.4°C',
      user: retUser,
    });

    this.verifyConsumerPurchase({
      productId: prod2.productId,
      receiptRef: 'POS-882011',
      storeName: retUser.organization || 'Retail Store #12',
      quantitySold: 110,
      saleDate: dates.dMinus48,
      user: retUser,
    });
    this.verifyConsumerPurchase({
      productId: prod2.productId,
      receiptRef: 'POS-882390',
      storeName: retUser.organization || 'Retail Store #12',
      quantitySold: 125,
      saleDate: dates.dMinus14,
      user: retUser,
    });

    // Batch 3: Expired batch
    const { product: prod3 } = await this.registerBatchMock(
      {
        name: b3.name,
        category: b3.category,
        description: b3.description,
        manufacturingDate: b3.manufacturingDate,
        expiryDate: b3.expiryDate,
        quantity: b3.quantityOriginal,
        basePrice: b3.basePrice,
        unit: b3.unit,
      },
      {
        forcedProductId: b3.productId,
        user: mfgUser,
        sku: b3.sku,
        ingredients: b3.ingredients,
        packingDetails: b3.packingDetails,
        manufacturingDetails: b3.manufacturingDetails,
      }
    );

    const ship3 = this.initiateDispatch({
      productId: prod3.productId,
      destinationSupplierOrg: supUser.organization || 'FreshMart Distributors',
      dispatchLocation: 'Ratnagiri Cold Facility, Maharashtra',
      destinationLocation: retUser.facilityLocation,
      quantity: 200,
      temperatureCelsius: 4.0,
      user: mfgUser,
    });

    this.confirmSupplierReceipt({
      shipmentId: ship3.id,
      receiptLocation: supUser.facilityLocation,
      temperatureCelsius: 4.1,
      storageZone: 'Chiller Vault C-2',
      user: supUser,
    });

    this.confirmRetailerReceipt({
      productId: prod3.productId,
      storeLocation: retUser.facilityLocation,
      shelfLocation: 'Dairy & Probiotic Chiller',
      temperatureCelsius: 4.8,
      user: retUser,
    });

    this.verifyConsumerPurchase({
      productId: prod3.productId,
      receiptRef: 'POS-771002',
      storeName: retUser.organization || 'Retail Store #12',
      quantitySold: 145,
      saleDate: dates.dMinus80,
      user: retUser,
    });

    this.recordQuantityChange({
      productId: prod3.productId,
      changeType: 'expiry_writeoff',
      quantityDelta: 45,
      reason: 'Shelf life expired; unsold cartons quarantined and written off per quality protocol.',
      location: retUser.facilityLocation,
      user: retUser,
    });

    // Batch 4: Active in-transit shipment
    const { product: prod4 } = await this.registerBatchMock(
      {
        name: b4.name,
        category: b4.category,
        description: b4.description,
        manufacturingDate: b4.manufacturingDate,
        expiryDate: b4.expiryDate,
        quantity: b4.quantityOriginal,
        basePrice: b4.basePrice,
        unit: b4.unit,
      },
      {
        forcedProductId: b4.productId,
        user: mfgUser,
        sku: b4.sku,
        ingredients: b4.ingredients,
        packingDetails: b4.packingDetails,
        manufacturingDetails: b4.manufacturingDetails,
      }
    );

    const ship4 = this.initiateDispatch({
      productId: prod4.productId,
      destinationSupplierOrg: supUser.organization || 'FreshMart Distributors',
      dispatchLocation: 'Munich Cleanroom Fab-4, Germany',
      destinationLocation: supUser.facilityLocation,
      quantity: 400,
      temperatureCelsius: 19.6,
      user: mfgUser,
    });

    this.confirmSupplierReceipt({
      shipmentId: ship4.id,
      receiptLocation: supUser.facilityLocation,
      temperatureCelsius: 19.2,
      storageZone: 'Pharma Ambient Bay A-1',
      user: supUser,
    });

    this.handoverToCarrier({
      shipmentId: ship4.id,
      carrierOrg: carUser.organization || 'TransContinental Freight',
      carrierId: carUser.userId,
      pickupLocation: 'Hub A-3 Pharma Bay, Delhi NCR',
      destinationLocation: retUser.facilityLocation,
      transportDetails: 'Temperature controlled 18°C–22°C van',
      vehicleId: 'MH-12-PHM-310',
      user: supUser,
    });

    this.confirmCarrierPickup({
      shipmentId: ship4.id,
      pickupLocation: 'Hub A-3 Pharma Bay, Delhi NCR',
      temperatureCelsius: 19.8,
      vehicleId: 'MH-12-PHM-310',
      user: carUser,
    });

    this.updateDeliveryStatus({
      shipmentId: ship4.id,
      newStatus: 'in_transit',
      location: 'Jaipur Highway Telemetry Checkpoint 4',
      conditions: 'Ambient container 19.9°C, 36% RH',
      temperatureCelsius: 19.9,
      notes: 'On schedule for Mumbai retail hub delivery.',
      user: carUser,
    });

    this.notify();
  }
}

export const portalService = new PortalService();
