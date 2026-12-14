import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  ScanLine,
  PackagePlus,
  Receipt,
  Clock,
  ChevronRight,
  ChevronDown,
} from 'lucide-react';
import { formatDate, getTodayISO } from '../utils/dateUtils';
import { formatINR, shortUuid } from '../utils/pricing';

export const Dashboard: React.FC = () => {
  const { metrics, wastageStats, salesStats, alerts, retailer, openQRScanner } = useApp();
  const [trendRange, setTrendRange] = useState<'7d' | '30d'>('7d');
  const navigate = useNavigate();

  const trendData =
    trendRange === '7d'
      ? salesStats?.trendData7d ?? []
      : salesStats?.trendData30d ?? [];
  const donutData = wastageStats?.donutData ?? [];
  const topProducts = salesStats?.topProducts ?? [];
  const attentionBatches = wastageStats?.attentionBatches ?? [];

  const getSeverityDot = (severity: string) => {
    if (severity === 'HIGH') return 'bg-[#D32F2F]';
    if (severity === 'MEDIUM') return 'bg-[#E65100]';
    return 'bg-[#4F7A38]';
  };

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Top Welcome Title and Timestamp Header */}
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl md:text-[28px] font-bold text-[#1B1713] tracking-tight">
            Good evening, {retailer.name}
          </h1>
          <p className="text-sm text-[#7E7469] mt-0.5">
            Here&apos;s a snapshot of your inventory and sales today.
          </p>
        </div>
        <div className="text-left sm:text-right mt-2 sm:mt-0">
          <p className="text-xs font-medium text-[#1B1713]">{formatDate(getTodayISO())}</p>
          <div className="flex items-center sm:justify-end gap-1.5 mt-0.5 text-xs text-[#7E7469]">
            <span className="h-2 w-2 rounded-full bg-[#6B734A]" />
            <span>Last updated {metrics.lastUpdated}</span>
          </div>
        </div>
      </div>

      {/* Main Grid: Left 2/3 Content + Right 1/3 Action Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 8-9 Column Area */}
        <div className="lg:col-span-8 space-y-6">
          {/* A. 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {/* KPI 1 */}
            <div className="relative rounded-2xl border border-[#EADDD0] bg-white p-5 shadow-2xs overflow-hidden">
              <div className="absolute left-0 top-0 bottom-0 w-1 bg-[#6B734A]" />
              <p className="text-xs font-medium text-[#7E7469]">Total Products</p>
              <p className="mt-2 text-2xl md:text-3xl font-bold tracking-tight text-[#1B1713]">
                {metrics.totalProducts}
              </p>
              <div className="mt-2 flex items-center gap-1.5 text-xs">
                <span className="font-semibold text-[#4F7A38]">
                  {metrics.totalInventoryUnits} units
                </span>
                <span className="text-[#8A8177]">in stock</span>
              </div>
            </div>

            {/* KPI 2 */}
            <div className="relative rounded-2xl border border-[#EADDD0] bg-white p-5 shadow-2xs overflow-hidden">
              <div className="absolute left-0 top-0 bottom-0 w-1 bg-[#6B734A]" />
              <p className="text-xs font-medium text-[#7E7469]">Active Batches</p>
              <p className="mt-2 text-2xl md:text-3xl font-bold tracking-tight text-[#1B1713]">
                {metrics.activeBatches}
              </p>
              <div className="mt-2 flex items-center gap-1.5 text-xs">
                <span className="font-semibold text-[#4F7A38]">FEFO ready</span>
                <span className="text-[#8A8177]">non-expired</span>
              </div>
            </div>

            {/* KPI 3 */}
            <div className="relative rounded-2xl border border-[#EADDD0] bg-white p-5 shadow-2xs overflow-hidden">
              <div className="absolute left-0 top-0 bottom-0 w-1 bg-[#6B734A]" />
              <p className="text-xs font-medium text-[#7E7469]">Today&apos;s Sales</p>
              <p className="mt-2 text-2xl md:text-3xl font-bold tracking-tight text-[#1B1713]">
                {formatINR(metrics.todaysSales)}
              </p>
              <div className="mt-2 flex items-center gap-1.5 text-xs">
                <span className="font-semibold text-[#4F7A38]">
                  {salesStats?.billCount ?? 0} bills
                </span>
                <span className="text-[#8A8177]">recorded</span>
              </div>
            </div>

            {/* KPI 4 */}
            <div className="relative rounded-2xl border border-[#EADDD0] bg-white p-5 shadow-2xs overflow-hidden">
              <div className="absolute left-0 top-0 bottom-0 w-1 bg-[#6B734A]" />
              <p className="text-xs font-medium text-[#7E7469]">Total Stock Value</p>
              <p className="mt-2 text-2xl md:text-3xl font-bold tracking-tight text-[#1B1713]">
                {formatINR(metrics.totalStockValue)}
              </p>
              <div className="mt-2 flex items-center gap-1.5 text-xs">
                <span className="font-semibold text-[#4F7A38]">Slab priced</span>
                <span className="text-[#8A8177]">current value</span>
              </div>
            </div>
          </div>

          {/* B. Sales & Stock Trend Chart */}
          <div className="rounded-2xl border border-[#EADDD0] bg-white p-5 shadow-2xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 gap-2">
              <h2 className="text-base font-bold text-[#1B1713]">Sales &amp; Stock Trend</h2>
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-3 text-xs text-[#7E7469]">
                  <div className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-xs bg-[#3E2B22]" />
                    <span>Sales</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-xs bg-[#EADDD0]" />
                    <span>Stock In</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#6B734A]" />
                    <span>Stock Out</span>
                  </div>
                </div>

                <select
                  value={trendRange}
                  onChange={(e) => setTrendRange(e.target.value as '7d' | '30d')}
                  className="rounded-xl border border-[#E4D8CA] bg-[#F6F2EA] px-3 py-1.5 text-xs font-medium text-[#1B1713] focus:outline-none"
                  aria-label="Select trend period"
                >
                  <option value="7d">Last 7 days</option>
                  <option value="30d">Last 30 days</option>
                </select>
              </div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={trendData}
                  margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F0E6D8" />
                  <XAxis
                    dataKey="day"
                    stroke="#8A8177"
                    tick={{ fontSize: 11, fill: '#8A8177' }}
                    axisLine={{ stroke: '#EADDD0' }}
                    tickLine={false}
                  />
                  <YAxis
                    stroke="#8A8177"
                    tick={{ fontSize: 11, fill: '#8A8177' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(val) => `${Math.round(val / 1000)}K`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderRadius: '12px',
                      border: '1px solid #EADDD0',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
                      fontSize: '12px',
                    }}
                    formatter={(val: unknown) => [`₹ ${Number(val).toLocaleString()}`, '']}
                  />
                  <Bar
                    dataKey="sales"
                    name="Sales"
                    fill="#3E2B22"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={22}
                  />
                  <Bar
                    dataKey="stockIn"
                    name="Stock In"
                    fill="#EADDD0"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={22}
                  />
                  <Line
                    type="linear"
                    dataKey="stockOut"
                    name="Stock Out"
                    stroke="#6B734A"
                    strokeWidth={2}
                    dot={{ fill: '#6B734A', strokeWidth: 1, r: 4 }}
                    activeDot={{ r: 6 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* C & D. Stock Status + Top Selling Products */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* C. Stock Status Donut Card */}
            <div className="rounded-2xl border border-[#EADDD0] bg-white p-5 shadow-2xs overflow-hidden min-w-0">
              <h2 className="text-base font-bold text-[#1B1713]">Stock Status</h2>

              <div className="mt-4 flex flex-col sm:flex-row items-center gap-3">
                <div className="relative h-36 w-36 shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={donutData}
                        innerRadius={44}
                        outerRadius={62}
                        paddingAngle={2}
                        dataKey="value"
                      >
                        {donutData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-xl font-bold text-[#1B1713]">
                      {metrics.totalProducts}
                    </span>
                    <span className="text-[10px] text-[#7E7469]">Total Batches</span>
                  </div>
                </div>

                <div className="flex-1 space-y-2 text-xs w-full min-w-0">
                  {donutData.map((item) => (
                    <div key={item.name} className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="text-[#3E2B22] font-medium truncate text-[11px]">
                          {item.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-right shrink-0 text-[11px]">
                        <span className="text-[#7E7469] w-7 text-right">{item.percentage}</span>
                        <span className="font-semibold text-[#1B1713] w-7 text-right">
                          {item.value}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* D. Top Selling Products */}
            <div className="rounded-2xl border border-[#EADDD0] bg-white p-5 shadow-2xs overflow-hidden min-w-0">
              <div className="flex items-center justify-between pb-3">
                <h2 className="text-base font-bold text-[#1B1713]">Top Selling Products</h2>
                <div className="flex items-center gap-1 text-xs text-[#7E7469]">
                  <span>Last 7 days</span>
                  <ChevronDown size={14} />
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="grid grid-cols-12 text-[11px] font-semibold uppercase text-[#8A8177] pb-1 border-b border-[#F0E6D8]">
                  <span className="col-span-6">Product</span>
                  <span className="col-span-3 text-right">Units Sold</span>
                  <span className="col-span-3 text-right">Revenue</span>
                </div>

                {topProducts.map((p) => (
                  <div
                    key={p.productId}
                    className="grid grid-cols-12 items-center text-xs py-1 hover:bg-[#F6F2EA]/60 rounded-lg px-1 transition-colors"
                  >
                    <div className="col-span-6 flex items-center gap-2 truncate">
                      <span className="font-medium text-[#1B1713] truncate">{p.name}</span>
                    </div>
                    <div className="col-span-3 flex items-center justify-end gap-2">
                      <span className="text-[#1B1713] font-medium">{p.unitsSold}</span>
                      <div className="hidden sm:block w-12 h-2 rounded-full bg-[#EADDD0] overflow-hidden">
                        <div
                          className="h-full bg-[#5E6B43] rounded-full"
                          style={{ width: p.fillPct }}
                        />
                      </div>
                    </div>
                    <div className="col-span-3 text-right font-semibold text-[#1B1713]">
                      {formatINR(p.revenue)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* F. Batches Needing Attention Table */}
          <div className="rounded-2xl border border-[#EADDD0] bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between pb-4">
              <h2 className="text-base font-bold text-[#1B1713]">Batches Needing Attention</h2>
              <button
                onClick={() => navigate('/batches')}
                className="flex items-center gap-1 text-xs font-semibold text-[#3E2B22] hover:text-[#6B734A] transition-colors"
              >
                <span>View all</span>
                <ChevronRight size={14} />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#EADDD0] text-[11px] font-semibold text-[#8A8177]">
                    <th className="pb-2.5 font-semibold">Product</th>
                    <th className="pb-2.5 font-semibold">Product ID</th>
                    <th className="pb-2.5 font-semibold">Quantity</th>
                    <th className="pb-2.5 font-semibold">Expiry Date</th>
                    <th className="pb-2.5 font-semibold text-center">Days Left</th>
                    <th className="pb-2.5 font-semibold">Pricing Status</th>
                    <th className="pb-2.5 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0E6D8]">
                  {attentionBatches.map((b) => {
                    const isExp = b.pricingStatus === 'EXPIRED';
                    const isCritical = b.pricingStatus === 'Critical';
                    const isNear = b.pricingStatus === 'Near expiry';
                    const statusClass = isExp
                      ? 'bg-[#FDE8E8] text-[#D32F2F] border-[#F8B4B4]'
                      : isCritical || isNear
                      ? 'bg-[#FFF3E8] text-[#C2671A] border-[#FFD9B3]'
                      : 'bg-[#EBF3EA] text-[#4F7A38] border-[#CCE0C7]';
                    const badgeDaysClass = isExp || isCritical
                      ? 'bg-[#FDE8E8] text-[#D32F2F]'
                      : isNear
                      ? 'bg-[#FFEDE0] text-[#E65100]'
                      : 'bg-[#EBF3EA] text-[#4F7A38]';

                    return (
                      <tr key={b.productId} className="hover:bg-[#F6F2EA]/70 transition-colors">
                        <td className="py-3 font-medium text-[#1B1713]">{b.productName}</td>
                        <td className="py-3 font-mono text-[#7E7469]">{shortUuid(b.productId)}</td>
                        <td className="py-3 text-[#1B1713]">{b.quantity}</td>
                        <td className="py-3 text-[#7E7469]">{formatDate(b.expiryDate)}</td>
                        <td className="py-3 text-center">
                          <span
                            className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-bold text-xs ${badgeDaysClass}`}
                          >
                            {b.daysLeft}
                          </span>
                        </td>
                        <td className="py-3">
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${statusClass}`}
                          >
                            {b.pricingStatus}
                          </span>
                        </td>
                        <td className="py-3 text-right">
                          <button
                            onClick={() => navigate(`/batches/${b.productId}`)}
                            className="rounded-xl border border-[#D5C6B5] bg-white px-3 py-1 text-xs font-medium text-[#1B1713] hover:bg-[#F6F2EA] transition-colors"
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right 3-4 Column Panel */}
        <div className="lg:col-span-4 space-y-6">
          {/* G. Quick Actions */}
          <div className="space-y-3">
            <h2 className="text-base font-bold text-[#1B1713]">Quick Actions</h2>

            <button
              onClick={() => openQRScanner()}
              className="flex w-full items-center justify-between rounded-2xl bg-[#3E2B22] p-4 text-left text-white shadow-xs hover:bg-[#2F2019] transition-all group"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10">
                  <ScanLine size={20} className="text-[#EADDD0]" />
                </div>
                <span className="text-sm font-semibold tracking-wide">Scan QR Code</span>
              </div>
              <ChevronRight
                size={18}
                className="text-[#EADDD0] transition-transform group-hover:translate-x-1"
              />
            </button>

            <button
              onClick={() => navigate('/receive-stock')}
              className="flex w-full items-center justify-between rounded-2xl border border-[#EADDD0] bg-[#ECE5DA]/70 p-4 text-left text-[#1B1713] hover:bg-[#E4D9CC] transition-all group"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/60">
                  <PackagePlus size={20} className="text-[#3E2B22]" />
                </div>
                <span className="text-sm font-semibold">Receive New Stock</span>
              </div>
              <ChevronRight
                size={18}
                className="text-[#7E7469] transition-transform group-hover:translate-x-1"
              />
            </button>

            <button
              onClick={() => navigate('/sales/new')}
              className="flex w-full items-center justify-between rounded-2xl border border-[#EADDD0] bg-[#ECE5DA]/70 p-4 text-left text-[#1B1713] hover:bg-[#E4D9CC] transition-all group"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/60">
                  <Receipt size={20} className="text-[#3E2B22]" />
                </div>
                <span className="text-sm font-semibold">Create New Sale</span>
              </div>
              <ChevronRight
                size={18}
                className="text-[#7E7469] transition-transform group-hover:translate-x-1"
              />
            </button>

            <button
              onClick={() => navigate('/batches?status=Near%20expiry')}
              className="flex w-full items-center justify-between rounded-2xl border border-[#EADDD0] bg-[#ECE5DA]/70 p-4 text-left text-[#1B1713] hover:bg-[#E4D9CC] transition-all group"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/60">
                  <Clock size={20} className="text-[#3E2B22]" />
                </div>
                <span className="text-sm font-semibold">View Near Expiry Batches</span>
              </div>
              <ChevronRight
                size={18}
                className="text-[#7E7469] transition-transform group-hover:translate-x-1"
              />
            </button>
          </div>

          {/* E. Alerts & Notifications */}
          <div className="rounded-2xl border border-[#EADDD0] bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between pb-3 border-b border-[#F0E6D8]">
              <h2 className="text-base font-bold text-[#1B1713]">Alerts &amp; Notifications</h2>
              <button
                onClick={() => navigate('/notifications')}
                className="text-xs font-semibold text-[#3E2B22] hover:text-[#6B734A]"
              >
                View all
              </button>
            </div>

            <div className="divide-y divide-[#F0E6D8]">
              {alerts.slice(0, 4).map((alert) => (
                <button
                  key={alert.alertId}
                  onClick={() => navigate(`/batches/${alert.productId}`)}
                  className="flex w-full items-center justify-between py-3 text-left hover:bg-[#F6F2EA]/70 rounded-xl px-1 transition-colors"
                >
                  <div className="flex items-start gap-2.5 min-w-0 pr-2">
                    <span
                      className={`mt-1 h-2.5 w-2.5 rounded-full ${getSeverityDot(alert.severity)} shrink-0`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#1B1713]">
                        {alert.alertType.replace('_', ' ')}
                      </p>
                      <p className="text-[11px] text-[#7E7469] line-clamp-2">{alert.message}</p>
                    </div>
                  </div>
                  <ChevronRight size={16} className="text-[#8A8177] shrink-0" />
                </button>
              ))}
            </div>
          </div>

          {/* Bottom Promo Card: Scan a Product QR */}
          <div className="rounded-2xl bg-[#4E5738] p-6 text-white shadow-sm space-y-4">
            <div>
              <h2 className="text-base font-bold text-white tracking-wide">
                Scan a Product QR
              </h2>
              <p className="mt-1.5 text-xs text-[#E3E8D5] leading-relaxed">
                Verify product details, add to inventory or view complete history.
              </p>
            </div>

            <button
              onClick={() => openQRScanner()}
              className="flex w-full items-center justify-between rounded-xl bg-white p-3 text-left text-[#1B1713] shadow-sm hover:bg-[#F6F2EA] transition-all group"
            >
              <div className="flex items-center gap-2.5">
                <ScanLine size={18} className="text-[#3E2B22]" />
                <span className="text-xs font-bold tracking-tight">Open Scanner</span>
              </div>
              <ChevronRight
                size={16}
                className="text-[#7E7469] transition-transform group-hover:translate-x-1"
              />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
