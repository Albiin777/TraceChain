export interface DashboardMetrics {
  totalProducts: number;
  totalInventoryUnits: number;
  activeBatches: number;
  todaysSales: number;
  totalStockValue: number;
  lastUpdated: string;
}

export interface TrendPoint {
  day: string;
  sales: number;
  stockIn: number;
  stockOut: number;
}

export interface DonutSlice {
  name: string;
  value: number;
  color: string;
  percentage: string;
}

export interface TopSellingItem {
  productId: string;
  name: string;
  unitsSold: number;
  fillPct: string;
  revenue: number;
  category: string;
}

export interface AttentionRow {
  productId: string;
  productName: string;
  quantity: number;
  expiryDate: string;
  daysLeft: number;
  pricingStatus: string;
  remainingLife: number;
}

export interface CategoryDistributionPoint {
  name: string;
  value: number;
  color: string;
}

export interface ProductSalesPoint {
  name: string;
  sales: number;
  units: number;
}

export interface DemandForecastPoint {
  day: string;
  actualAverage: number;
  forecasted: number;
}

export interface WastageStats {
  totalStockValue: number;
  nearExpiryAtRiskValue: number;
  totalWastedValue: number;
  totalWastedUnits: number;
  fefoWastageMitigationPct: number;
  wastagePreventedValue: number;
  ledgerAuditedMovements: number;
  donutData: DonutSlice[];
  attentionBatches: AttentionRow[];
}

export interface SalesStats {
  totalRevenue: number;
  totalUnitsSold: number;
  totalDiscountsGiven: number;
  billCount: number;
  trendData7d: TrendPoint[];
  trendData30d: TrendPoint[];
  topProducts: TopSellingItem[];
  productSalesData: ProductSalesPoint[];
  categoryData: CategoryDistributionPoint[];
  forecastData: DemandForecastPoint[];
}
