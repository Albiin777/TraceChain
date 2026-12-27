import React, { useState, useMemo } from 'react';
import type {
  Organization,
  PortalEvent,
  PortalProduct,
  PortalTransaction,
  SalesRecord,
  Shipment,
} from '../types';
import { RoleGuard } from '../components/RoleGuard';
import { formatProductStatus, formatRoleLabel, shortUuid } from '../utils/formatters';
import {
  BarChart3,
  Download,
  Search,
  AlertTriangle,
  TrendingUp,
  Activity,
  Boxes,
  Database,
  ArrowUpRight,
} from 'lucide-react';

interface AnalyticsViewProps {
  products: PortalProduct[];
  shipments: Shipment[];
  events: PortalEvent[];
  transactions: PortalTransaction[];
  salesRecords: SalesRecord[];
  organizations: Organization[];
  onOpenProductDetails: (product: PortalProduct) => void;
  onSeedData: () => void;
  onNavigateHome?: () => void;
}

type ReportTab = 'sales_inventory' | 'wastage_expiry' | 'movement_activity' | 'demand_insights';

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  products,
  shipments,
  events,
  transactions,
  salesRecords,
  organizations,
  onOpenProductDetails,
  onSeedData,
  onNavigateHome,
}) => {
  const [activeTab, setActiveTab] = useState<ReportTab>('sales_inventory');
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const categories = useMemo(
    () => ['all', ...Array.from(new Set(products.map((p) => p.category || 'Uncategorized')))],
    [products]
  );

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const q = searchTerm.trim().toLowerCase();
      const cat = p.category || 'Uncategorized';
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.productId.toLowerCase().includes(q) ||
        p.manufacturingDetails.batchNumber.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q);
      const matchesCat = categoryFilter === 'all' || cat === categoryFilter;
      return matchesSearch && matchesCat;
    });
  }, [products, searchTerm, categoryFilter]);

  const downloadCsv = (filename: string, headers: string[], rows: (string | number)[][]) => {
    const escape = (val: string | number) => {
      const str = String(val ?? '');
      return `"${str.replace(/"/g, '""')}"`;
    };
    const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // --- FR22: Batch-wise Sales & Inventory Metrics ---
  const inventoryStats = useMemo(() => {
    let totalInitial = 0;
    let totalCurrent = 0;
    let totalSold = 0;
    let totalWasted = 0;
    let totalRevenue = 0;

    for (const p of filteredProducts) {
      totalInitial += p.quantityOriginal || 0;
      totalCurrent += p.currentQuantity || 0;
      totalSold += p.soldQuantity || 0;
      totalWasted += p.wastedQuantity || 0;
      totalRevenue += (p.soldQuantity || 0) * (p.basePrice || 25);
    }

    const sellThroughPct = totalInitial > 0 ? Math.round((totalSold / totalInitial) * 1000) / 10 : 0;
    return { totalInitial, totalCurrent, totalSold, totalWasted, totalRevenue, sellThroughPct };
  }, [filteredProducts]);

  // --- FR23: Wastage & Expiry Analysis ---
  const wastageExpiryAnalysis = useMemo(() => {
    const now = new Date();
    const msPerDay = 1000 * 60 * 60 * 24;

    const rows = filteredProducts.map((p) => {
      let daysToExpiry: number | null = null;
      let expiryBucket: 'expired' | 'expiring_30' | 'watchlist_90' | 'healthy' | 'none' = 'none';

      if (p.expiryDate) {
        const exp = new Date(p.expiryDate);
        daysToExpiry = Math.ceil((exp.getTime() - now.getTime()) / msPerDay);
        if (daysToExpiry < 0) expiryBucket = 'expired';
        else if (daysToExpiry <= 30) expiryBucket = 'expiring_30';
        else if (daysToExpiry <= 90) expiryBucket = 'watchlist_90';
        else expiryBucket = 'healthy';
      }

      const init = p.quantityOriginal || 1;
      const wastePct = Math.round(((p.wastedQuantity || 0) / init) * 1000) / 10;
      const lostValue = (p.wastedQuantity || 0) * (p.basePrice || 25);

      return {
        product: p,
        daysToExpiry,
        expiryBucket,
        wastePct,
        lostValue,
      };
    });

    const totalWastedUnits = rows.reduce((s, r) => s + (r.product.wastedQuantity || 0), 0);
    const totalProduced = rows.reduce((s, r) => s + (r.product.quantityOriginal || 0), 0);
    const overallWasteRate = totalProduced > 0 ? Math.round((totalWastedUnits / totalProduced) * 1000) / 10 : 0;
    const totalLostValue = rows.reduce((s, r) => s + r.lostValue, 0);

    const expiredBatches = rows.filter((r) => r.expiryBucket === 'expired');
    const expiringSoonBatches = rows.filter((r) => r.expiryBucket === 'expiring_30');
    const atRiskUnits = [...expiredBatches, ...expiringSoonBatches].reduce(
      (s, r) => s + (r.product.currentQuantity || 0),
      0
    );

    const causeTotals: Record<string, number> = {
      damage: 0,
      expiry_writeoff: 0,
      wastage: 0,
    };
    for (const p of filteredProducts) {
      for (const q of p.quantityHistory || []) {
        if (q.changeType in causeTotals) {
          causeTotals[q.changeType] += Math.abs(q.delta);
        }
      }
    }

    return {
      rows,
      totalWastedUnits,
      overallWasteRate,
      totalLostValue,
      expiredCount: expiredBatches.length,
      expiringSoonCount: expiringSoonBatches.length,
      atRiskUnits,
      causeTotals,
      bucketCounts: {
        expired: expiredBatches.length,
        expiring_30: expiringSoonBatches.length,
        watchlist_90: rows.filter((r) => r.expiryBucket === 'watchlist_90').length,
        healthy: rows.filter((r) => r.expiryBucket === 'healthy').length,
      },
    };
  }, [filteredProducts]);

  // --- FR24: Supply Chain Movement & Stakeholder Activity ---
  const movementActivity = useMemo(() => {
    const stageMap: Record<string, number> = {
      REGISTERED: 0,
      IN_TRANSIT: 0,
      IN_STORAGE: 0,
      AT_RETAILER: 0,
      SOLD: 0,
      EXPIRED: 0,
      WASTED: 0,
      RECALLED: 0,
    };

    for (const p of filteredProducts) {
      const key = p.status in stageMap ? p.status : 'IN_TRANSIT';
      stageMap[key] = (stageMap[key] || 0) + 1;
    }

    const totalTelemetryLogs = filteredProducts.reduce(
      (sum, p) => sum + (p.telemetryLogs?.length || 0),
      0
    );

    const orgNames = new Set<string>(organizations.map((o) => o.name));
    events.forEach((e) => e.recordedByOrg && orgNames.add(e.recordedByOrg));

    const stakeholderRows = Array.from(orgNames)
      .map((orgName) => {
        const orgMeta = organizations.find((o) => o.name === orgName);
        const orgEvents = events.filter((e) => e.recordedByOrg === orgName);
        const orgShipments = shipments.filter(
          (s) => s.senderOrg === orgName || s.receiverOrg === orgName || s.carrierOrg === orgName
        );
        const orgTelemetry = filteredProducts.reduce(
          (sum, p) => sum + (p.telemetryLogs || []).filter((t) => t.recordedByOrg === orgName).length,
          0
        );
        const orgQtyUpdates = filteredProducts.reduce(
          (sum, p) => sum + (p.quantityHistory || []).filter((q) => q.recordedByOrg === orgName).length,
          0
        );
        const lastActivity = orgEvents[0]?.eventTimestamp;

        return {
          orgName,
          role: orgMeta?.role || orgEvents[0]?.recordedByRole || 'PARTNER',
          approvalStatus: orgMeta?.status || 'approved',
          eventCount: orgEvents.length,
          shipmentCount: orgShipments.length,
          telemetryCount: orgTelemetry,
          qtyCount: orgQtyUpdates,
          lastActivity,
        };
      })
      .sort((a, b) => b.eventCount - a.eventCount);

    return {
      stageMap,
      totalTelemetryLogs,
      stakeholderRows,
    };
  }, [filteredProducts, organizations, events, shipments]);

  // --- FR25: Demand Insights & Historical Sales ---
  const demandInsights = useMemo(() => {
    const relevantProductIds = new Set(filteredProducts.map((p) => p.productId));
    const filteredSales = salesRecords.filter((s) => relevantProductIds.has(s.productId));

    const monthlyMap = new Map<string, { units: number; revenue: number; orders: number }>();
    for (const s of filteredSales) {
      const monthKey = (s.saleDate || '').slice(0, 7) || 'Unknown';
      const prev = monthlyMap.get(monthKey) || { units: 0, revenue: 0, orders: 0 };
      monthlyMap.set(monthKey, {
        units: prev.units + s.quantitySold,
        revenue: prev.revenue + s.totalRevenue,
        orders: prev.orders + 1,
      });
    }

    const monthlyTrend = Array.from(monthlyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, data]) => ({ month, ...data }));

    const maxMonthlyUnits = Math.max(1, ...monthlyTrend.map((m) => m.units));

    const categoryMap = new Map<string, { unitsSold: number; revenue: number; available: number }>();
    for (const p of filteredProducts) {
      const cat = p.category || 'Uncategorized';
      const prev = categoryMap.get(cat) || { unitsSold: 0, revenue: 0, available: 0 };
      categoryMap.set(cat, {
        unitsSold: prev.unitsSold + (p.soldQuantity || 0),
        revenue: prev.revenue + (p.soldQuantity || 0) * (p.basePrice || 25),
        available: prev.available + (p.currentQuantity || 0),
      });
    }
    const categoryDemand = Array.from(categoryMap.entries())
      .map(([category, d]) => ({ category, ...d }))
      .sort((a, b) => b.unitsSold - a.unitsSold);

    const now = new Date();
    const msPerDay = 1000 * 60 * 60 * 24;
    const skuInsights = filteredProducts
      .map((p) => {
        const mfg = new Date(p.manufacturingDate || p.createdAt);
        const ageDays = Math.max(14, Math.ceil((now.getTime() - mfg.getTime()) / msPerDay));
        const dailyVelocity = (p.soldQuantity || 0) / ageDays;
        const forecast30d = Math.round(dailyVelocity * 30);
        const daysOfStockLeft =
          dailyVelocity > 0 ? Math.round((p.currentQuantity || 0) / dailyVelocity) : null;

        let signal: 'High Demand — Restock' | 'Steady Demand' | 'Slow Moving' | 'Depleted' = 'Steady Demand';
        if (p.currentQuantity === 0 && p.soldQuantity > 0) signal = 'Depleted';
        else if (daysOfStockLeft !== null && daysOfStockLeft <= 21) signal = 'High Demand — Restock';
        else if (p.soldQuantity === 0 || (daysOfStockLeft !== null && daysOfStockLeft > 120)) signal = 'Slow Moving';

        return {
          product: p,
          dailyVelocity: Math.round(dailyVelocity * 100) / 100,
          forecast30d,
          daysOfStockLeft,
          signal,
        };
      })
      .sort((a, b) => b.forecast30d - a.forecast30d);

    const totalForecast30d = skuInsights.reduce((s, r) => s + r.forecast30d, 0);
    const totalSalesRevenue = filteredSales.reduce((s, r) => s + r.totalRevenue, 0);

    return {
      filteredSales,
      monthlyTrend,
      maxMonthlyUnits,
      categoryDemand,
      skuInsights,
      totalForecast30d,
      totalSalesRevenue,
    };
  }, [filteredProducts, salesRecords]);

  return (
    <RoleGuard
      allowedRoles={['MANUFACTURER', 'SUPPLIER', 'CARRIER', 'RETAILER']}
      sectionName="Supply Chain Analytics & Reporting"
      onNavigateHome={onNavigateHome}
    >
      {products.length === 0 ? (
        <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg p-12 text-center space-y-4">
          <BarChart3 className="w-10 h-10 text-[#747E67] mx-auto" />
          <div>
            <h2 className="text-base font-bold text-[#1B1713]">Analytics & Reporting Ready</h2>
            <p className="text-xs text-[#837A72] max-w-md mx-auto mt-1">
              No batch records or sales events exist yet. Register products or load the multi-stage demo dataset to generate FR22–FR25 reports.
            </p>
          </div>
          <button
            onClick={onSeedData}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#747E67] hover:bg-[#5E6752] text-[#FFFFFF] text-xs font-semibold"
          >
            <Database className="w-4 h-4" />
            Load Demo Supply Chain & Sales Dataset
          </button>
        </div>
      ) : (
        <div className="space-y-6 pb-12">
          {/* Header & Controls */}
          <div className="space-y-4 border-b border-[#DDD4C8]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h1 className="text-xl font-bold tracking-tight text-[#1B1713]">
                  Supply Chain Analytics & Reporting
                </h1>
                <p className="text-xs text-[#837A72] mt-0.5">
                  Batch inventory, wastage & expiry intelligence, movement telemetry, and demand forecasting
                </p>
              </div>
            </div>

            {/* Underline Report Section Tabs */}
            <div className="flex items-center gap-6 overflow-x-auto text-xs font-medium -mb-px">
              <button
                onClick={() => setActiveTab('sales_inventory')}
                className={`pb-2.5 border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === 'sales_inventory'
                    ? 'border-[#3E2B22] text-[#1B1713] font-semibold'
                    : 'border-transparent text-[#837A72] hover:text-[#1B1713]'
                }`}
              >
                Sales & Inventory (FR22)
              </button>
              <button
                onClick={() => setActiveTab('wastage_expiry')}
                className={`pb-2.5 border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === 'wastage_expiry'
                    ? 'border-[#3E2B22] text-[#1B1713] font-semibold'
                    : 'border-transparent text-[#837A72] hover:text-[#1B1713]'
                }`}
              >
                Wastage & Expiry (FR23)
              </button>
              <button
                onClick={() => setActiveTab('movement_activity')}
                className={`pb-2.5 border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === 'movement_activity'
                    ? 'border-[#3E2B22] text-[#1B1713] font-semibold'
                    : 'border-transparent text-[#837A72] hover:text-[#1B1713]'
                }`}
              >
                Movement & Activity (FR24)
              </button>
              <button
                onClick={() => setActiveTab('demand_insights')}
                className={`pb-2.5 border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === 'demand_insights'
                    ? 'border-[#3E2B22] text-[#1B1713] font-semibold'
                    : 'border-transparent text-[#837A72] hover:text-[#1B1713]'
                }`}
              >
                Demand Insights (FR25)
              </button>
            </div>
          </div>

          {/* Shared Search & Category Filter Bar */}
          <div className="bg-[#FFFFFF] p-3.5 rounded-lg border border-[#DDD4C8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-[#837A72] absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Filter reports by product name, batch #, SKU, or ID..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-[#DDD4C8] rounded-lg bg-[#F6F2EA]/40 text-[#1B1713]"
              />
            </div>

            <div className="flex items-center gap-2.5">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="text-xs border border-[#DDD4C8] rounded-lg px-2.5 py-1.5 bg-[#FFFFFF] text-[#1B1713]"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c === 'all' ? 'All Categories' : c}
                  </option>
                ))}
              </select>

              {activeTab === 'sales_inventory' && (
                <button
                  onClick={() =>
                    downloadCsv(
                      'tracechain-fr22-batch-sales-inventory.csv',
                      ['Product ID', 'Product Name', 'Batch #', 'Category', 'Initial Qty', 'Available Qty', 'Sold Qty', 'Wasted Qty', 'Unit', 'Revenue USD', 'Status'],
                      filteredProducts.map((p) => [
                        p.productId,
                        p.name,
                        p.manufacturingDetails.batchNumber,
                        p.category || 'Uncategorized',
                        p.quantityOriginal,
                        p.currentQuantity,
                        p.soldQuantity,
                        p.wastedQuantity,
                        p.unit,
                        ((p.soldQuantity || 0) * (p.basePrice || 25)).toFixed(2),
                        p.status,
                      ])
                    )
                  }
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EADDD0] hover:bg-[#DDD4C8] text-[#1B1713] text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
              )}

              {activeTab === 'wastage_expiry' && (
                <button
                  onClick={() =>
                    downloadCsv(
                      'tracechain-fr23-wastage-expiry.csv',
                      ['Product ID', 'Product Name', 'Batch #', 'Expiry Date', 'Days To Expiry', 'Initial Qty', 'Remaining Qty', 'Wasted Qty', 'Wastage %', 'Lost Value USD'],
                      wastageExpiryAnalysis.rows.map((r) => [
                        r.product.productId,
                        r.product.name,
                        r.product.manufacturingDetails.batchNumber,
                        r.product.expiryDate || 'N/A',
                        r.daysToExpiry ?? 'N/A',
                        r.product.quantityOriginal,
                        r.product.currentQuantity,
                        r.product.wastedQuantity,
                        `${r.wastePct}%`,
                        r.lostValue.toFixed(2),
                      ])
                    )
                  }
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EADDD0] hover:bg-[#DDD4C8] text-[#1B1713] text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
              )}

              {activeTab === 'movement_activity' && (
                <button
                  onClick={() =>
                    downloadCsv(
                      'tracechain-fr24-stakeholder-activity.csv',
                      ['Organization', 'Role', 'Status', 'Audit Events', 'Shipments Handled', 'Telemetry Logs', 'Qty Updates'],
                      movementActivity.stakeholderRows.map((s) => [
                        s.orgName,
                        formatRoleLabel(s.role),
                        s.approvalStatus,
                        s.eventCount,
                        s.shipmentCount,
                        s.telemetryCount,
                        s.qtyCount,
                      ])
                    )
                  }
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EADDD0] hover:bg-[#DDD4C8] text-[#1B1713] text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
              )}

              {activeTab === 'demand_insights' && (
                <button
                  onClick={() =>
                    downloadCsv(
                      'tracechain-fr25-demand-insights.csv',
                      ['Product ID', 'Product Name', 'Category', 'Sold Units', 'Available Stock', 'Daily Velocity', '30d Forecast Units', 'Signal'],
                      demandInsights.skuInsights.map((d) => [
                        d.product.productId,
                        d.product.name,
                        d.product.category || 'Uncategorized',
                        d.product.soldQuantity,
                        d.product.currentQuantity,
                        d.dailyVelocity,
                        d.forecast30d,
                        d.signal,
                      ])
                    )
                  }
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EADDD0] hover:bg-[#DDD4C8] text-[#1B1713] text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
              )}
            </div>
          </div>

          {/* ================= TAB 1: FR22 SALES & INVENTORY ================= */}
          {activeTab === 'sales_inventory' && (
            <div className="space-y-6">
              <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg grid grid-cols-2 md:grid-cols-5 divide-y md:divide-y-0 md:divide-x divide-[#EADDD0]">
                <div className="p-4">
                  <div className="text-[11px] font-medium text-[#837A72]">Total Produced</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#1B1713] mt-1">
                    {inventoryStats.totalInitial.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-[#837A72] mt-1">Across {filteredProducts.length} batches</div>
                </div>
                <div className="p-4">
                  <div className="text-[11px] font-medium text-[#837A72]">Current Inventory</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#747E67] mt-1">
                    {inventoryStats.totalCurrent.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-[#837A72] mt-1">Active stock across nodes</div>
                </div>
                <div className="p-4">
                  <div className="text-[11px] font-medium text-[#837A72]">Total Units Sold</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#1B1713] mt-1">
                    {inventoryStats.totalSold.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-[#747E67] mt-1">POS verified sales</div>
                </div>
                <div className="p-4">
                  <div className="text-[11px] font-medium text-[#837A72]">Sell-Through Rate</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#747E67] mt-1">
                    {inventoryStats.sellThroughPct}%
                  </div>
                  <div className="text-[10px] text-[#837A72] mt-1">Sold vs. initial batch</div>
                </div>
                <div className="p-4 col-span-2 md:col-span-1">
                  <div className="text-[11px] font-medium text-[#837A72]">Gross Batch Revenue</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#3E2B22] mt-1">
                    ${inventoryStats.totalRevenue.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-[#837A72] mt-1">Realized consumer value</div>
                </div>
              </div>

              {/* Visual Batch Stock Composition Bars */}
              <div className="bg-[#FFFFFF] p-5 rounded-lg border border-[#DDD4C8] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-[#1B1713] flex items-center gap-1.5">
                      <Boxes className="w-4 h-4 text-[#747E67]" />
                      Batch Allocation Breakdown (Sold vs. Available vs. Wasted)
                    </h2>
                    <p className="text-[11px] text-[#837A72]">
                      Proportional distribution of every registered batch from origin to POS sale
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-[11px] text-[#3E2B22]">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#747E67]" /> Sold
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#A9D1AB]" /> Available
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#3E2B22]" /> Wasted
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  {filteredProducts.map((p) => {
                    const total = Math.max(1, p.quantityOriginal);
                    const soldPct = (p.soldQuantity / total) * 100;
                    const availPct = (p.currentQuantity / total) * 100;
                    const wastePct = (p.wastedQuantity / total) * 100;
                    return (
                      <div key={p.productId} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <button
                            onClick={() => onOpenProductDetails(p)}
                            className="font-semibold text-[#1B1713] hover:text-[#747E67] text-left truncate max-w-md"
                          >
                            {p.name}{' '}
                            <span className="font-mono font-normal text-[#837A72]">
                              (#{p.manufacturingDetails.batchNumber})
                            </span>
                          </button>
                          <span className="font-mono text-[11px] text-[#3E2B22] tabular-nums">
                            {p.soldQuantity} sold · {p.currentQuantity} left · {p.wastedQuantity} loss ({p.unit})
                          </span>
                        </div>
                        <div className="h-3 w-full bg-[#F6F2EA] rounded-md overflow-hidden flex border border-[#EADDD0]">
                          {soldPct > 0 && (
                            <div style={{ width: `${soldPct}%` }} className="bg-[#747E67] h-full" />
                          )}
                          {availPct > 0 && (
                            <div style={{ width: `${availPct}%` }} className="bg-[#A9D1AB] h-full" />
                          )}
                          {wastePct > 0 && (
                            <div style={{ width: `${wastePct}%` }} className="bg-[#3E2B22] h-full" />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Batch-wise Sales & Inventory Table */}
              <div className="bg-[#FFFFFF] rounded-lg border border-[#DDD4C8] overflow-hidden">
                <div className="px-5 py-3.5 bg-[#F6F2EA] border-b border-[#EADDD0] flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#1B1713]">Batch-Wise Sales & Inventory Ledger</h3>
                  <span className="text-xs text-[#837A72] font-mono">{filteredProducts.length} batches</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F6F2EA]/60 text-[#3E2B22] border-b border-[#DDD4C8]">
                      <tr>
                        <th className="py-2.5 px-4 font-semibold">Batch & Product</th>
                        <th className="py-2.5 px-4 font-semibold">Current Holder</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Initial</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Available</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Sold</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Wasted</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Sales Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EADDD0]">
                      {filteredProducts.map((p) => (
                        <tr key={p.productId} className="hover:bg-[#F6F2EA]/50">
                          <td className="py-3 px-4">
                            <button
                              onClick={() => onOpenProductDetails(p)}
                              className="font-semibold text-[#1B1713] hover:text-[#747E67] flex items-center gap-1"
                            >
                              {p.name}
                              <ArrowUpRight className="w-3 h-3" />
                            </button>
                            <div className="font-mono text-[11px] text-[#837A72]">
                              {shortUuid(p.productId)} · #{p.manufacturingDetails.batchNumber}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-[#3E2B22]">
                            <div>{p.currentHolderOrg}</div>
                            <div className="text-[10px] text-[#837A72] capitalize">
                              {formatRoleLabel(p.currentHolderRole)} · {formatProductStatus(p.status)}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#1B1713]">
                            {p.quantityOriginal} {p.unit}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#747E67]">
                            {p.currentQuantity} {p.unit}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#1B1713]">
                            {p.soldQuantity}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#3E2B22]">
                            {p.wastedQuantity}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#1B1713]">
                            ${((p.soldQuantity || 0) * (p.basePrice || 25)).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB 2: FR23 WASTAGE & EXPIRY ================= */}
          {activeTab === 'wastage_expiry' && (
            <div className="space-y-6">
              <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[#EADDD0]">
                <div className="p-4">
                  <div className="text-[11px] font-medium text-[#837A72]">Total Wasted / Lost</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#3E2B22] mt-1">
                    {wastageExpiryAnalysis.totalWastedUnits.toLocaleString()} units
                  </div>
                  <div className="text-[10px] text-[#837A72] mt-1">
                    {wastageExpiryAnalysis.overallWasteRate}% of total produced
                  </div>
                </div>
                <div className="p-4">
                  <div className="text-[11px] font-medium text-[#837A72]">Wastage Value Loss</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#1B1713] mt-1">
                    ${wastageExpiryAnalysis.totalLostValue.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-[#837A72] mt-1">Damage + expiry write-offs</div>
                </div>
                <div className="p-4">
                  <div className="text-[11px] font-medium text-[#837A72]">Expired / Expiring ≤30d</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#3E2B22] mt-1">
                    {wastageExpiryAnalysis.expiredCount} / {wastageExpiryAnalysis.expiringSoonCount}
                  </div>
                  <div className="text-[10px] text-[#837A72] mt-1">Batches requiring urgent action</div>
                </div>
                <div className="p-4">
                  <div className="text-[11px] font-medium text-[#837A72]">Units at Expiry Risk</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#747E67] mt-1">
                    {wastageExpiryAnalysis.atRiskUnits.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-[#837A72] mt-1">Remaining stock expiring ≤30d</div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-[#FFFFFF] p-5 rounded-lg border border-[#DDD4C8] space-y-3">
                  <h3 className="text-sm font-bold text-[#1B1713]">Expiry Horizon Distribution</h3>
                  <div className="space-y-2.5 text-xs">
                    {[
                      { label: 'Expired (< 0 days)', count: wastageExpiryAnalysis.bucketCounts.expired, color: 'bg-[#3E2B22]' },
                      { label: 'Critical Window (0–30 days)', count: wastageExpiryAnalysis.bucketCounts.expiring_30, color: 'bg-[#837A72]' },
                      { label: 'Watchlist (31–90 days)', count: wastageExpiryAnalysis.bucketCounts.watchlist_90, color: 'bg-[#EADDD0]' },
                      { label: 'Healthy Shelf Life (> 90 days)', count: wastageExpiryAnalysis.bucketCounts.healthy, color: 'bg-[#A9D1AB]' },
                    ].map((item) => {
                      const pct = filteredProducts.length > 0 ? Math.round((item.count / filteredProducts.length) * 100) : 0;
                      return (
                        <div key={item.label} className="space-y-1">
                          <div className="flex justify-between">
                            <span className="text-[#1B1713] font-medium">{item.label}</span>
                            <span className="font-mono tabular-nums text-[#3E2B22]">
                              {item.count} batches ({pct}%)
                            </span>
                          </div>
                          <div className="h-2.5 bg-[#F6F2EA] rounded overflow-hidden border border-[#EADDD0]">
                            <div style={{ width: `${pct}%` }} className={`${item.color} h-full`} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="bg-[#FFFFFF] p-5 rounded-lg border border-[#DDD4C8] space-y-3">
                  <h3 className="text-sm font-bold text-[#1B1713]">Wastage & Loss by Root Cause</h3>
                  <div className="space-y-2.5 text-xs">
                    {[
                      { label: 'Expiry Write-Offs', units: wastageExpiryAnalysis.causeTotals.expiry_writeoff, color: 'bg-[#3E2B22]' },
                      { label: 'Transit & Handling Damage', units: wastageExpiryAnalysis.causeTotals.damage, color: 'bg-[#837A72]' },
                      { label: 'Spoilage / QA Wastage', units: wastageExpiryAnalysis.causeTotals.wastage, color: 'bg-[#747E67]' },
                    ].map((c) => {
                      const maxUnits = Math.max(1, wastageExpiryAnalysis.totalWastedUnits);
                      const pct = Math.round((c.units / maxUnits) * 100);
                      return (
                        <div key={c.label} className="space-y-1">
                          <div className="flex justify-between">
                            <span className="text-[#1B1713] font-medium">{c.label}</span>
                            <span className="font-mono tabular-nums text-[#3E2B22]">
                              {c.units} units ({pct}%)
                            </span>
                          </div>
                          <div className="h-2.5 bg-[#F6F2EA] rounded overflow-hidden border border-[#EADDD0]">
                            <div style={{ width: `${pct}%` }} className={`${c.color} h-full`} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="bg-[#FFFFFF] rounded-lg border border-[#DDD4C8] overflow-hidden">
                <div className="px-5 py-3.5 bg-[#F6F2EA] border-b border-[#EADDD0]">
                  <h3 className="text-sm font-bold text-[#1B1713]">Batch Expiry Risk & Wastage Register</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F6F2EA]/60 text-[#3E2B22] border-b border-[#DDD4C8]">
                      <tr>
                        <th className="py-2.5 px-4 font-semibold">Batch & Product</th>
                        <th className="py-2.5 px-4 font-semibold">Expiry Date</th>
                        <th className="py-2.5 px-4 font-semibold">Shelf Life Window</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Remaining</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Wasted</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Loss Rate</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Lost Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EADDD0]">
                      {wastageExpiryAnalysis.rows.map(({ product: p, daysToExpiry, expiryBucket, wastePct, lostValue }) => (
                        <tr key={p.productId} className="hover:bg-[#F6F2EA]/50">
                          <td className="py-3 px-4">
                            <button
                              onClick={() => onOpenProductDetails(p)}
                              className="font-semibold text-[#1B1713] hover:text-[#747E67]"
                            >
                              {p.name}
                            </button>
                            <div className="font-mono text-[11px] text-[#837A72]">#{p.manufacturingDetails.batchNumber}</div>
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-[#1B1713]">{p.expiryDate || 'N/A'}</td>
                          <td className="py-3 px-4">
                            {expiryBucket === 'expired' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#3E2B22] text-[#F6F2EA] text-[11px] font-medium">
                                <AlertTriangle className="w-3 h-3" />
                                Expired ({Math.abs(daysToExpiry || 0)}d ago)
                              </span>
                            ) : expiryBucket === 'expiring_30' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#EADDD0] text-[#3E2B22] text-[11px] font-semibold">
                                Expiring in {daysToExpiry}d
                              </span>
                            ) : expiryBucket === 'healthy' || expiryBucket === 'watchlist_90' ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#A9D1AB] text-[#1B1713] text-[11px] font-medium">
                                {daysToExpiry}d remaining
                              </span>
                            ) : (
                              <span className="text-[#837A72]">Unspecified</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#1B1713]">
                            {p.currentQuantity} {p.unit}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#3E2B22]">
                            {p.wastedQuantity}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#1B1713]">
                            {wastePct}%
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#3E2B22]">
                            ${lostValue.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB 3: FR24 MOVEMENT & STAKEHOLDER ACTIVITY ================= */}
          {activeTab === 'movement_activity' && (
            <div className="space-y-6">
              <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[#EADDD0]">
                <div className="p-4">
                  <div className="text-[11px] font-medium text-[#837A72]">Total Shipments</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#1B1713] mt-1">
                    {shipments.length}
                  </div>
                  <div className="text-[10px] text-[#837A72] mt-1">Tracked custody manifests</div>
                </div>
                <div className="p-4">
                  <div className="text-[11px] font-medium text-[#837A72]">Lifecycle Events</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#747E67] mt-1">
                    {events.length}
                  </div>
                  <div className="text-[10px] text-[#837A72] mt-1">Immutable audit trail logs</div>
                </div>
                <div className="p-4">
                  <div className="text-[11px] font-medium text-[#837A72]">Telemetry Checkpoints</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#3E2B22] mt-1">
                    {movementActivity.totalTelemetryLogs}
                  </div>
                  <div className="text-[10px] text-[#837A72] mt-1">Temp & storage readings</div>
                </div>
                <div className="p-4">
                  <div className="text-[11px] font-medium text-[#837A72]">Blockchain TXs</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#1B1713] mt-1">
                    {transactions.length}
                  </div>
                  <div className="text-[10px] text-[#837A72] mt-1">Confirmed on ledger</div>
                </div>
              </div>

              <div className="bg-[#FFFFFF] rounded-lg border border-[#DDD4C8] overflow-hidden">
                <div className="px-5 py-3.5 bg-[#F6F2EA] border-b border-[#EADDD0]">
                  <h3 className="text-sm font-bold text-[#1B1713] flex items-center gap-1.5">
                    <Activity className="w-4 h-4 text-[#747E67]" />
                    Current Batch Distribution Across Supply Chain Stages
                  </h3>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-y divide-[#EADDD0] text-xs">
                  {Object.entries(movementActivity.stageMap).map(([stage, count]) => (
                    <div key={stage} className="p-4">
                      <div className="text-[11px] text-[#837A72] capitalize">{formatProductStatus(stage)}</div>
                      <div className="text-xl font-bold font-mono tabular-nums text-[#1B1713] mt-1">{count}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-[#FFFFFF] rounded-lg border border-[#DDD4C8] overflow-hidden">
                <div className="px-5 py-3.5 bg-[#F6F2EA] border-b border-[#EADDD0]">
                  <h3 className="text-sm font-bold text-[#1B1713]">Stakeholder Activity & Custody Report</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F6F2EA]/60 text-[#3E2B22] border-b border-[#DDD4C8]">
                      <tr>
                        <th className="py-2.5 px-4 font-semibold">Organization</th>
                        <th className="py-2.5 px-4 font-semibold">Role</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Audit Events</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Shipments</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Telemetry Logs</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Qty Logs</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Last Activity</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EADDD0]">
                      {movementActivity.stakeholderRows.map((row) => (
                        <tr key={row.orgName} className="hover:bg-[#F6F2EA]/50">
                          <td className="py-3 px-4 font-semibold text-[#1B1713]">{row.orgName}</td>
                          <td className="py-3 px-4 text-[#747E67] font-medium">{formatRoleLabel(row.role)}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#1B1713]">{row.eventCount}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#1B1713]">{row.shipmentCount}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#1B1713]">{row.telemetryCount}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#1B1713]">{row.qtyCount}</td>
                          <td className="py-3 px-4 text-right font-mono text-[11px] text-[#837A72]">
                            {row.lastActivity ? new Date(row.lastActivity).toLocaleDateString() : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB 4: FR25 DEMAND INSIGHTS ================= */}
          {activeTab === 'demand_insights' && (
            <div className="space-y-6">
              <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[#EADDD0]">
                <div className="p-4">
                  <div className="text-[11px] font-medium text-[#837A72]">Recorded POS Transactions</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#1B1713] mt-1">
                    {demandInsights.filteredSales.length}
                  </div>
                  <div className="text-[10px] text-[#837A72] mt-1">Historical sales events</div>
                </div>
                <div className="p-4">
                  <div className="text-[11px] font-medium text-[#837A72]">Historical Sales Value</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#747E67] mt-1">
                    ${demandInsights.totalSalesRevenue.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-[#837A72] mt-1">Cumulative retail demand</div>
                </div>
                <div className="p-4">
                  <div className="text-[11px] font-medium text-[#837A72]">Projected 30d Demand</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#3E2B22] mt-1">
                    {demandInsights.totalForecast30d.toLocaleString()} units
                  </div>
                  <div className="text-[10px] text-[#837A72] mt-1">Velocity-based projection</div>
                </div>
                <div className="p-4">
                  <div className="text-[11px] font-medium text-[#837A72]">Top Category</div>
                  <div className="text-lg font-bold text-[#1B1713] mt-1 truncate">
                    {demandInsights.categoryDemand[0]?.category || 'N/A'}
                  </div>
                  <div className="text-[10px] text-[#747E67] font-mono mt-1">
                    {demandInsights.categoryDemand[0]?.unitsSold || 0} units sold
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-[#FFFFFF] p-5 rounded-lg border border-[#DDD4C8] space-y-4">
                  <h3 className="text-sm font-bold text-[#1B1713] flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-[#747E67]" />
                    Historical Monthly Sales Trend
                  </h3>
                  {demandInsights.monthlyTrend.length === 0 ? (
                    <div className="py-10 text-center text-xs text-[#837A72]">
                      No historical POS sales recorded yet. Complete consumer checkouts in the Retailer Portal.
                    </div>
                  ) : (
                    <div className="space-y-3 text-xs">
                      {demandInsights.monthlyTrend.map((m) => {
                        const widthPct = Math.round((m.units / demandInsights.maxMonthlyUnits) * 100);
                        return (
                          <div key={m.month} className="space-y-1">
                            <div className="flex justify-between">
                              <span className="font-mono font-medium text-[#1B1713]">{m.month}</span>
                              <span className="font-mono tabular-nums text-[#3E2B22]">
                                {m.units} units · ${m.revenue.toLocaleString()} ({m.orders} sales)
                              </span>
                            </div>
                            <div className="h-3 bg-[#F6F2EA] rounded overflow-hidden border border-[#EADDD0]">
                              <div style={{ width: `${widthPct}%` }} className="bg-[#747E67] h-full" />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="bg-[#FFFFFF] p-5 rounded-lg border border-[#DDD4C8] space-y-4">
                  <h3 className="text-sm font-bold text-[#1B1713]">Category Demand Share</h3>
                  <div className="space-y-3 text-xs">
                    {demandInsights.categoryDemand.map((c) => {
                      const totalSold = Math.max(
                        1,
                        demandInsights.categoryDemand.reduce((s, x) => s + x.unitsSold, 0)
                      );
                      const pct = Math.round((c.unitsSold / totalSold) * 100);
                      return (
                        <div key={c.category} className="space-y-1">
                          <div className="flex justify-between">
                            <span className="font-medium text-[#1B1713]">{c.category}</span>
                            <span className="font-mono tabular-nums text-[#3E2B22]">
                              {c.unitsSold} sold ({pct}%) · {c.available} in stock
                            </span>
                          </div>
                          <div className="h-3 bg-[#F6F2EA] rounded overflow-hidden border border-[#EADDD0]">
                            <div style={{ width: `${pct}%` }} className="bg-[#A9D1AB] h-full" />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="bg-[#FFFFFF] rounded-lg border border-[#DDD4C8] overflow-hidden">
                <div className="px-5 py-3.5 bg-[#F6F2EA] border-b border-[#EADDD0]">
                  <h3 className="text-sm font-bold text-[#1B1713]">
                    SKU Demand Velocity & 30-Day Restock Forecast
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F6F2EA]/60 text-[#3E2B22] border-b border-[#DDD4C8]">
                      <tr>
                        <th className="py-2.5 px-4 font-semibold">Product</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Sold</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Available</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Daily Velocity</th>
                        <th className="py-2.5 px-4 font-semibold text-right">30d Forecast</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Stock Cover</th>
                        <th className="py-2.5 px-4 font-semibold">Demand Signal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EADDD0]">
                      {demandInsights.skuInsights.map((row) => (
                        <tr key={row.product.productId} className="hover:bg-[#F6F2EA]/50">
                          <td className="py-3 px-4">
                            <button
                              onClick={() => onOpenProductDetails(row.product)}
                              className="font-semibold text-[#1B1713] hover:text-[#747E67]"
                            >
                              {row.product.name}
                            </button>
                            <div className="text-[11px] text-[#837A72]">{row.product.category || 'Uncategorized'}</div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#1B1713]">
                            {row.product.soldQuantity}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#1B1713]">
                            {row.product.currentQuantity}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#747E67]">
                            {row.dailyVelocity}/day
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#1B1713]">
                            {row.forecast30d} {row.product.unit}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#3E2B22]">
                            {row.daysOfStockLeft !== null ? `${row.daysOfStockLeft}d` : '—'}
                          </td>
                          <td className="py-3 px-4">
                            {row.signal === 'High Demand — Restock' ? (
                              <span className="px-2 py-0.5 rounded bg-[#A9D1AB] text-[#1B1713] font-semibold text-[11px]">
                                {row.signal}
                              </span>
                            ) : row.signal === 'Depleted' || row.signal === 'Slow Moving' ? (
                              <span className="px-2 py-0.5 rounded bg-[#EADDD0] text-[#3E2B22] font-medium text-[11px]">
                                {row.signal}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-[#F6F2EA] text-[#1B1713] border border-[#DDD4C8] text-[11px]">
                                {row.signal}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </RoleGuard>
  );
};
