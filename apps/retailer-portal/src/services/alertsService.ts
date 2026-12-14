import { apiClient } from './apiClient';
import { USE_MOCK, mockDelay } from './config';
import { mockStore } from './mockStore';
import { Alert } from '../types';

// Maps to GET /api/v1/alerts
export async function getAlerts(unreadOnly: boolean = false): Promise<Alert[]> {
  if (!USE_MOCK) {
    const query = unreadOnly ? '?unreadOnly=true' : '';
    return apiClient.get<Alert[]>(`/api/v1/alerts${query}`);
  }
  await mockDelay(40);
  const list = [...mockStore.alerts];
  return unreadOnly ? list.filter((a) => !a.isRead) : list;
}

// Maps to PATCH /api/v1/alerts/:alertId/read
export async function markRead(alertId: string): Promise<Alert[]> {
  if (!USE_MOCK) {
    return apiClient.patch<Alert[]>(`/api/v1/alerts/${encodeURIComponent(alertId)}/read`);
  }
  await mockDelay(30);
  const nowIso = new Date().toISOString();
  mockStore.alerts = mockStore.alerts.map((a) =>
    a.alertId === alertId ? { ...a, isRead: true, resolvedAt: a.resolvedAt ?? nowIso } : a
  );
  mockStore.saveAlerts();
  return [...mockStore.alerts];
}

// Maps to PATCH /api/v1/alerts/read-all
export async function markAllRead(): Promise<Alert[]> {
  if (!USE_MOCK) {
    return apiClient.patch<Alert[]>('/api/v1/alerts/read-all');
  }
  await mockDelay(30);
  const nowIso = new Date().toISOString();
  mockStore.alerts = mockStore.alerts.map((a) => ({
    ...a,
    isRead: true,
    resolvedAt: a.resolvedAt ?? nowIso,
  }));
  mockStore.saveAlerts();
  return [...mockStore.alerts];
}
