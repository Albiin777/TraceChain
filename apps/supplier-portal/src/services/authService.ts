import type {
  AuthLoginResponse,
  OrgApplicationPreset,
  OrgDocument,
  Organization,
  OrganizationRole,
  PortalUser,
  SampleAccountOption,
} from '../types';
import { USE_MOCK, apiClient, getStoredToken, setStoredToken } from './apiClient';
import { portalService } from './portalService';

function createMockToken(userId: string): string {
  const entropy =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `mock-jwt-${userId.slice(0, 8)}-${entropy}`;
}

export const authService = {
  async login(email: string, password: string): Promise<AuthLoginResponse> {
    const cleanEmail = email.trim().toLowerCase();
    const cleanPass = password.trim();

    if (!cleanEmail || !cleanPass) {
      throw new Error('Work email and password are required.');
    }

    if (!USE_MOCK) {
      const response = await apiClient.post<{
        token: string;
        user: {
          userId: string;
          name: string;
          email: string;
          role: PortalUser['role'];
          organization?: string | null;
          status?: string;
        };
      }>('/api/auth/login', {
        email: cleanEmail,
        password: cleanPass,
      });

      const normalizedUser: PortalUser = {
        userId: response.user.userId,
        name: response.user.name,
        email: response.user.email,
        role: response.user.role,
        organization: response.user.organization || response.user.name,
        status: response.user.status || 'ACTIVE',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        organizationId: response.user.userId,
        approvalStatus: response.user.status === 'SUSPENDED' ? 'suspended' : 'approved',
        facilityLocation: response.user.organization || 'Registered Facility',
      };

      setStoredToken(response.token);
      portalService.setCurrentUser(normalizedUser);
      return { token: response.token, user: normalizedUser };
    }

    const users = portalService.getRegisteredUsers();
    const match = users.find(
      (u) =>
        u.email.trim().toLowerCase() === cleanEmail &&
        (!u.password || u.password.trim() === cleanPass)
    );

    if (!match) {
      throw new Error('Invalid email or password. Use one of the demo accounts or apply for an organization.');
    }

    const authenticatedUser: PortalUser = { ...match };
    if (authenticatedUser.role === 'ADMIN' || authenticatedUser.role === 'CONSUMER') {
      authenticatedUser.approvalStatus = 'approved';
      authenticatedUser.status = 'ACTIVE';
    } else if (authenticatedUser.organizationId) {
      const org = portalService.getOrganizationById(authenticatedUser.organizationId);
      if (org) {
        authenticatedUser.approvalStatus = org.status;
        authenticatedUser.status = org.status === 'approved' ? 'ACTIVE' : org.status.toUpperCase();
        authenticatedUser.organization = org.name;
      }
    }

    const token = createMockToken(authenticatedUser.userId);
    setStoredToken(token);
    portalService.setCurrentUser(authenticatedUser);

    return { token, user: authenticatedUser };
  },

  getToken(): string | null {
    return getStoredToken();
  },

  getCurrentUser(): PortalUser | null {
    return portalService.getCurrentUser();
  },

  setSession(token: string, user: PortalUser): void {
    setStoredToken(token);
    portalService.setCurrentUser(user);
  },

  switchDemoUser(user: PortalUser): AuthLoginResponse {
    const token = createMockToken(user.userId);
    setStoredToken(token);
    portalService.setCurrentUser(user);
    return { token, user };
  },

  logout(): void {
    setStoredToken(null);
    portalService.setCurrentUser(null);
  },

  getRegisteredUsers(): PortalUser[] {
    return portalService.getRegisteredUsers();
  },

  getSampleAccounts(): SampleAccountOption[] {
    return portalService.getSampleAccounts();
  },

  getIndustrySectors(): string[] {
    return portalService.getIndustrySectors();
  },

  getOrgApplicationPresets(uniqueSuffix: number): Record<OrganizationRole, OrgApplicationPreset> {
    return portalService.getOrgApplicationPresets(uniqueSuffix);
  },

  registerOrganizationApplication(data: {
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
  }): { organization: Organization; user: PortalUser; token: string } {
    const { organization, user } = portalService.registerOrganizationApplication(data);
    const token = createMockToken(user.userId);
    setStoredToken(token);
    return { organization, user, token };
  },
};
