import React, { useState } from 'react';
import type {
  AttributeDataType,
  PortalEvent,
  PortalProduct,
  PortalTransaction,
  PortalUser,
  RoleName,
} from '../types';
import { USE_MOCK } from '../services/apiClient';
import { batchService } from '../services/batchService';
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
  Plus,
  SlidersHorizontal,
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
  onProductUpdated?: () => void;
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
  onProductUpdated,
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
  const [showInlinePropForm, setShowInlinePropForm] = useState(false);
  const [inlineProp, setInlineProp] = useState<{
    name: string;
    dataType: AttributeDataType;
    value: string;
    unit: string;
    description: string;
    submitForPromotion: boolean;
  }>({
    name: '',
    dataType: 'TEXT',
    value: '',
    unit: '',
    description: '',
    submitForPromotion: false,
  });
  const [inlinePropError, setInlinePropError] = useState<string | null>(null);
  const [savingInlineProp, setSavingInlineProp] = useState(false);

  const canAddCustomProperty =
    !USE_MOCK &&
    !!currentUser &&
    (currentUser.role === 'ADMIN' ||
      (currentUser.role === 'MANUFACTURER' && currentUser.userId === product.createdBy));

  const handleSaveInlineCustomProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    setInlinePropError(null);
    if (!inlineProp.name.trim()) {
      setInlinePropError('Property name is required.');
      return;
    }
    let val: string | number | boolean = inlineProp.value.trim();
    if (inlineProp.dataType === 'NUMBER') {
      const n = Number(inlineProp.value);
      if (inlineProp.value.trim() === '' || !Number.isFinite(n)) {
        setInlinePropError('Enter a valid numeric value.');
        return;
      }
      val = n;
    } else if (inlineProp.dataType === 'BOOLEAN') {
      val = inlineProp.value === 'true';
    } else if (!val) {
      setInlinePropError('Property value is required.');
      return;
    }

    setSavingInlineProp(true);
    try {
      await batchService.addCustomProperty(product.productId, {
        name: inlineProp.name.trim(),
        dataType: inlineProp.dataType,
        value: val,
        unit: inlineProp.unit.trim() || undefined,
        description: inlineProp.description.trim() || undefined,
        submitForPromotion: inlineProp.submitForPromotion,
      });
      setInlineProp({
        name: '',
        dataType: 'TEXT',
        value: '',
        unit: '',
        description: '',
        submitForPromotion: false,
      });
      setShowInlinePropForm(false);
      onProductUpdated?.();
    } catch (err) {
      setInlinePropError(err instanceof Error ? err.message : 'Failed to add custom property.');
    } finally {
      setSavingInlineProp(false);
    }
  };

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
                  {product.publicProductId || shortUuid(product.productId)}
                </span>
                {product.trackingMode && (
                  <span className="text-[10px] font-mono px-2 py-0.5 bg-[#747E67] text-white rounded">
                    {product.trackingMode}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#837A72] mt-0.5">
                {product.category || 'General'}
                {product.subcategory ? ` / ${product.subcategory}` : ''} · Batch #
                {product.batchNumber || product.manufacturingDetails.batchNumber}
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
                  <span className="text-[#837A72] text-[11px]">QR & Product Identifiers</span>
                  <p className="font-mono font-semibold text-[#1B1713]">
                    {product.publicProductId || shortUuid(product.productId)}
                  </p>
                  <p className="font-mono text-[10px] text-[#837A72] break-all">{product.productId}</p>
                </div>
                <div className="p-3.5 space-y-1">
                  <span className="text-[#837A72] text-[11px]">Category & Subcategory</span>
                  <p className="font-medium text-[#1B1713]">
                    {product.category || 'General'}
                    {product.subcategory ? ` → ${product.subcategory}` : ''}
                  </p>
                </div>
                <div className="p-3.5 space-y-1">
                  <span className="text-[#837A72] text-[11px]">Manufacturer Base Price</span>
                  <p className="font-mono font-medium text-[#1B1713] tabular-nums">
                    ${product.basePrice?.toFixed(2) || '0.00'} / {product.unit}
                  </p>
                </div>
                {product.sku && (
                  <div className="p-3.5 space-y-1">
                    <span className="text-[#837A72] text-[11px]">Internal SKU</span>
                    <p className="font-mono font-medium text-[#1B1713]">{product.sku}</p>
                  </div>
                )}
                {product.brand && (
                  <div className="p-3.5 space-y-1">
                    <span className="text-[#837A72] text-[11px]">Brand</span>
                    <p className="font-medium text-[#1B1713]">{product.brand}</p>
                  </div>
                )}
                {product.countryOfOrigin && (
                  <div className="p-3.5 space-y-1">
                    <span className="text-[#837A72] text-[11px]">Country of Origin</span>
                    <p className="font-medium text-[#1B1713]">{product.countryOfOrigin}</p>
                  </div>
                )}
                {product.manufacturingDate && (
                  <div className="p-3.5 space-y-1">
                    <span className="text-[#837A72] text-[11px]">Manufacturing Date</span>
                    <p className="font-mono text-[#1B1713]">{product.manufacturingDate}</p>
                  </div>
                )}
                {product.expiryDate && (
                  <div className="p-3.5 space-y-1">
                    <span className="text-[#837A72] text-[11px]">Expiry Date</span>
                    <p className="font-mono text-[#1B1713]">{product.expiryDate}</p>
                  </div>
                )}
                {product.productType && (
                  <div className="p-3.5 space-y-1">
                    <span className="text-[#837A72] text-[11px]">Catalogue ProductType</span>
                    <p className="font-mono text-[#1B1713]">
                      {product.productType.publicTypeId} (v{product.attributeVersion || product.productType.attributeVersion || 1})
                    </p>
                  </div>
                )}
              </div>

              {/* Individual Physical Unit Identity */}
              {product.productUnit && (
                <div className="p-4 bg-[#F6F2EA]/60 border border-[#DDD4C8] rounded-lg space-y-2">
                  <div className="font-semibold text-[#1B1713]">Individual Physical Unit Identity</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <span className="text-[10px] text-[#837A72] block">Public Unit ID</span>
                      <span className="font-mono font-semibold text-[#1B1713]">{product.productUnit.publicUnitId}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#837A72] block">Serial Number</span>
                      <span className="font-mono font-semibold text-[#1B1713]">{product.productUnit.serialNumber}</span>
                    </div>
                    {product.productUnit.imei && (
                      <div>
                        <span className="text-[10px] text-[#837A72] block">IMEI</span>
                        <span className="font-mono text-[#1B1713]">{product.productUnit.imei}</span>
                      </div>
                    )}
                    {product.productUnit.warrantyInfo?.warrantyMonths !== undefined && (
                      <div>
                        <span className="text-[10px] text-[#837A72] block">Warranty</span>
                        <span className="font-mono text-[#1B1713]">
                          {product.productUnit.warrantyInfo.warrantyMonths} months
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Hybrid Batch Tracked Units */}
              {product.batch?.units && product.batch.units.length > 0 && (
                <div className="p-4 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg space-y-2">
                  <div className="font-semibold text-[#1B1713]">
                    Tracked Units in Hybrid Batch ({product.batch.units.length})
                  </div>
                  <div className="max-h-44 overflow-y-auto divide-y divide-[#EADDD0] border border-[#EADDD0] rounded">
                    {product.batch.units.map((u) => (
                      <div key={u.unitId} className="px-3 py-2 flex items-center justify-between text-xs">
                        <div>
                          <span className="font-mono font-semibold text-[#1B1713]">{u.publicUnitId}</span>
                          <span className="text-[#837A72] ml-2 font-mono">S/N: {u.serialNumber}</span>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-[#F6F2EA] text-[10px] font-mono text-[#3E2B22]">
                          {u.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Category-Specific Attributes */}
              {product.attributes && Object.keys(product.attributes).length > 0 && (
                <div className="p-4 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg space-y-2.5">
                  <div className="flex items-center gap-1.5 font-semibold text-[#1B1713]">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#747E67]" />
                    <span>Category-Specific Attributes</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {Object.entries(product.attributes).map(([key, entry]) => (
                      <div key={key} className="p-2.5 rounded bg-[#F6F2EA]/60 border border-[#EADDD0]">
                        <span className="text-[10px] uppercase tracking-wide text-[#837A72] block">
                          {key.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ')}
                        </span>
                        <span className="font-medium text-[#1B1713]">
                          {typeof entry.value === 'boolean'
                            ? entry.value
                              ? 'Yes'
                              : 'No'
                            : String(entry.value)}
                          {entry.unit ? ` ${entry.unit}` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Manufacturer-Defined Custom Properties */}
              {((product.customProperties && product.customProperties.length > 0) ||
                canAddCustomProperty) && (
                <div className="p-4 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#1B1713]">
                      Custom Properties ({product.customProperties?.length || 0})
                    </span>
                    {canAddCustomProperty && (
                      <button
                        type="button"
                        onClick={() => setShowInlinePropForm((v) => !v)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium border border-[#747E67] text-[#747E67] hover:bg-[#F6F2EA]"
                      >
                        <Plus className="w-3 h-3" />
                        Add New Property
                      </button>
                    )}
                  </div>

                  {showInlinePropForm && (
                    <form
                      onSubmit={handleSaveInlineCustomProperty}
                      className="p-3 rounded-lg bg-[#F6F2EA]/70 border border-[#DDD4C8] space-y-2"
                    >
                      {inlinePropError && (
                        <div className="text-[11px] text-red-700 font-medium">{inlinePropError}</div>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          placeholder="Property name *"
                          value={inlineProp.name}
                          onChange={(e) => setInlineProp({ ...inlineProp, name: e.target.value })}
                          className="border border-[#DDD4C8] bg-white rounded p-1.5 text-xs"
                        />
                        <select
                          value={inlineProp.dataType}
                          onChange={(e) =>
                            setInlineProp({
                              ...inlineProp,
                              dataType: e.target.value as AttributeDataType,
                              value: e.target.value === 'BOOLEAN' ? 'true' : '',
                            })
                          }
                          className="border border-[#DDD4C8] bg-white rounded p-1.5 text-xs"
                        >
                          <option value="TEXT">Text</option>
                          <option value="NUMBER">Number</option>
                          <option value="BOOLEAN">Boolean</option>
                          <option value="DATE">Date</option>
                        </select>
                        <input
                          type="text"
                          placeholder="Unit (optional)"
                          value={inlineProp.unit}
                          onChange={(e) => setInlineProp({ ...inlineProp, unit: e.target.value })}
                          className="border border-[#DDD4C8] bg-white rounded p-1.5 text-xs"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {inlineProp.dataType === 'BOOLEAN' ? (
                          <select
                            value={inlineProp.value || 'true'}
                            onChange={(e) => setInlineProp({ ...inlineProp, value: e.target.value })}
                            className="border border-[#DDD4C8] bg-white rounded p-1.5 text-xs"
                          >
                            <option value="true">True</option>
                            <option value="false">False</option>
                          </select>
                        ) : (
                          <input
                            type={
                              inlineProp.dataType === 'NUMBER'
                                ? 'number'
                                : inlineProp.dataType === 'DATE'
                                ? 'date'
                                : 'text'
                            }
                            step="any"
                            placeholder="Value *"
                            value={inlineProp.value}
                            onChange={(e) => setInlineProp({ ...inlineProp, value: e.target.value })}
                            className="border border-[#DDD4C8] bg-white rounded p-1.5 text-xs"
                          />
                        )}
                        <input
                          type="text"
                          placeholder="Description (optional)"
                          value={inlineProp.description}
                          onChange={(e) =>
                            setInlineProp({ ...inlineProp, description: e.target.value })
                          }
                          className="border border-[#DDD4C8] bg-white rounded p-1.5 text-xs"
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <label className="flex items-center gap-1.5 text-[11px] text-[#3E2B22]">
                          <input
                            type="checkbox"
                            checked={inlineProp.submitForPromotion}
                            onChange={(e) =>
                              setInlineProp({
                                ...inlineProp,
                                submitForPromotion: e.target.checked,
                              })
                            }
                          />
                          Submit for template promotion
                        </label>
                        <button
                          type="submit"
                          disabled={savingInlineProp}
                          className="px-3 py-1 rounded bg-[#747E67] text-white text-xs font-semibold hover:bg-[#5E6752] disabled:opacity-50"
                        >
                          {savingInlineProp ? 'Saving...' : 'Save Property'}
                        </button>
                      </div>
                    </form>
                  )}

                  {product.customProperties && product.customProperties.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {product.customProperties.map((cp) => (
                        <div
                          key={cp.propertyId || cp.key}
                          className="p-2.5 rounded border border-[#EADDD0] bg-[#F6F2EA]/40"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#1B1713]">{cp.name}</span>
                            <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-[#EADDD0] text-[#3E2B22]">
                              {cp.dataType}
                            </span>
                          </div>
                          <div className="font-mono text-[#1B1713] mt-0.5">
                            {String(cp.value)}
                            {cp.unit ? ` ${cp.unit}` : ''}
                          </div>
                          {cp.description && (
                            <p className="text-[11px] text-[#837A72] mt-0.5">{cp.description}</p>
                          )}
                          {cp.promotionStatus && cp.promotionStatus !== 'NONE' && (
                            <span className="inline-block mt-1 px-1.5 py-0.5 text-[10px] rounded bg-amber-100 text-amber-800">
                              Promotion: {cp.promotionStatus}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#837A72]">No custom properties added yet.</p>
                  )}
                </div>
              )}

              {/* Independent Manufacturing Conditions Snapshot */}
              {product.manufacturingConditions &&
                Object.keys(product.manufacturingConditions).length > 0 && (
                  <div className="p-4 bg-[#F6F2EA]/60 border border-[#DDD4C8] rounded-lg space-y-2.5">
                    <div className="flex items-center gap-1.5 font-semibold text-[#1B1713]">
                      <Thermometer className="w-3.5 h-3.5 text-[#747E67]" />
                      <span>Manufacturing & Handling Conditions Snapshot</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {Object.entries(product.manufacturingConditions).map(([k, v]) => (
                        <div key={k} className="p-2 rounded bg-white border border-[#EADDD0]">
                          <span className="text-[10px] uppercase tracking-wide text-[#837A72] block">
                            {k.replace(/([A-Z])/g, ' $1')}
                          </span>
                          <span className="font-medium text-[#1B1713]">
                            {typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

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
