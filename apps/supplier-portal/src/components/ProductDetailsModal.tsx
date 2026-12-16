import React, { useState } from 'react';
import type { PortalEvent, PortalProduct, PortalTransaction, PortalUser, RoleName } from '../types';
import { portalService } from '../services/portalService';
import { formatProductStatus, formatRoleLabel, shortUuid } from '../utils/formatters';
import { EventTimeline } from './EventTimeline';
import {
  X,
  QrCode,
  Building2,
  FileText,
  History,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Boxes,
  Thermometer,
  Package,
  AlertTriangle,
} from 'lucide-react';

interface ProductDetailsModalProps {
  product: PortalProduct;
  events: PortalEvent[];
  transactions: PortalTransaction[];
  currentUserRole: RoleName;
  currentUser?: PortalUser;
  onClose: () => void;
  onOpenQR: (product: PortalProduct) => void;
  onInspectTx: (tx: PortalTransaction) => void;
}

export const ProductDetailsModal: React.FC<ProductDetailsModalProps> = ({
  product,
  events,
  transactions,
  currentUserRole,
  currentUser,
  onClose,
  onOpenQR,
  onInspectTx,
}) => {
  const [activeTab, setActiveTab] = useState<
    'overview' | 'manufacturing' | 'ledger_telemetry' | 'ingredients' | 'timeline'
  >('overview');

  const [changeType, setChangeType] = useState<'wastage' | 'damage' | 'expiry_writeoff' | 'adjustment'>('wastage');
  const [qtyDelta, setQtyDelta] = useState<string>('1');
  const [qtyReason, setQtyReason] = useState<string>('');
  const [qtyLocation, setQtyLocation] = useState<string>(
    currentUser?.facilityLocation || product.manufacturingDetails.location
  );
  const [qtySavedMsg, setQtySavedMsg] = useState<string | null>(null);

  const canAdjustQuantity =
    !!currentUser &&
    currentUser.role !== 'CONSUMER' &&
    (currentUser.role === 'ADMIN' || currentUser.approvalStatus === 'approved');

  const handleRecordQtyChange = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    const num = parseFloat(qtyDelta);
    if (!Number.isFinite(num) || num === 0) return;

    portalService.recordQuantityChange({
      productId: product.productId,
      changeType,
      quantityDelta: num,
      reason: qtyReason.trim() || `${changeType.replace(/_/g, ' ')} logged during inspection`,
      location: qtyLocation.trim() || currentUser.facilityLocation,
      user: currentUser,
    });
    setQtyDelta('1');
    setQtyReason('');
    setQtySavedMsg('Batch quantity change committed to ledger.');
    setTimeout(() => setQtySavedMsg(null), 3000);
  };

  const getStatusBadge = (status: string) => {
    const label = formatProductStatus(status);
    if (status === 'AT_RETAILER' || status === 'SOLD') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#1B1713] bg-[#A9D1AB] rounded-md capitalize">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#3E2B22]" />
          {label}
        </span>
      );
    }
    if (status === 'IN_TRANSIT') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#3E2B22] bg-[#EADDD0] rounded-md border border-[#DDD4C8] capitalize">
          <Clock className="w-3.5 h-3.5 text-[#747E67]" />
          {label}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#1B1713] bg-[#F6F2EA] rounded-md border border-[#DDD4C8] capitalize">
        {label}
      </span>
    );
  };

  const telemetryLogs = product.telemetryLogs || [];
  const quantityHistory = product.quantityHistory || [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1713]/60 backdrop-blur-xs p-4">
      <div className="bg-[#FFFFFF] rounded-xl shadow-2xl border border-[#DDD4C8] max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EADDD0] bg-[#F6F2EA]">
          <div className="flex items-center gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-semibold text-[#1B1713]">{product.name}</h3>
                <span
                  className="text-xs font-mono px-2 py-0.5 bg-[#EADDD0] text-[#3E2B22] rounded"
                  title={product.productId}
                >
                  {shortUuid(product.productId)}
                </span>
              </div>
              <p className="text-xs text-[#837A72] mt-0.5">
                Category: {product.category || 'General'} · Batch #{product.manufacturingDetails.batchNumber}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => onOpenQR(product)}
              className="flex items-center gap-1.5 py-1.5 px-3 text-xs font-medium text-[#1B1713] bg-[#EADDD0] hover:bg-[#DDD4C8] rounded-lg border border-[#DDD4C8] transition-colors"
            >
              <QrCode className="w-3.5 h-3.5 text-[#747E67]" />
              QR Code
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-[#837A72] hover:text-[#1B1713] hover:bg-[#EADDD0] rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tabs Bar */}
        <div className="flex overflow-x-auto border-b border-[#EADDD0] px-6 gap-5 text-xs font-medium bg-[#FFFFFF] shrink-0">
          <button
            onClick={() => setActiveTab('overview')}
            className={`py-3 border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'overview'
                ? 'border-[#747E67] text-[#1B1713] font-semibold'
                : 'border-transparent text-[#837A72] hover:text-[#1B1713]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Overview
          </button>
          <button
            onClick={() => setActiveTab('manufacturing')}
            className={`py-3 border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'manufacturing'
                ? 'border-[#747E67] text-[#1B1713] font-semibold'
                : 'border-transparent text-[#837A72] hover:text-[#1B1713]'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            Mfg & Packing
          </button>
          <button
            onClick={() => setActiveTab('ledger_telemetry')}
            className={`py-3 border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'ledger_telemetry'
                ? 'border-[#747E67] text-[#1B1713] font-semibold'
                : 'border-transparent text-[#837A72] hover:text-[#1B1713]'
            }`}
          >
            <Boxes className="w-3.5 h-3.5" />
            Quantity & Telemetry ({quantityHistory.length + telemetryLogs.length})
          </button>
          <button
            onClick={() => setActiveTab('ingredients')}
            className={`py-3 border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'ingredients'
                ? 'border-[#747E67] text-[#1B1713] font-semibold'
                : 'border-transparent text-[#837A72] hover:text-[#1B1713]'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Ingredients & Specs
          </button>
          <button
            onClick={() => setActiveTab('timeline')}
            className={`py-3 border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'timeline'
                ? 'border-[#747E67] text-[#1B1713] font-semibold'
                : 'border-transparent text-[#837A72] hover:text-[#1B1713]'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Audit Trail ({events.length})
          </button>
        </div>

        {/* Tab Content Body */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1 bg-[#FFFFFF]">
          {activeTab === 'overview' && (
            <div className="space-y-4 text-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between p-4 bg-[#F6F2EA] border border-[#DDD4C8] rounded-lg gap-3">
                <div>
                  <div className="text-[#837A72] text-[11px]">Current Custody & Stage</div>
                  <div className="text-sm font-semibold text-[#1B1713] mt-0.5">
                    {product.currentHolderOrg} ({formatRoleLabel(product.currentHolderRole)})
                  </div>
                </div>
                <div>{getStatusBadge(product.status)}</div>
              </div>

              <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#EADDD0]">
                <div className="p-3.5">
                  <span className="text-[11px] text-[#837A72]">Initial Batch Qty</span>
                  <div className="text-base font-bold font-mono tabular-nums text-[#1B1713] mt-0.5">
                    {product.quantityOriginal} {product.unit}
                  </div>
                </div>
                <div className="p-3.5">
                  <span className="text-[11px] text-[#837A72]">Available Stock</span>
                  <div className="text-base font-bold font-mono tabular-nums text-[#747E67] mt-0.5">
                    {product.currentQuantity} {product.unit}
                  </div>
                </div>
                <div className="p-3.5">
                  <span className="text-[11px] text-[#837A72]">Sold Units</span>
                  <div className="text-base font-bold font-mono tabular-nums text-[#1B1713] mt-0.5">
                    {product.soldQuantity} {product.unit}
                  </div>
                </div>
                <div className="p-3.5">
                  <span className="text-[11px] text-[#837A72]">Wasted / Damaged</span>
                  <div className="text-base font-bold font-mono tabular-nums text-[#3E2B22] mt-0.5">
                    {product.wastedQuantity} {product.unit}
                  </div>
                </div>
              </div>

              <div className="p-4 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg">
                <div className="text-[#837A72] text-[11px] font-medium mb-1">Product Description</div>
                <p className="text-[#3E2B22] leading-relaxed text-xs">
                  {product.description || 'No description provided.'}
                </p>
              </div>

              <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-x divide-[#EADDD0]">
                <div className="p-3.5 space-y-1">
                  <span className="text-[#837A72] text-[11px]">Internal SKU</span>
                  <p className="font-mono font-medium text-[#1B1713]">{product.sku || '—'}</p>
                </div>
                <div className="p-3.5 space-y-1">
                  <span className="text-[#837A72] text-[11px]">Product Category</span>
                  <p className="font-medium text-[#1B1713]">{product.category || 'General'}</p>
                </div>
                <div className="p-3.5 space-y-1">
                  <span className="text-[#837A72] text-[11px]">Unit Price</span>
                  <p className="font-mono font-medium text-[#1B1713] tabular-nums">
                    ${product.basePrice?.toFixed(2) || '25.00'} / {product.unit}
                  </p>
                </div>
                <div className="p-3.5 space-y-1">
                  <span className="text-[#837A72] text-[11px]">Manufacturing Date</span>
                  <p className="font-mono text-[#1B1713]">{product.manufacturingDate}</p>
                </div>
                <div className="p-3.5 space-y-1">
                  <span className="text-[#837A72] text-[11px]">Packing Date</span>
                  <p className="font-mono text-[#1B1713]">
                    {product.packingDetails?.packingDate || product.manufacturingDate}
                  </p>
                </div>
                <div className="p-3.5 space-y-1">
                  <span className="text-[#837A72] text-[11px]">Expiry Date</span>
                  <p className="font-mono text-[#1B1713]">{product.expiryDate || 'N/A'}</p>
                </div>
              </div>

              {product.additionalInfo && (
                <div className="p-3 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg">
                  <span className="text-[#837A72]">Storage & Handling Notes</span>
                  <p className="text-[#3E2B22] mt-1">{product.additionalInfo}</p>
                </div>
              )}
            </div>
          )}

          {activeTab === 'manufacturing' && (
            <div className="space-y-4 text-xs">
              <div className="p-3 bg-[#EADDD0]/50 border border-[#EADDD0] rounded-lg text-[#3E2B22] leading-relaxed text-[11px]">
                <strong>Compliance Note (FR2):</strong> The manufacturing and packing parameters below were
                cryptographically signed by the originating manufacturer at registration.
              </div>

              <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-x divide-[#EADDD0]">
                <div className="p-3.5 space-y-1">
                  <span className="text-[#837A72] text-[11px]">Facility Name</span>
                  <p className="font-semibold text-[#1B1713]">
                    {product.manufacturingDetails.facilityName || 'N/A'}
                  </p>
                </div>
                <div className="p-3.5 space-y-1">
                  <span className="text-[#837A72] text-[11px]">Facility Location</span>
                  <p className="font-medium text-[#1B1713]">
                    {product.manufacturingDetails.location || 'N/A'}
                  </p>
                </div>
                <div className="p-3.5 space-y-1">
                  <span className="text-[#837A72] text-[11px]">Production Batch Number</span>
                  <p className="font-mono font-medium text-[#1B1713]">
                    {product.manufacturingDetails.batchNumber || 'N/A'}
                  </p>
                </div>
                <div className="p-3.5 space-y-1">
                  <span className="text-[#837A72] text-[11px]">Production Timestamp</span>
                  <p className="font-mono text-[#1B1713]">
                    {product.manufacturingDetails.date} at {product.manufacturingDetails.time}
                  </p>
                </div>
                <div className="p-3.5 space-y-1">
                  <span className="text-[#837A72] text-[11px]">Ambient Temperature</span>
                  <p className="font-mono text-[#1B1713]">
                    {product.manufacturingDetails.ambientTemperature || 'Unspecified'}
                  </p>
                </div>
                <div className="p-3.5 space-y-1">
                  <span className="text-[#837A72] text-[11px]">Relative Humidity</span>
                  <p className="font-mono text-[#1B1713]">
                    {product.manufacturingDetails.humidity || 'Unspecified'}
                  </p>
                </div>
              </div>

              <div className="p-4 bg-[#F6F2EA] border border-[#DDD4C8] rounded-lg space-y-3">
                <div className="flex items-center gap-1.5 font-semibold text-[#1B1713]">
                  <Package className="w-4 h-4 text-[#747E67]" />
                  <span>Packing Specifications (FR2)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <span className="text-[#837A72] text-[11px] block">Packing Date</span>
                    <span className="font-mono font-medium text-[#1B1713]">
                      {product.packingDetails?.packingDate || product.manufacturingDate}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#837A72] text-[11px] block">Packaging Type</span>
                    <span className="font-medium text-[#1B1713]">
                      {product.packingDetails?.packagingType || 'Standard Sealed Carton'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#837A72] text-[11px] block">Packing Line / Location</span>
                    <span className="font-medium text-[#1B1713]">
                      {product.packingDetails?.packingLocation || product.manufacturingDetails.location}
                    </span>
                  </div>
                </div>
              </div>

              {product.manufacturingDetails.qualityControlOfficer && (
                <div className="p-3 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg">
                  <span className="text-[#837A72]">Quality Control Officer</span>
                  <p className="font-medium text-[#1B1713] mt-0.5">
                    {product.manufacturingDetails.qualityControlOfficer}
                  </p>
                </div>
              )}

              {product.manufacturingDetails.notes && (
                <div className="p-3 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg">
                  <span className="text-[#837A72]">Manufacturing Observation Notes</span>
                  <p className="text-[#3E2B22] mt-1 leading-relaxed">
                    {product.manufacturingDetails.notes}
                  </p>
                </div>
              )}
            </div>
          )}

          {activeTab === 'ledger_telemetry' && (
            <div className="space-y-5 text-xs">
              {canAdjustQuantity && (
                <form
                  onSubmit={handleRecordQtyChange}
                  className="p-4 bg-[#F6F2EA] border border-[#DDD4C8] rounded-lg space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 font-semibold text-[#1B1713]">
                      <AlertTriangle className="w-4 h-4 text-[#747E67]" />
                      <span>Record Batch Quantity Change / Wastage (FR4)</span>
                    </div>
                    <span className="font-mono text-[11px] text-[#3E2B22] tabular-nums">
                      Current Stock: {product.currentQuantity} {product.unit}
                    </span>
                  </div>

                  {qtySavedMsg && (
                    <div className="p-2 rounded bg-[#A9D1AB]/40 text-[#1B1713] text-[11px] font-medium">
                      {qtySavedMsg}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-[#837A72] mb-1">Change Type</label>
                      <select
                        value={changeType}
                        onChange={(e) =>
                          setChangeType(
                            e.target.value as 'wastage' | 'damage' | 'expiry_writeoff' | 'adjustment'
                          )
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#DDD4C8] bg-[#FFFFFF] text-[#1B1713]"
                      >
                        <option value="wastage">Spoilage / Wastage (-)</option>
                        <option value="damage">Transit / Handling Damage (-)</option>
                        <option value="expiry_writeoff">Expiry Write-off (-)</option>
                        <option value="adjustment">Audit Count Adjustment (+/-)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#837A72] mb-1">
                        Quantity ({product.unit})
                      </label>
                      <input
                        type="number"
                        required
                        min={changeType === 'adjustment' ? -99999 : 1}
                        step="1"
                        value={qtyDelta}
                        onChange={(e) => setQtyDelta(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#DDD4C8] bg-[#FFFFFF] text-[#1B1713] font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#837A72] mb-1">Facility Location</label>
                      <input
                        type="text"
                        required
                        value={qtyLocation}
                        onChange={(e) => setQtyLocation(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#DDD4C8] bg-[#FFFFFF] text-[#1B1713]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#837A72] mb-1">Reason / Notes</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Broken seal on 4 units"
                        value={qtyReason}
                        onChange={(e) => setQtyReason(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#DDD4C8] bg-[#FFFFFF] text-[#1B1713]"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 rounded-lg bg-[#3E2B22] hover:bg-[#1B1713] text-[#F6F2EA] font-semibold text-xs"
                    >
                      Commit Quantity Update On-Chain
                    </button>
                  </div>
                </form>
              )}

              <div className="border border-[#DDD4C8] rounded-lg overflow-hidden">
                <div className="px-4 py-2.5 bg-[#F6F2EA] border-b border-[#EADDD0] font-semibold text-[#1B1713] flex items-center justify-between">
                  <span>Batch Quantity Ledger (FR4)</span>
                  <span className="text-[11px] text-[#837A72] font-normal">
                    {quantityHistory.length} recorded changes
                  </span>
                </div>
                {quantityHistory.length === 0 ? (
                  <div className="p-6 text-center text-[#837A72]">No quantity adjustments logged.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-[#F6F2EA]/50 text-[#3E2B22] border-b border-[#EADDD0]">
                        <tr>
                          <th className="py-2 px-3 font-semibold">Timestamp</th>
                          <th className="py-2 px-3 font-semibold">Type</th>
                          <th className="py-2 px-3 font-semibold">Delta</th>
                          <th className="py-2 px-3 font-semibold">Before → After</th>
                          <th className="py-2 px-3 font-semibold">Organization & Reason</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EADDD0]">
                        {quantityHistory.map((q) => (
                          <tr key={q.id} className="hover:bg-[#F6F2EA]/40">
                            <td className="py-2 px-3 font-mono text-[#837A72] whitespace-nowrap">
                              {new Date(q.timestamp).toLocaleDateString()}
                            </td>
                            <td className="py-2 px-3 capitalize font-medium text-[#1B1713]">
                              {q.changeType.replace(/_/g, ' ')}
                            </td>
                            <td className="py-2 px-3 font-mono font-bold tabular-nums text-[#3E2B22]">
                              {q.delta >= 0 ? `+${q.delta}` : q.delta} {product.unit}
                            </td>
                            <td className="py-2 px-3 font-mono tabular-nums text-[#1B1713]">
                              {q.quantityBefore} → {q.quantityAfter}
                            </td>
                            <td className="py-2 px-3 text-[#3E2B22]">
                              <span className="font-medium text-[#1B1713]">{q.recordedByOrg}</span> ·{' '}
                              {q.reason}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="border border-[#DDD4C8] rounded-lg overflow-hidden">
                <div className="px-4 py-2.5 bg-[#F6F2EA] border-b border-[#EADDD0] font-semibold text-[#1B1713] flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Thermometer className="w-3.5 h-3.5 text-[#747E67]" />
                    Transportation, Storage & Temperature Logs (FR5)
                  </span>
                  <span className="text-[11px] text-[#837A72] font-normal">
                    {telemetryLogs.length} checkpoints
                  </span>
                </div>
                {telemetryLogs.length === 0 ? (
                  <div className="p-6 text-center text-[#837A72]">
                    No environmental telemetry recorded yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-[#F6F2EA]/50 text-[#3E2B22] border-b border-[#EADDD0]">
                        <tr>
                          <th className="py-2 px-3 font-semibold">Timestamp</th>
                          <th className="py-2 px-3 font-semibold">Location & Zone</th>
                          <th className="py-2 px-3 font-semibold">Temp / RH</th>
                          <th className="py-2 px-3 font-semibold">Transport / Vehicle</th>
                          <th className="py-2 px-3 font-semibold">Stakeholder & Notes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EADDD0]">
                        {telemetryLogs.map((t) => (
                          <tr key={t.id} className="hover:bg-[#F6F2EA]/40">
                            <td className="py-2 px-3 font-mono text-[#837A72] whitespace-nowrap">
                              {new Date(t.timestamp).toLocaleString([], {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </td>
                            <td className="py-2 px-3 text-[#1B1713]">
                              <div className="font-medium">{t.location}</div>
                              {t.storageZone && (
                                <div className="text-[10px] text-[#837A72]">Zone: {t.storageZone}</div>
                              )}
                            </td>
                            <td className="py-2 px-3 font-mono tabular-nums text-[#747E67] font-semibold">
                              {typeof t.temperatureCelsius === 'number'
                                ? `${t.temperatureCelsius}°C`
                                : '—'}
                              {typeof t.humidityPercent === 'number' ? ` · ${t.humidityPercent}%` : ''}
                            </td>
                            <td className="py-2 px-3 text-[#3E2B22]">
                              {t.transportMode || 'Facility Storage'}
                              {t.vehicleId && (
                                <div className="font-mono text-[10px] text-[#837A72]">
                                  {t.vehicleId}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-3 text-[#3E2B22]">
                              <span className="font-medium text-[#1B1713]">{t.recordedByOrg}</span>
                              {t.notes ? ` · ${t.notes}` : ''}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'ingredients' && (
            <div className="space-y-4 text-xs">
              <div className="p-4 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg">
                <div className="text-[#837A72] text-[11px] font-medium mb-2">
                  Formulated Ingredients / Components
                </div>
                {product.ingredients && product.ingredients.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {product.ingredients.map((item, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-1 bg-[#EADDD0] text-[#1B1713] rounded-md border border-[#DDD4C8] text-xs font-medium"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[#837A72] italic">No ingredients specified for this item.</p>
                )}
              </div>

              {product.nutritionalInfo && (
                <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg overflow-hidden">
                  <div className="px-4 py-2.5 bg-[#F6F2EA] border-b border-[#EADDD0] text-[#1B1713] text-[11px] font-semibold">
                    Analytical & Specification Profile
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 divide-x divide-y divide-[#EADDD0]">
                    {product.nutritionalInfo.servingSize && (
                      <div className="p-3">
                        <span className="text-[#837A72] text-[10px]">Serving Size</span>
                        <p className="font-medium text-[#1B1713] mt-0.5">
                          {product.nutritionalInfo.servingSize}
                        </p>
                      </div>
                    )}
                    {product.nutritionalInfo.calories && (
                      <div className="p-3">
                        <span className="text-[#837A72] text-[10px]">Calories</span>
                        <p className="font-mono font-medium text-[#1B1713] mt-0.5">
                          {product.nutritionalInfo.calories}
                        </p>
                      </div>
                    )}
                    {product.nutritionalInfo.protein && (
                      <div className="p-3">
                        <span className="text-[#837A72] text-[10px]">Protein</span>
                        <p className="font-mono font-medium text-[#1B1713] mt-0.5">
                          {product.nutritionalInfo.protein}
                        </p>
                      </div>
                    )}
                    {product.nutritionalInfo.carbohydrates && (
                      <div className="p-3">
                        <span className="text-[#837A72] text-[10px]">Carbohydrates</span>
                        <p className="font-mono font-medium text-[#1B1713] mt-0.5">
                          {product.nutritionalInfo.carbohydrates}
                        </p>
                      </div>
                    )}
                    {product.nutritionalInfo.fat && (
                      <div className="p-3">
                        <span className="text-[#837A72] text-[10px]">Total Fat</span>
                        <p className="font-mono font-medium text-[#1B1713] mt-0.5">
                          {product.nutritionalInfo.fat}
                        </p>
                      </div>
                    )}
                  </div>

                  {product.nutritionalInfo.customFields &&
                    product.nutritionalInfo.customFields.length > 0 && (
                      <div className="border-t border-[#EADDD0] grid grid-cols-2 divide-x divide-y divide-[#EADDD0]">
                        {product.nutritionalInfo.customFields.map((cf, idx) => (
                          <div key={idx} className="p-3">
                            <span className="text-[#837A72] text-[10px]">{cf.label}</span>
                            <p className="font-medium text-[#1B1713] mt-0.5">{cf.value}</p>
                          </div>
                        ))}
                      </div>
                    )}
                </div>
              )}
            </div>
          )}

          {activeTab === 'timeline' && (
            <div className="py-2">
              <EventTimeline
                events={events}
                transactions={transactions}
                onInspectTx={onInspectTx}
              />
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between px-6 py-3 border-t border-[#EADDD0] bg-[#F6F2EA]">
          <div className="text-[11px] text-[#837A72]">
            Current Viewer Permission:{' '}
            <span className="font-medium text-[#1B1713]">{formatRoleLabel(currentUserRole)}</span>
          </div>
          <button
            onClick={onClose}
            className="py-1.5 px-4 text-xs font-medium text-[#1B1713] bg-[#FFFFFF] border border-[#DDD4C8] hover:bg-[#EADDD0] rounded-lg transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
