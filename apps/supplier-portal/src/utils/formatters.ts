import type { RoleName, ProductStatus, EventTypeName, TxStatusName } from '../types';

export function shortUuid(id?: string): string {
  if (!id) return '—';
  return id.slice(0, 8);
}

export function formatRoleLabel(role?: RoleName | string): string {
  if (!role) return 'Unknown';
  const normalized = role.toUpperCase();
  switch (normalized) {
    case 'MANUFACTURER':
      return 'Manufacturer';
    case 'SUPPLIER':
      return 'Supplier';
    case 'CARRIER':
      return 'Carrier';
    case 'RETAILER':
      return 'Retailer';
    case 'CONSUMER':
      return 'Consumer';
    case 'ADMIN':
      return 'Admin';
    default:
      return role.replace(/_/g, ' ');
  }
}

export function formatProductStatus(status?: ProductStatus | string): string {
  if (!status) return 'Registered';
  return status.toLowerCase().replace(/_/g, ' ');
}

export function formatEventTypeLabel(eventType?: EventTypeName | string): string {
  if (!eventType) return 'Event';
  return eventType.toLowerCase().replace(/_/g, ' ');
}

export function formatTxStatusLabel(status?: TxStatusName | string): string {
  if (!status) return 'PENDING';
  return status.toUpperCase();
}

export function formatApprovalStatusLabel(status?: string): string {
  if (!status) return 'pending review';
  return status.replace(/_/g, ' ');
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function toIsoDate(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return d.toISOString().split('T')[0];
}
