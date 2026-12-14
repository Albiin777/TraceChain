import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { daysToExpiry, formatDate, isExpired } from '../utils/dateUtils';
import { formatINR, shortUuid } from '../utils/pricing';
import {
  ArrowLeft,
  Thermometer,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Layers,
  ArrowRight,
  X,
} from 'lucide-react';

export const BatchDetail: React.FC = () => {
  const { batchId } = useParams<{ batchId: string }>();
  const {
    inventoryRows,
    products,
    events,
    transactions,
    wastageRecords,
    getUserName,
    logStorageCondition,
    recordWastage,
  } = useApp();
  const navigate = useNavigate();

  const [isTempModalOpen, setIsTempModalOpen] = useState(false);
  const [isWasteModalOpen, setIsWasteModalOpen] = useState(false);

  const [tempC, setTempC] = useState<number>(3.5);
  const [humidityPct, setHumidityPct] = useState<number>(62);
  const [tempLocation, setTempLocation] = useState<string>('Chiller Bay A1');
  const [tempNotes, setTempNotes] = useState('');
  const [wasteQty, setWasteQty] = useState<number>(1);
  const [wasteReason, setWasteReason] = useState('Expired Shelf-Life Removal');

  const normalizedId = (batchId || '').toLowerCase();
  const inventoryRow = inventoryRows.find(
    (r) =>
      r.productId.toLowerCase() === normalizedId ||
      shortUuid(r.productId).toLowerCase() === normalizedId
  );
  const fallbackProduct = products.find(
    (p) =>
      p.productId.toLowerCase() === normalizedId ||
      shortUuid(p.productId).toLowerCase() === normalizedId
  );
  const product = inventoryRow?.product ?? fallbackProduct;

  if (!product) {
    return (
      <div className="p-8 text-center max-w-xl mx-auto">
        <Layers size={48} className="mx-auto text-[#7E7469] mb-4" />
        <h2 className="text-xl font-bold text-[#1B1713]">Batch Not Found</h2>
        <p className="text-sm text-[#7E7469] mt-1">
          Batch #{shortUuid(batchId)} could not be found on the retailer ledger index.
        </p>
        <button
          onClick={() => navigate('/batches')}
          className="mt-4 rounded-xl bg-[#3E2B22] px-4 py-2 text-xs font-semibold text-white"
        >
          Return to Batches
        </button>
      </div>
    );
  }

  const productEvents = events
    .filter((e) => e.productId === product.productId)
    .sort((a, b) => new Date(b.eventTimestamp).getTime() - new Date(a.eventTimestamp).getTime());

  const telemetryLogs = productEvents.filter(
    (e) => e.temperature !== undefined || e.humidity !== undefined
  );

  const productTxs = transactions
    .filter((t) => t.productId === product.productId)
    .sort((a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime());
  const latestTx = productTxs[0];

  const batchWastage = wastageRecords.filter((w) => w.productId === product.productId);
  const daysLeft = daysToExpiry(product.expiryDate);
  const expired = isExpired(product.expiryDate) || product.status === 'EXPIRED';
  const availableQuantity = inventoryRow?.quantity ?? 0;
  const pricingStatus = inventoryRow?.pricingStatus ?? (expired ? 'EXPIRED' : 'Normal');
  const discountPercent = inventoryRow?.discountPercent ?? 0;
  const currentPrice = inventoryRow?.currentPrice ?? product.basePrice;
  const remainingLifePct = Math.round((inventoryRow?.remainingLife ?? 0) * 100);

  const handleLogTempSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await logStorageCondition({
      productId: product.productId,
      temperature: Number(tempC),
      humidity: Number(humidityPct),
      location: tempLocation || inventoryRow?.location || 'Store Chiller',
      description: tempNotes,
    });
    setIsTempModalOpen(false);
    setTempNotes('');
  };

  const handleWastageSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (wasteQty <= 0) return;
    await recordWastage(product.productId, Number(wasteQty), wasteReason);
    setIsWasteModalOpen(false);
  };

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-5xl mx-auto">
      {/* Back button and actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/batches')}
            className="rounded-xl border border-[#D5C6B5] bg-white p-2 text-[#3E2B22] hover:bg-[#F6F2EA] transition"
            aria-label="Back to batches"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1
                className="text-2xl font-bold text-[#1B1713] tracking-tight font-mono"
                title={product.productId}
              >
                Batch #{shortUuid(product.productId)}
              </h1>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  expired
                    ? 'bg-red-100 text-red-700'
                    : pricingStatus === 'Critical'
                    ? 'bg-[#FFEDE0] text-[#D32F2F]'
                    : pricingStatus === 'Near expiry'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-green-100 text-green-800'
                }`}
              >
                {pricingStatus.toUpperCase()}
              </span>
            </div>
            <p className="text-xs text-[#7E7469] mt-0.5">
              {product.name} ({product.sku}) • Created by: {getUserName(product.createdBy)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setIsTempModalOpen(true)}
            className="flex items-center gap-1.5 rounded-xl border border-[#D5C6B5] bg-white px-3.5 py-2 text-xs font-semibold text-[#1B1713] hover:bg-[#F6F2EA] transition"
          >
            <Thermometer size={15} className="text-[#6B734A]" />
            <span>Log Chiller Temp</span>
          </button>

          <button
            onClick={() => setIsWasteModalOpen(true)}
            disabled={availableQuantity <= 0}
            className="flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 transition disabled:opacity-50"
          >
            <Trash2 size={15} />
            <span>Record Disposal</span>
          </button>

          <button
            onClick={() => navigate(`/product-history/${product.productId}`)}
            className="flex items-center gap-1.5 rounded-xl bg-[#3E2B22] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2A1D17] transition"
          >
            <span>Supply Chain Provenance</span>
            <ArrowRight size={14} />
          </button>
        </div>
      </div>

      {/* Batch Metrics Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-[#EADDD0] bg-white p-4 shadow-2xs">
          <span className="text-xs text-[#7E7469]">Available Inventory</span>
          <p className="text-2xl font-bold text-[#1B1713] mt-1">
            {availableQuantity}{' '}
            <span className="text-xs font-normal text-[#7E7469]">{product.unit}</span>
          </p>
          <p className="text-[11px] text-[#7E7469] mt-1">
            Original Qty: {product.quantityOriginal} | Shelf Life: {remainingLifePct}%
          </p>
        </div>

        <div className="rounded-2xl border border-[#EADDD0] bg-white p-4 shadow-2xs">
          <span className="text-xs text-[#7E7469]">Days to Expiry</span>
          <p
            className={`text-2xl font-bold mt-1 ${
              expired || daysLeft <= 0 ? 'text-red-600' : 'text-[#1B1713]'
            }`}
          >
            {daysLeft} days
          </p>
          <p className="text-[11px] text-[#7E7469] mt-1">
            Mfg: {formatDate(product.manufacturingDate)} • Exp: {formatDate(product.expiryDate)}
          </p>
        </div>

        <div className="rounded-2xl border border-[#EADDD0] bg-white p-4 shadow-2xs">
          <span className="text-xs text-[#7E7469]">Storage &amp; Dynamic Price</span>
          <p className="text-sm font-bold text-[#1B1713] mt-1 truncate">
            {inventoryRow?.location || 'Store Chiller'}
          </p>
          <p className="text-[11px] text-[#4F7A38] mt-1">
            {formatINR(currentPrice)}
            {discountPercent > 0 ? ` (${discountPercent}% OFF)` : ' (Standard Price)'}
          </p>
        </div>

        <div className="rounded-2xl border border-[#EADDD0] bg-white p-4 shadow-2xs">
          <span className="text-xs text-[#7E7469]">Hyperledger Fabric Anchor</span>
          <div className="flex items-center gap-1.5 mt-1.5 text-xs font-bold text-[#4F7A38]">
            <CheckCircle2 size={16} />
            <span>{latestTx?.status ?? 'CONFIRMED'}</span>
          </div>
          <p className="text-[10px] text-[#7E7469] font-mono truncate mt-1">
            Tx: {latestTx?.txId ?? '—'}
          </p>
          <p className="text-[10px] text-[#8A8177] font-mono truncate">
            Block: {latestTx?.blockHash ?? '—'}
          </p>
        </div>
      </div>

      {/* Temperature Logs Section */}
      <div className="rounded-2xl border border-[#EADDD0] bg-white p-5 shadow-2xs space-y-4">
        <div className="flex items-center justify-between border-b border-[#F0E6D8] pb-3">
          <div className="flex items-center gap-2">
            <Thermometer size={18} className="text-[#6B734A]" />
            <h2 className="text-base font-bold text-[#1B1713]">
              Cold Chain Storage History ({telemetryLogs.length} readings)
            </h2>
          </div>
          <button
            onClick={() => setIsTempModalOpen(true)}
            className="text-xs font-semibold text-[#3E2B22] hover:text-[#6B734A]"
          >
            + Add Measurement
          </button>
        </div>

        {telemetryLogs.length === 0 ? (
          <p className="text-xs text-[#7E7469] py-4 text-center">
            No temperature logs recorded yet for this batch.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#EADDD0] text-[#7E7469] font-semibold">
                <tr>
                  <th className="pb-2">Timestamp</th>
                  <th className="pb-2">Temperature (°C)</th>
                  <th className="pb-2">Humidity</th>
                  <th className="pb-2">Location</th>
                  <th className="pb-2">Logged By</th>
                  <th className="pb-2">Compliance Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0E6D8]">
                {telemetryLogs.map((evt) => {
                  const tempVal = evt.temperature ?? 4.0;
                  const withinLimits = tempVal >= 2.0 && tempVal <= 6.0;

                  return (
                    <tr key={evt.eventId}>
                      <td className="py-2.5 font-medium text-[#1B1713]">
                        {new Date(evt.eventTimestamp).toLocaleString()}
                      </td>
                      <td className="py-2.5 font-bold text-sm text-[#1B1713]">
                        {evt.temperature !== undefined ? `${evt.temperature}°C` : '—'}
                      </td>
                      <td className="py-2.5 text-[#7E7469]">
                        {evt.humidity !== undefined ? `${evt.humidity}%` : '—'}
                      </td>
                      <td className="py-2.5 text-[#7E7469]">{evt.location || '—'}</td>
                      <td className="py-2.5 text-[#7E7469]">{getUserName(evt.userId)}</td>
                      <td className="py-2.5">
                        {withinLimits ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#4F7A38]">
                            <CheckCircle2 size={13} />
                            <span>Within 2°C - 6°C Range</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600">
                            <AlertTriangle size={13} />
                            <span>Limit Breach</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Wastage / Disposal History */}
      {batchWastage.length > 0 && (
        <div className="rounded-2xl border border-[#EADDD0] bg-white p-5 shadow-2xs space-y-3">
          <div className="flex items-center gap-2 border-b border-[#F0E6D8] pb-3">
            <Trash2 size={18} className="text-red-600" />
            <h2 className="text-base font-bold text-[#1B1713]">
              Recorded Wastage &amp; Disposal ({batchWastage.length})
            </h2>
          </div>
          <div className="space-y-2">
            {batchWastage.map((w) => (
              <div
                key={w.wastageId}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-[#F0E6D8] bg-[#FAF7F2] px-4 py-2.5 text-xs"
              >
                <div>
                  <span className="font-bold text-[#1B1713]">
                    {w.quantity} {product.unit} disposed
                  </span>
                  <span className="text-[#7E7469] ml-2">• {w.reason}</span>
                </div>
                <div className="text-[11px] font-mono text-[#7E7469]">
                  {new Date(w.recordedAt).toLocaleString()}
                  {w.blockchainTxId ? ` • Tx: ${shortUuid(w.blockchainTxId)}` : ''}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal: Log Temperature */}
      {isTempModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-[#EADDD0] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#F0E6D8] pb-3">
              <h2 className="text-base font-bold text-[#1B1713]">Record Storage Temperature</h2>
              <button
                onClick={() => setIsTempModalOpen(false)}
                className="rounded-full p-1 text-[#8A8177] hover:bg-[#F6F2EA]"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleLogTempSubmit} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#7E7469] mb-1">
                    Chiller Temperature (°C) *
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={tempC}
                    onChange={(e) => setTempC(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#D5C6B5] px-3 py-2 text-sm font-bold text-[#1B1713]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#7E7469] mb-1">
                    Relative Humidity (%)
                  </label>
                  <input
                    type="number"
                    step="1"
                    value={humidityPct}
                    onChange={(e) => setHumidityPct(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#D5C6B5] px-3 py-2 text-sm font-bold text-[#1B1713]"
                  />
                </div>
              </div>
              <p className="text-[11px] text-[#7E7469]">
                Standard safe threshold: 2.0°C to 6.0°C
              </p>

              <div>
                <label className="block text-xs font-semibold text-[#7E7469] mb-1">
                  Storage Location
                </label>
                <input
                  type="text"
                  value={tempLocation}
                  onChange={(e) => setTempLocation(e.target.value)}
                  className="w-full rounded-xl border border-[#D5C6B5] px-3 py-2 text-xs text-[#1B1713]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#7E7469] mb-1">
                  Observation Notes
                </label>
                <textarea
                  rows={2}
                  value={tempNotes}
                  onChange={(e) => setTempNotes(e.target.value)}
                  placeholder="e.g. Verified with digital calibrated probe during morning check."
                  className="w-full rounded-xl border border-[#D5C6B5] p-2 text-xs"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-[#F0E6D8]">
                <button
                  type="button"
                  onClick={() => setIsTempModalOpen(false)}
                  className="rounded-xl border border-[#D5C6B5] px-4 py-2 text-xs font-semibold text-[#1B1713]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#3E2B22] px-5 py-2 text-xs font-semibold text-white"
                >
                  Commit to Ledger
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Record Wastage / Disposal */}
      {isWasteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-[#EADDD0] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#F0E6D8] pb-3">
              <h2 className="text-base font-bold text-red-700">Record Stock Disposal / Wastage</h2>
              <button
                onClick={() => setIsWasteModalOpen(false)}
                className="rounded-full p-1 text-[#8A8177] hover:bg-[#F6F2EA]"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleWastageSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#7E7469] mb-1">
                  Quantity to Dispose (Max: {availableQuantity} {product.unit}) *
                </label>
                <input
                  type="number"
                  min="1"
                  max={Math.max(1, availableQuantity)}
                  required
                  value={wasteQty}
                  onChange={(e) => setWasteQty(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#D5C6B5] px-3 py-2 text-sm font-bold text-[#1B1713]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#7E7469] mb-1">
                  Reason for Disposal *
                </label>
                <select
                  value={wasteReason}
                  onChange={(e) => setWasteReason(e.target.value)}
                  className="w-full rounded-xl border border-[#D5C6B5] px-3 py-2 text-xs"
                >
                  <option value="Expired Shelf-Life Removal">Expired Shelf-Life Removal</option>
                  <option value="Packaging Leak / Damage">Packaging Leak / Damage</option>
                  <option value="Cold Chain Temperature Abuse">Cold Chain Temperature Abuse</option>
                  <option value="Donation to Food Bank">Donation to Food Bank</option>
                  <option value="Composting / Bio-recycling">Composting / Bio-recycling</option>
                </select>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-[#F0E6D8]">
                <button
                  type="button"
                  onClick={() => setIsWasteModalOpen(false)}
                  className="rounded-xl border border-[#D5C6B5] px-4 py-2 text-xs font-semibold text-[#1B1713]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-red-700 px-5 py-2 text-xs font-semibold text-white hover:bg-red-800"
                >
                  Confirm Disposal on Ledger
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
