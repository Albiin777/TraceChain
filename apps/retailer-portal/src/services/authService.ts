import { apiClient } from './apiClient';
import {
  AUTH_LOGGED_OUT_KEY,
  AUTH_TOKEN_STORAGE_KEY,
  AUTH_USER_STORAGE_KEY,
  USE_MOCK,
  mockDelay,
} from './config';
import { DEFAULT_RETAILER_USER, MOCK_AUTH_ACCOUNTS } from '../data/users';
import { mockStore } from './mockStore';
import { MockAuthAccount, Retailer, User } from '../types';

export interface LoginResponse {
  token: string;
  user: User;
}

// Maps to POST /api/v1/auth/login
export async function login(email: string, password: string): Promise<LoginResponse> {
  if (!USE_MOCK) {
    const res = await apiClient.post<LoginResponse>('/api/v1/auth/login', { email, password });
    persistSession(res.token, res.user);
    return res;
  }

  await mockDelay(100);
  const normalizedEmail = email.trim().toLowerCase();
  const matched =
    MOCK_AUTH_ACCOUNTS.find((a) => a.user.email.toLowerCase() === normalizedEmail) ||
    (normalizedEmail && password ? MOCK_AUTH_ACCOUNTS[0] : null);

  if (!matched || !password) {
    throw new Error('Invalid email or password.');
  }

  const token = `mock-fabric-jwt-${matched.user.userId}`;
  persistSession(token, matched.user);
  return { token, user: matched.user };
}

// Maps to POST /api/v1/auth/logout
export async function logout(): Promise<void> {
  if (!USE_MOCK) {
    try {
      await apiClient.post('/api/v1/auth/logout');
    } catch {
      // Clear local session even if network logout fails
    }
  } else {
    await mockDelay(40);
  }

  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    localStorage.removeItem(AUTH_USER_STORAGE_KEY);
    localStorage.setItem(AUTH_LOGGED_OUT_KEY, 'true');
  }
}

// Maps to GET /api/v1/auth/me (reads persisted session)
export function getPersistedSession(): { token: string | null; user: User | null } {
  if (typeof localStorage === 'undefined') {
    return { token: null, user: null };
  }

  const savedToken = localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
  const savedUserRaw = localStorage.getItem(AUTH_USER_STORAGE_KEY);
  if (savedToken && savedUserRaw) {
    try {
      const parsed = JSON.parse(savedUserRaw) as User;
      if (parsed && parsed.userId && parsed.role) {
        return { token: savedToken, user: parsed };
      }
    } catch {
      // Fall through to default demo session
    }
  }

  if (USE_MOCK && localStorage.getItem(AUTH_LOGGED_OUT_KEY) !== 'true') {
    const demoToken = `mock-fabric-jwt-${DEFAULT_RETAILER_USER.userId}`;
    persistSession(demoToken, DEFAULT_RETAILER_USER);
    return { token: demoToken, user: DEFAULT_RETAILER_USER };
  }

  return { token: null, user: null };
}

export async function getAuthorizedAccounts(): Promise<MockAuthAccount[]> {
  await mockDelay(30);
  return MOCK_AUTH_ACCOUNTS;
}

export async function getUsers(): Promise<User[]> {
  if (!USE_MOCK) {
    return apiClient.get<User[]>('/api/v1/users');
  }
  await mockDelay(30);
  return [...mockStore.users];
}

// Maps to GET /api/v1/retailers/me
export async function getRetailerProfile(): Promise<Retailer> {
  if (!USE_MOCK) {
    return apiClient.get<Retailer>('/api/v1/retailers/me');
  }
  await mockDelay(30);
  return { ...mockStore.retailers[0] };
}

// Maps to PATCH /api/v1/retailers/:retailerId
export async function updateRetailerProfile(retailer: Retailer): Promise<Retailer> {
  if (!USE_MOCK) {
    return apiClient.patch<Retailer>(`/api/v1/retailers/${encodeURIComponent(retailer.retailerId)}`, retailer);
  }
  await mockDelay(60);
  mockStore.retailers = mockStore.retailers.map((r) =>
    r.retailerId === retailer.retailerId ? retailer : r
  );
  mockStore.saveRetailers();
  return retailer;
}

function persistSession(token: string, user: User): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
  localStorage.setItem(AUTH_USER_STORAGE_KEY, JSON.stringify(user));
  localStorage.removeItem(AUTH_LOGGED_OUT_KEY);
}
