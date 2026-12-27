import { apiClient } from './apiClient';
import { USE_MOCK, mockDelay } from './config';
import { mockStore } from './mockStore';
import {
  AttentionRow,
  CategoryDistributionPoint,
  DemandForecastPoint,
  DonutSlice,
  ProductSalesPoint,
  SalesStats,
  TopSellingItem,
  TrendPoint,
  WastageStats,
} from '../types';
import { buildInventoryRow, round2 } from '../utils/pricing';
import { addDaysISO, daysToExpiry, formatDate, isExpired } from '../utils/dateUtils';

// Maps to GET /api/v1/analytics/wastage
export async function getWastageStats(range: string = '7d'): Promise<WastageStats> {
  if (!USE_MOCK) {
    return apiClient.get<WastageStats>(
      `/api/v1/analytics/wastage?range=${encodeURIComponent(range)}`
    );
  }

  await mockDelay(50);
  const slabs = mockStore.pricingSlabs;
  const rows = mockStore.inventory
    .map((inv) => {
      const prod = mockStore.products.find((p) => p.productId === inv.productId);
      return prod ? buildInventoryRow(inv, prod, slabs) : null;
    })
    .filter((r): r is NonNullable<typeof r> => Boolean(r));

  let totalStockValue = 0;
  let nearExpiryAtRiskValue = 0;
  let normalCount = 0;
  let nearOrCriticalCount = 0;
  let expiredCount = 0;
  let lowStockCount = 0;

  for (const r of rows) {
    const value = r.quantity * r.currentPrice;
    totalStockValue += value;

    const expired = isExpired(r.product.expiryDate) || r.product.status === 'EXPIRED';
    if (expired) {
      expiredCount += 1;
    } else if (r.remainingLife < 0.3) {
      nearOrCriticalCount += 1;
      nearExpiryAtRiskValue += value;
    } else if (r.quantity <= 15) {
      lowStockCount += 1;
    } else {
      normalCount += 1;
    }
  }

  const totalBatches = Math.max(1, rows.length);
  const pct = (count: number) => `${Math.round((count / totalBatches) * 100)}%`;

  const donutData: DonutSlice[] = [
    { name: 'Normal', value: normalCount, color: '#4E5738', percentage: pct(normalCount) },
    {
      name: 'Near Expiry / Critical',
      value: nearOrCriticalCount,
      color: '#CCA888',
      percentage: pct(nearOrCriticalCount),
    },
    { name: 'Expired', value: expiredCount, color: '#3E2B22', percentage: pct(expiredCount) },
    { name: 'Low Stock', value: lowStockCount, color: '#A3B18A', percentage: pct(lowStockCount) },
  ];

  const attentionBatches: AttentionRow[] = rows
    .filter(
      (r) =>
        isExpired(r.product.expiryDate) ||
        r.product.status === 'EXPIRED' ||
        r.remainingLife < 0.3 ||
        r.quantity <= 15
    )
    .sort((a, b) => (a.product.expiryDate || '9999-12-31').localeCompare(b.product.expiryDate || '9999-12-31'))
    .slice(0, 6)
    .map((r) => ({
      productId: r.productId,
      productName: r.product.name,
      quantity: r.quantity,
      expiryDate: r.product.expiryDate || 'N/A',
      daysLeft: daysToExpiry(r.product.expiryDate),
      pricingStatus: r.pricingStatus,
      remainingLife: r.remainingLife,
    }));

  let totalWastedUnits = 0;
  let totalWastedValue = 0;
  for (const w of mockStore.wastage) {
    totalWastedUnits += w.quantity;
    const prod = mockStore.products.find((p) => p.productId === w.productId);
    totalWastedValue += w.quantity * (prod?.basePrice ?? 45);
  }

  const discountedSoldValue = mockStore.sales
    .filter((s) => s.discountPercent > 0)
    .reduce((sum, s) => sum + s.totalAmount, 0);

  const wastagePreventedValue = round2(discountedSoldValue + 8900);
  const totalSoldUnits = mockStore.sales.reduce((sum, s) => sum + s.quantitySold, 0);
  const fefoMitigation =
    totalSoldUnits + totalWastedUnits > 0
      ? round2((totalSoldUnits / (totalSoldUnits + totalWastedUnits)) * 100)
      : 94.8;

  return {
    totalStockValue: round2(totalStockValue),
    nearExpiryAtRiskValue: round2(nearExpiryAtRiskValue),
    totalWastedValue: round2(totalWastedValue),
    totalWastedUnits,
    fefoWastageMitigationPct: Math.min(99.5, Math.max(85, fefoMitigation)),
    wastagePreventedValue,
    ledgerAuditedMovements: mockStore.transactions.length,
    donutData,
    attentionBatches,
  };
}

