import type { RegisterBatchInput } from '../types';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDate(value?: string): boolean {
  if (!value || !ISO_DATE_RE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

export function validateBatchRegistration(
  input: Pick<RegisterBatchInput, 'manufacturingDate' | 'expiryDate' | 'quantity'>,
  options?: { requireExpiry?: boolean }
): string | null {
  if (input.manufacturingDate && !isValidIsoDate(input.manufacturingDate)) {
    return 'Manufacturing date must be in yyyy-mm-dd format.';
  }
  if (options?.requireExpiry && !input.expiryDate) {
    return 'Expiry date is required for the selected product category.';
  }
  if (input.expiryDate && !isValidIsoDate(input.expiryDate)) {
    return 'Expiry date must be in yyyy-mm-dd format.';
  }
  if (input.manufacturingDate && input.expiryDate && input.expiryDate < input.manufacturingDate) {
    return 'Expiry date must be on or after the manufacturing date.';
  }
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    return 'Batch quantity must be greater than 0.';
  }
  return null;
}

export function validateRecordEventInput(input: { quantity?: number }): string | null {
  if (input.quantity !== undefined && (!Number.isFinite(input.quantity) || input.quantity <= 0)) {
    return 'Event quantity must be greater than 0 when provided.';
  }
  return null;
}
