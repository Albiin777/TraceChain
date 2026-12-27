import { InventoryItem, InventoryRow, PricingSlab, Product } from '../types';
import { getTodayISO, isExpired } from './dateUtils';

const MS_PER_DAY = 1000 * 60 * 60 * 24;

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function shortUuid(id?: string): string {
  return id ? id.slice(0, 8) : '—';
}

function parseDateMs(dateStr: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((dateStr || '').trim());
  if (match) {
    return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return NaN;
  return Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate());
}

/**
 * remainingLife r = (expiryDate - today) / (expiryDate - manufacturingDate), clamped 0..1
 */
export function calculateRemainingLife(
  manufacturingDate?: string,
  expiryDate?: string,
  today: string = getTodayISO()
): number {
  if (!expiryDate || !manufacturingDate) {
    return 1;
  }
  if (isExpired(expiryDate, today)) {
    return 0;
  }

  const mfgMs = parseDateMs(manufacturingDate);
  const expMs = parseDateMs(expiryDate);
  const todayMs = parseDateMs(today);

  if (Number.isNaN(mfgMs) || Number.isNaN(expMs) || Number.isNaN(todayMs)) {
    return 0;
  }

  const totalSpan = expMs - mfgMs;
  if (totalSpan <= 0) {
    return 0;
  }

  const remaining = (expMs - todayMs) / totalSpan;
  return Math.max(0, Math.min(1, Math.round(remaining * 10000) / 10000));
}

export interface EvaluatedPricing {
  remainingLife: number;
  pricingStatus: string;
  discountPercent: number;
  currentPrice: number;
  expired: boolean;
}

const DEFAULT_FALLBACK_SLABS: PricingSlab[] = [
  {
    slabId: 'default-normal',
    minRemainingLife: 0.3,
    maxRemainingLife: 1.0,
    discountPercent: 0,
    statusLabel: 'Normal',
    isActive: true,
  },
  {
    slabId: 'default-near-expiry',
    minRemainingLife: 0.1,
    maxRemainingLife: 0.3,
    discountPercent: 15,
    statusLabel: 'Near expiry',
    isActive: true,
  },
  {
    slabId: 'default-critical',
    minRemainingLife: 0.0,
    maxRemainingLife: 0.1,
    discountPercent: 30,
    statusLabel: 'Critical',
    isActive: true,
  },
];

function matchesSlab(remainingLife: number, slab: PricingSlab): boolean {
  if (slab.maxRemainingLife >= 1) {
    return remainingLife >= slab.minRemainingLife && remainingLife <= slab.maxRemainingLife;
  }
  return remainingLife >= slab.minRemainingLife && remainingLife < slab.maxRemainingLife;
}

export function evaluatePricing(
  product: Pick<Product, 'manufacturingDate' | 'expiryDate' | 'basePrice' | 'category' | 'status'>,
  slabs: PricingSlab[] = DEFAULT_FALLBACK_SLABS,
  today: string = getTodayISO()
): EvaluatedPricing {
  const expired = product.expiryDate
    ? isExpired(product.expiryDate, today) || product.status === 'EXPIRED'
    : product.status === 'EXPIRED';
  if (expired) {
    return {
      remainingLife: 0,
      pricingStatus: 'EXPIRED',
      discountPercent: 0,
      currentPrice: round2(product.basePrice),
      expired: true,
    };
  }

  if (!product.expiryDate) {
    return {
      remainingLife: 1,
      pricingStatus: 'Standard',
      discountPercent: 0,
      currentPrice: round2(product.basePrice),
      expired: false,
    };
  }

  const remainingLife = calculateRemainingLife(
    product.manufacturingDate,
    product.expiryDate,
    today
  );

  const activeSlabs = slabs.filter((s) => s.isActive);
  const categorySpecific = activeSlabs.filter(
    (s) => s.category && product.category && s.category.toLowerCase() === product.category.toLowerCase()
  );
  const candidatePool = categorySpecific.length > 0 ? categorySpecific : activeSlabs.filter((s) => !s.category);

  const matched = candidatePool
    .filter((s) => matchesSlab(remainingLife, s))
    .sort((a, b) => b.discountPercent - a.discountPercent)[0];

  if (matched) {
    const discountPercent = round2(matched.discountPercent);
    const currentPrice = round2(product.basePrice * (1 - discountPercent / 100));
    return {
      remainingLife,
      pricingStatus: matched.statusLabel,
      discountPercent,
      currentPrice,
      expired: false,
    };
  }

  return {
    remainingLife,
    pricingStatus: 'Normal',
    discountPercent: 0,
    currentPrice: round2(product.basePrice),
    expired: false,
  };
}

