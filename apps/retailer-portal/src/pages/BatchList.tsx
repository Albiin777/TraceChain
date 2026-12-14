import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { daysToExpiry, formatDate, isExpired } from '../utils/dateUtils';
import { shortUuid } from '../utils/pricing';
import { Search, ShieldCheck, QrCode } from 'lucide-react';

function normalizeInitialFilter(raw: string | null): string {
  if (!raw) return 'All';
  const compact = raw.toLowerCase().replace(/[\s_-]+/g, '');
  if (compact === 'nearexpiry') return 'Near expiry';
  if (compact === 'critical') return 'Critical';
  if (compact === 'expired') return 'EXPIRED';
  if (compact === 'normal') return 'Normal';
  if (compact === 'lowstock') return 'LOW_STOCK';
  return raw;
}

export const BatchList: React.FC = () => {
  const { inventoryRows, transactions, getUserName, openQRScanner } = useApp();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [statusFilter, setStatusFilter] = useState<string>(() =>
    normalizeInitialFilter(searchParams.get('status'))
  );
  const [search, setSearch] = useState('');

  const getLatestTxStatus = (productId: string): string => {
    const productTxs = transactions
      .filter((t) => t.productId === productId)
      .sort((a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime());
    return productTxs[0]?.status ?? 'CONFIRMED';
  };

  const isRowExpired = (row: (typeof inventoryRows)[number]) =>
    isExpired(row.product.expiryDate) ||
    row.product.status === 'EXPIRED' ||
    row.pricingStatus === 'EXPIRED';

  const filteredBatches = inventoryRows.filter((row) => {
    const ownerName = getUserName(row.product.createdBy);
    const matchesSearch =
      row.productId.toLowerCase().includes(search.toLowerCase()) ||
      shortUuid(row.productId).toLowerCase().includes(search.toLowerCase()) ||
      row.product.name.toLowerCase().includes(search.toLowerCase()) ||
      (row.product.sku ?? '').toLowerCase().includes(search.toLowerCase()) ||
      (row.location ?? '').toLowerCase().includes(search.toLowerCase()) ||
      ownerName.toLowerCase().includes(search.toLowerCase());

    const expired = isRowExpired(row);
    let matchesStatus = true;
    if (statusFilter === 'EXPIRED') {
      matchesStatus = expired;
    } else if (statusFilter === 'Near expiry') {
      matchesStatus = !expired && row.pricingStatus === 'Near expiry';
    } else if (statusFilter === 'Critical') {
      matchesStatus = !expired && row.pricingStatus === 'Critical';
    } else if (statusFilter === 'LOW_STOCK') {
      matchesStatus = !expired && row.quantity <= 15;
    } else if (statusFilter === 'Normal') {
      matchesStatus = !expired && row.pricingStatus === 'Normal';
    }

    return matchesSearch && matchesStatus;
  });

  const counts = {
    all: inventoryRows.length,
    nearExpiry: inventoryRows.filter((r) => !isRowExpired(r) && r.pricingStatus === 'Near expiry')
      .length,
    critical: inventoryRows.filter((r) => !isRowExpired(r) && r.pricingStatus === 'Critical')
      .length,
    expired: inventoryRows.filter((r) => isRowExpired(r)).length,
    lowStock: inventoryRows.filter((r) => !isRowExpired(r) && r.quantity <= 15).length,
    normal: inventoryRows.filter((r) => !isRowExpired(r) && r.pricingStatus === 'Normal').length,
  };

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1B1713] tracking-tight">Batch Tracking</h1>
          <p className="text-sm text-[#7E7469] mt-0.5">
            Monitor lot lifecycles, shelf-life countdowns, and Hyperledger Fabric custody records.
          </p>
        </div>

        <button
          onClick={() => openQRScanner((productId) => navigate(`/batches/${productId}`))}
          className="flex items-center gap-2 rounded-xl bg-[#3E2B22] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#2A1D17] transition"
        >
          <QrCode size={16} />
          <span>Lookup Batch by QR</span>
        </button>
      </div>

      {/* Status Filter Chips */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setStatusFilter('All')}
          className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
            statusFilter === 'All'
              ? 'bg-[#3E2B22] text-white shadow-xs'
              : 'border border-[#D5C6B5] bg-white text-[#1B1713] hover:bg-[#F6F2EA]'
          }`}
        >
          All Batches ({counts.all})
        </button>
        <button
          onClick={() => setStatusFilter('Near expiry')}
          className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
            statusFilter === 'Near expiry'
              ? 'bg-[#FFF3E8] border border-[#FFD9B3] text-[#C2671A] font-bold shadow-xs'
              : 'border border-[#D5C6B5] bg-white text-[#C2671A] hover:bg-[#FFF3E8]'
          }`}
        >
          Near Expiry ({counts.nearExpiry})
        </button>
        <button
          onClick={() => setStatusFilter('Critical')}
          className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
            statusFilter === 'Critical'
              ? 'bg-[#FFEDE0] border border-[#F5B082] text-[#D32F2F] font-bold shadow-xs'
              : 'border border-[#D5C6B5] bg-white text-[#D32F2F] hover:bg-[#FFEDE0]'
          }`}
        >
          Critical ({counts.critical})
        </button>
        <button
          onClick={() => setStatusFilter('EXPIRED')}
          className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
            statusFilter === 'EXPIRED'
              ? 'bg-[#FDE8E8] border border-[#F8B4B4] text-[#D32F2F] font-bold shadow-xs'
              : 'border border-[#D5C6B5] bg-white text-[#D32F2F] hover:bg-[#FDE8E8]'
          }`}
        >
          Expired Stock ({counts.expired})
        </button>
        <button
          onClick={() => setStatusFilter('LOW_STOCK')}
          className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
            statusFilter === 'LOW_STOCK'
              ? 'bg-[#EBF3EA] border border-[#CCE0C7] text-[#4F7A38] font-bold shadow-xs'
              : 'border border-[#D5C6B5] bg-white text-[#4F7A38] hover:bg-[#EBF3EA]'
          }`}
        >
          Low Stock ({counts.lowStock})
        </button>
        <button
          onClick={() => setStatusFilter('Normal')}
          className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
            statusFilter === 'Normal'
              ? 'bg-[#4E5738] text-white shadow-xs'
              : 'border border-[#D5C6B5] bg-white text-[#4E5738] hover:bg-[#F6F2EA]'
          }`}
        >
          Normal Stock ({counts.normal})
        </button>
      </div>

      {/* Search Input */}
      <div className="relative max-w-md">
        <Search size={16} className="absolute left-3.5 top-3 text-[#7E7469]" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter batches by Batch UUID, Product, SKU, or Location..."
          className="w-full rounded-xl border border-[#E4D8CA] bg-white py-2 pl-9 pr-3 text-xs text-[#1B1713] focus:border-[#6B734A] focus:outline-none"
        />
      </div>

      {/* Batches Table */}
      <div className="rounded-2xl border border-[#EADDD0] bg-white shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF7F2] border-b border-[#EADDD0] text-[#7E7469] font-semibold">
              <tr>
                <th className="py-3 px-4">Batch ID</th>
                <th className="py-3 px-4">Product Name</th>
                <th className="py-3 px-4">Origin Creator</th>
                <th className="py-3 px-4">Expiry Date</th>
                <th className="py-3 px-4 text-center">Days Left</th>
                <th className="py-3 px-4 text-center">Available Qty</th>
                <th className="py-3 px-4">Storage Location</th>
                <th className="py-3 px-4">Ledger Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0E6D8]">
              {filteredBatches.map((row) => {
                const daysLeft = daysToExpiry(row.product.expiryDate);
                const expired = isRowExpired(row);
                const txStatus = getLatestTxStatus(row.productId);

                return (
                  <tr key={row.productId} className="hover:bg-[#F6F2EA]/60 transition">
                    <td
                      className="py-3.5 px-4 font-mono font-bold text-[#1B1713]"
                      title={row.productId}
                    >
                      {shortUuid(row.productId)}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-[#1B1713]">
                      <div>{row.product.name}</div>
                      <div className="text-[10px] text-[#7E7469]">
                        {row.product.sku} • {row.pricingStatus}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-[#7E7469]">
                      {getUserName(row.product.createdBy)}
                    </td>
                    <td className="py-3.5 px-4 text-[#1B1713] font-medium">
                      {formatDate(row.product.expiryDate)}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <span
                        className={`inline-flex h-6 min-w-6 px-1.5 items-center justify-center rounded-full font-bold text-xs ${
                          expired || daysLeft <= 0
                            ? 'bg-[#FDE8E8] text-[#D32F2F]'
                            : daysLeft <= 3
                            ? 'bg-[#FFEDE0] text-[#D32F2F]'
                            : daysLeft <= 7
                            ? 'bg-[#FFEDE0] text-[#E65100]'
                            : 'bg-[#EBF3EA] text-[#4F7A38]'
                        }`}
                      >
                        {daysLeft}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-center font-bold text-sm text-[#1B1713]">
                      {row.quantity}{' '}
                      <span className="text-[10px] font-normal text-[#7E7469]">
                        {row.product.unit}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-[#7E7469]">{row.location || 'Main Chiller'}</td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1 text-[11px] font-semibold text-[#4F7A38]">
                        <ShieldCheck size={14} />
                        <span>{txStatus}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => navigate(`/batches/${row.productId}`)}
                        className="rounded-xl border border-[#D5C6B5] bg-white px-3 py-1 font-medium text-[#1B1713] hover:bg-[#F6F2EA] transition"
                      >
                        View Details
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
  );
};
