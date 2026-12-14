const env = (import.meta as { env?: Record<string, string | undefined> }).env ?? {};

export const USE_MOCK = env.VITE_USE_MOCK !== 'false';
export const API_BASE_URL = env.VITE_API_URL || 'http://localhost:4000';
export const AUTH_TOKEN_STORAGE_KEY = 'tc_v2_auth_token';
export const AUTH_USER_STORAGE_KEY = 'tc_v2_auth_user';
export const AUTH_LOGGED_OUT_KEY = 'tc_v2_logged_out';

export function mockDelay(ms: number = 80): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