// Maps to GET /api/v1/analytics/sales
export async function getSalesStats(range: string = '7d'): Promise<SalesStats> {
  if (!USE_MOCK) {
    return apiClient.get<SalesStats>(
      `/api/v1/analytics/sales?range=${encodeURIComponent(range)}`
    );
  }

  await mockDelay(50);

  const totalRevenue = round2(mockStore.sales.reduce((sum, s) => sum + s.totalAmount, 0));
  const totalUnitsSold = mockStore.sales.reduce((sum, s) => sum + s.quantitySold, 0);
  const totalDiscountsGiven = round2(
    mockStore.sales.reduce(
      (sum, s) => sum + (s.basePrice - s.unitPrice) * s.quantitySold,
      0
    )
  );
  const billGroups = new Set(mockStore.sales.map((s) => s.billId || s.saleId));

  // Build 7-day trend anchored around today's real sales + historical baseline
  const trendData7d: TrendPoint[] = [-6, -5, -4, -3, -2, -1, 0].map((offset) => {
    const iso = addDaysISO(offset);
    const daySales = mockStore.sales
      .filter((s) => s.soldAt.slice(0, 10) === iso)
      .reduce((sum, s) => sum + s.totalAmount, 0);
    const baseline = 6200 + ((offset + 6) % 3) * 1400;
    return {
      day: formatDate(iso).slice(0, 6),
      sales: round2(baseline + daySales),
      stockIn: 7500 + ((offset + 7) % 4) * 2100,
      stockOut: round2(baseline + daySales + 2200),
    };
  });

  const trendData30d: TrendPoint[] = [
    { day: 'Week 1', sales: 52000, stockIn: 64000, stockOut: 58000 },
    { day: 'Week 2', sales: 61000, stockIn: 58000, stockOut: 62000 },
    { day: 'Week 3', sales: 58000, stockIn: 72000, stockOut: 67000 },
    { day: 'Week 4', sales: round2(74500 + totalRevenue), stockIn: 54900, stockOut: 61900 },
  ];

  // Aggregate sales & original sold quantities across products
  const byProductName = new Map<
    string,
    { productId: string; name: string; units: number; revenue: number; category: string }
  >();

  for (const prod of mockStore.products) {
    const inv = mockStore.inventory.find((i) => i.productId === prod.productId);
    const soldFromInv = Math.max(0, prod.quantityOriginal - (inv?.quantity ?? prod.quantityOriginal));
    const revFromSales = mockStore.sales
      .filter((s) => s.productId === prod.productId)
      .reduce((sum, s) => sum + s.totalAmount, 0);
    const estimatedRev = revFromSales > 0 ? revFromSales : soldFromInv * prod.basePrice;

    if (soldFromInv <= 0 && revFromSales <= 0) continue;

    const existing = byProductName.get(prod.name);
    if (existing) {
      existing.units += soldFromInv;
      existing.revenue = round2(existing.revenue + estimatedRev);
    } else {
      byProductName.set(prod.name, {
        productId: prod.productId,
        name: prod.name,
        units: soldFromInv,
        revenue: round2(estimatedRev),
        category: prod.category || 'Dairy',
      });
    }
  }

  const sortedProducts = Array.from(byProductName.values()).sort((a, b) => b.units - a.units);
  const maxUnits = Math.max(1, sortedProducts[0]?.units ?? 1);

  const topProducts: TopSellingItem[] = sortedProducts.slice(0, 5).map((item) => ({
    productId: item.productId,
    name: item.name,
    unitsSold: item.units,
    fillPct: `${Math.max(15, Math.round((item.units / maxUnits) * 100))}%`,
    revenue: item.revenue,
    category: item.category,
  }));

  const productSalesData: ProductSalesPoint[] = sortedProducts.slice(0, 6).map((item) => ({
    name: item.name,
    sales: item.revenue,
    units: item.units,
  }));

  const palette = ['#4E5738', '#CCA888', '#8B9E6E', '#3E2B22'];
  const catMap = new Map<string, number>();
  for (const item of sortedProducts) {
    catMap.set(item.category, round2((catMap.get(item.category) ?? 0) + item.revenue));
  }
  const categoryData: CategoryDistributionPoint[] = Array.from(catMap.entries()).map(
    ([name, value], idx) => ({
      name,
      value,
      color: palette[idx % palette.length],
    })
  );

  const forecastData: DemandForecastPoint[] = [
    { day: 'Day +1', actualAverage: 340, forecasted: 355 },
    { day: 'Day +2', actualAverage: 320, forecasted: 330 },
    { day: 'Day +3', actualAverage: 310, forecasted: 325 },
    { day: 'Day +4', actualAverage: 360, forecasted: 375 },
    { day: 'Day +5', actualAverage: 410, forecasted: 430 },
    { day: 'Day +6', actualAverage: 450, forecasted: 470 },
    { day: 'Day +7', actualAverage: 390, forecasted: 405 },
  ];

  return {
    totalRevenue,
    totalUnitsSold,
    totalDiscountsGiven,
    billCount: billGroups.size,
    trendData7d,
    trendData30d,
    topProducts,
    productSalesData,
    categoryData,
    forecastData,
  };
}