export function buildInventoryRow(
  item: InventoryItem,
  product: Product,
  slabs: PricingSlab[],
  today: string = getTodayISO()
): InventoryRow {
  const evaluated = evaluatePricing(product, slabs, today);
  return {
    ...item,
    product,
    remainingLife: evaluated.remainingLife,
    pricingStatus: evaluated.pricingStatus,
    discountPercent: evaluated.discountPercent,
    currentPrice: evaluated.currentPrice,
  };
}

/**
 * FEFO allocation: order inventory rows by expiryDate ASC, skip expired and quantity 0.
 * FIFO fallback orders by product.createdAt ASC when expiryDates match.
 */
export function allocateFefoInventory(
  rows: InventoryRow[],
  requestedQuantity: number,
  today: string = getTodayISO()
): {
  allocations: { row: InventoryRow; quantity: number }[];
  isFullySatisfied: boolean;
  unfulfilledQuantity: number;
} {
  if (requestedQuantity <= 0) {
    return { allocations: [], isFullySatisfied: true, unfulfilledQuantity: 0 };
  }

  const eligible = rows
    .filter(
      (r) =>
        r.quantity > 0 &&
        !(r.product.expiryDate && isExpired(r.product.expiryDate, today)) &&
        r.product.status !== 'EXPIRED' &&
        r.pricingStatus !== 'EXPIRED'
    )
    .sort((a, b) => {
      const expA = a.product.expiryDate ? parseDateMs(a.product.expiryDate) : Number.POSITIVE_INFINITY;
      const expB = b.product.expiryDate ? parseDateMs(b.product.expiryDate) : Number.POSITIVE_INFINITY;
      if (expA !== expB) return expA - expB;
      return new Date(a.product.createdAt).getTime() - new Date(b.product.createdAt).getTime();
    });

  let remaining = requestedQuantity;
  const allocations: { row: InventoryRow; quantity: number }[] = [];

  for (const row of eligible) {
    if (remaining <= 0) break;
    const take = Math.min(row.quantity, remaining);
    allocations.push({ row, quantity: take });
    remaining -= take;
  }

  return {
    allocations,
    isFullySatisfied: remaining === 0,
    unfulfilledQuantity: Math.max(0, remaining),
  };
}

export function daysBetween(startDate: string, endDate: string): number {
  const s = parseDateMs(startDate);
  const e = parseDateMs(endDate);
  if (Number.isNaN(s) || Number.isNaN(e)) return 0;
  return Math.max(0, Math.ceil((e - s) / MS_PER_DAY));
}

export function formatINR(val: number): string {
  const rounded = round2(val);
  const isWhole = Math.abs(rounded - Math.round(rounded)) < 0.001;
  const [intPart, decPart] = (isWhole ? Math.round(rounded).toString() : rounded.toFixed(2)).split('.');
  const lastThree = intPart.substring(intPart.length - 3);
  const otherNumbers = intPart.substring(0, intPart.length - 3);
  const formattedInt =
    otherNumbers !== ''
      ? otherNumbers.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + lastThree
      : lastThree;
  return decPart ? `₹ ${formattedInt}.${decPart}` : `₹ ${formattedInt}`;
}
