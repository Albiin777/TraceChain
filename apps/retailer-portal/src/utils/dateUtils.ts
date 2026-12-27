const MS_PER_DAY = 1000 * 60 * 60 * 24;

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function parseDateParts(dateStr: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((dateStr || '').trim());
  if (match) {
    return {
      year: Number(match[1]),
      month: Number(match[2]),
      day: Number(match[3]),
    };
  }
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return null;
  return {
    year: parsed.getUTCFullYear(),
    month: parsed.getUTCMonth() + 1,
    day: parsed.getUTCDate(),
  };
}

function toUtcMs(dateStr: string): number {
  const parts = parseDateParts(dateStr);
  if (!parts) return NaN;
  return Date.UTC(parts.year, parts.month - 1, parts.day);
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(days: number, baseDate: string = getTodayISO()): string {
  const baseMs = toUtcMs(baseDate);
  const startMs = Number.isNaN(baseMs) ? toUtcMs(getTodayISO()) : baseMs;
  const shifted = new Date(startMs + days * MS_PER_DAY);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isExpired(expiryDate?: string, today: string = getTodayISO()): boolean {
  if (!expiryDate) return false;
  const expMs = toUtcMs(expiryDate);
  const todayMs = toUtcMs(today);
  if (Number.isNaN(expMs) || Number.isNaN(todayMs)) return false;
  return expMs < todayMs;
}

export function daysToExpiry(expiryDate?: string, today: string = getTodayISO()): number {
  if (!expiryDate) return 0;
  const expMs = toUtcMs(expiryDate);
  const todayMs = toUtcMs(today);
  if (Number.isNaN(expMs) || Number.isNaN(todayMs)) return 0;
  if (expMs <= todayMs) return 0;
  return Math.ceil((expMs - todayMs) / MS_PER_DAY);
}

export function formatDate(dateStr?: string): string {
  if (!dateStr) return '—';
  const parts = parseDateParts(dateStr);
  if (!parts) return dateStr || '—';
  const monthLabel = SHORT_MONTHS[parts.month - 1] || 'Jan';
  return `${String(parts.day).padStart(2, '0')} ${monthLabel} ${parts.year}`;
}
