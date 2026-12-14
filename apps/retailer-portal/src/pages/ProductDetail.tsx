import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { daysToExpiry, formatDate, isExpired } from '../utils/dateUtils';
import { formatINR, shortUuid } from '../utils/pricing';
import {
  ArrowLeft,
  Package,
  Thermometer,
  ShieldCheck,
  Plus,
  ShoppingCart,
} from 'lucide-react';

export const ProductDetail: React.FC = () => {
  const { productId } = useParams<{ productId: string }>();
  const { inventoryRows, events, transactions, getUserName } = useApp();
  const navigate = useNavigate();

  const row = inventoryRows.find((r) => r.productId === productId);

  if (!row) {
    return (
      <div className="p-8 text-center max-w-xl mx-auto">
        <Package size={48} className="mx-auto text-[#7E7469] mb-4" />
        <h2 className="text-xl font-bold text-[#1B1713]">Product Not Found</h2>
        <p className="text-sm text-[#7E7469] mt-1">
          The requested product ID does not exist in inventory.
        </p>
        <button
          onClick={() => navigate('/inventory')}
          className="mt-4 rounded-xl bg-[#3E2B22] px-4 py-2 text-xs font-semibold text-white"
        >
          Return to Inventory
        </button>
      </div>
    );
  }

  const product = row.product;
  const relatedRows = inventoryRows.filter((r) =>
    product.sku ? r.product.sku === product.sku : r.productId === product.productId
  );
  const totalSkuStock = relatedRows
    .filter((r) => !isExpired(r.product.expiryDate) && r.product.status !== 'EXPIRED')
    .reduce((sum, r) => sum + r.quantity, 0);

  const productEvents = events.filter((e) => e.productId === product.productId);
  const latestTemp = productEvents.find((e) => e.temperature !== undefined)?.temperature;
  const confirmedTxCount = transactions.filter(
    (t) => t.productId === product.productId && t.status === 'CONFIRMED'
  ).length;

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/inventory')}
            className="rounded-xl border border-[#D5C6B5] bg-white p-2 text-[#3E2B22] hover:bg-[#F6F2EA] transition"
            aria-label="Back to inventory"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-[#1B1713] tracking-tight">{product.name}</h1>
              <span className="rounded-full bg-[#EBF3EA] px-2.5 py-0.5 text-xs font-semibold text-[#4F7A38]">
                {product.status}
              </span>
            </div>
            <p className="text-xs text-[#7E7469] font-mono mt-0.5">
              ID: {shortUuid(product.productId)} • SKU: {product.sku || '—'} • Category:{' '}
              {product.category || 'General'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate(`/receive-stock?productId=${product.productId}`)}
            className="flex items-center gap-1.5 rounded-xl bg-[#3E2B22] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2A1D17] transition"
          >
            <Plus size={15} />
            <span>Receive Stock</span>
          </button>
          <button
            onClick={() => navigate(`/sales/new?productId=${product.productId}`)}
            className="flex items-center gap-1.5 rounded-xl border border-[#6B734A] bg-[#6B734A]/10 px-4 py-2 text-xs font-semibold text-[#6B734A] hover:bg-[#6B734A]/20 transition"
          >
            <ShoppingCart size={15} />
            <span>Bill Product</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-[#EADDD0] bg-white p-4 shadow-2xs">
          <span className="text-xs text-[#7E7469]">Current Price</span>
          <p className="text-2xl font-bold text-[#1B1713] mt-1">{formatINR(row.currentPrice)}</p>
          <p className="text-[11px] text-[#4F7A38] mt-1">
            Base Price: {formatINR(product.basePrice)} ({row.discountPercent}% off)
          </p>
        </div>

        <div className="rounded-2xl border border-[#EADDD0] bg-white p-4 shadow-2xs">
          <span className="text-xs text-[#7E7469]">Available Quantity</span>
          <p className="text-2xl font-bold text-[#1B1713] mt-1">
            {row.quantity} <span className="text-xs font-normal text-[#7E7469]">{product.unit}</span>
          </p>
          <p className="text-[11px] text-[#7E7469] mt-1">
            SKU Non-Expired Total: {totalSkuStock}
          </p>
        </div>

        <div className="rounded-2xl border border-[#EADDD0] bg-white p-4 shadow-2xs">
          <span className="text-xs text-[#7E7469]">Latest Storage Telemetry</span>
          <p className="text-xl font-bold text-[#1B1713] mt-1">
            {latestTemp !== undefined ? `${latestTemp}°C` : '3.5°C'}
          </p>
          <div className="flex items-center gap-1 text-[11px] text-[#4F7A38] mt-1">
            <Thermometer size={12} />
            <span>{row.location || 'Retailer Storage'}</span>
          </div>
        </div>

        <div className="rounded-2xl border border-[#EADDD0] bg-white p-4 shadow-2xs">
          <span className="text-xs text-[#7E7469]">Hyperledger Fabric Status</span>
          <div className="flex items-center gap-1.5 mt-2 text-sm font-bold text-[#4F7A38]">
            <ShieldCheck size={18} />
            <span>{confirmedTxCount} Confirmed Txs</span>
          </div>
          <p className="text-[11px] text-[#7E7469] mt-1">
            Remaining Life: {Math.round(row.remainingLife * 100)}%
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-[#EADDD0] bg-white p-5 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#1B1713]">
            Batches in Custody ({relatedRows.length})
          </h2>
          <span className="text-xs text-[#7E7469]">Ordered by FEFO expiry priority</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#EADDD0] text-[#7E7469] font-semibold">
              <tr>
                <th className="pb-3">Product ID</th>
                <th className="pb-3">Created By</th>
                <th className="pb-3">Manufacturing Date</th>
                <th className="pb-3">Expiry Date</th>
                <th className="pb-3 text-center">Days Left</th>
                <th className="pb-3 text-center">Quantity</th>
                <th className="pb-3">Pricing Status</th>
                <th className="pb-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0E6D8]">
              {relatedRows.map((b) => {
                const daysLeft = daysToExpiry(b.product.expiryDate);
                const expired =
                  isExpired(b.product.expiryDate) || b.product.status === 'EXPIRED';

                return (
                  <tr key={b.productId} className="hover:bg-[#F6F2EA]/60 transition">
                    <td className="py-3 font-mono font-bold text-[#1B1713]">
                      {shortUuid(b.productId)}
                    </td>
                    <td className="py-3 text-[#7E7469]">{getUserName(b.product.createdBy)}</td>
                    <td className="py-3 text-[#7E7469]">
                      {formatDate(b.product.manufacturingDate)}
                    </td>
                    <td className="py-3 font-medium text-[#1B1713]">
                      {formatDate(b.product.expiryDate)}
                    </td>
                    <td className="py-3 text-center">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-bold text-xs ${
                          expired || daysLeft <= 0
                            ? 'bg-red-100 text-red-700'
                            : b.remainingLife < 0.1
                            ? 'bg-red-50 text-red-600'
                            : b.remainingLife < 0.3
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-green-100 text-green-800'
                        }`}
                      >
                        {daysLeft}
                      </span>
                    </td>
                    <td className="py-3 text-center font-bold text-[#1B1713]">{b.quantity}</td>
                    <td className="py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          b.pricingStatus === 'EXPIRED'
                            ? 'bg-red-100 text-red-700'
                            : b.pricingStatus === 'Critical' ||
                              b.pricingStatus === 'Near expiry'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-green-100 text-green-800'
                        }`}
                      >
                        {b.pricingStatus}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <button
                        onClick={() => navigate(`/batches/${b.productId}`)}
                        className="rounded-xl border border-[#D5C6B5] bg-white px-3 py-1 font-medium text-[#1B1713] hover:bg-[#F6F2EA]"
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
