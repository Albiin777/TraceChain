import React, { useState } from 'react';
import type {
  PortalEvent,
  PortalProduct,
  PortalTransaction,
  PortalUser,
  RegisterBatchResponse,
  Shipment,
} from '../types';
import { USE_MOCK } from '../services/apiClient';
import { authService } from '../services/authService';
import { batchService } from '../services/batchService';
import { portalService } from '../services/portalService';
import { RoleGuard } from '../components/RoleGuard';
import {
  formatProductStatus,
  formatRoleLabel,
  shortUuid,
  toIsoDate,
} from '../utils/formatters';
import { validateBatchRegistration } from '../utils/validation';
import { downloadDataUrlAsPng } from '../utils/qr';
import {
  QrCode,
  Send,
  Boxes,
  Clock,
  CheckCircle2,
  Search,
  Filter,
  Plus,
  Database,
  AlertTriangle,
  Download,
  X,
} from 'lucide-react';

interface ManufacturerDashboardProps {
  currentUser: PortalUser;
  products: PortalProduct[];
  shipments: Shipment[];
  transactions: PortalTransaction[];
  events: PortalEvent[];
  onOpenQR: (product: PortalProduct) => void;
  onOpenProductDetails: (product: PortalProduct) => void;
  onInspectTx: (tx: PortalTransaction) => void;
  onSeedData: () => void;
  onClearData: () => void;
  onNavigateHome?: () => void;
}

interface RegisteredBatchConfirmation extends RegisterBatchResponse {
  name: string;
  expiryDate: string;
  quantity: number;
  unit: string;
}

export const ManufacturerDashboard: React.FC<ManufacturerDashboardProps> = ({
  currentUser,
  products,
  shipments,
  transactions,
  onOpenQR,
  onOpenProductDetails,
  onSeedData,
  onClearData,
  onNavigateHome,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [showDispatchModal, setShowDispatchModal] = useState(false);
  const [selectedProductForDispatch, setSelectedProductForDispatch] = useState<PortalProduct | null>(null);
  const [selectedProductForQty, setSelectedProductForQty] = useState<PortalProduct | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [lastRegisteredBatch, setLastRegisteredBatch] = useState<RegisteredBatchConfirmation | null>(null);

  const todayIso = toIsoDate(0);
  const defaultExpiryIso = toIsoDate(365);

  const supplierUsers = authService
    .getRegisteredUsers()
    .filter((u) => u.role === 'SUPPLIER');
  const defaultSupplierOrg =
    supplierUsers[0]?.organization || 'FreshMart Distribution Hubs Ltd.';

  // New product registration form state (FR2)
  const [formData, setFormData] = useState({
    name: '',
    sku: '',
    category: 'Pharmaceuticals',
    description: '',
    manufacturingDate: todayIso,
    packingDate: todayIso,
    packagingType: 'Tamper-Evident Sealed Carton',
    packingLocation: currentUser.facilityLocation,
    quantity: '250',
    unit: 'boxes',
    basePrice: '28',
    expiryDate: defaultExpiryIso,
    ingredientsText: '',
    ambientTemperature: '20°C',
    humidity: '40%',
    facilityName: currentUser.organization || currentUser.name,
    location: currentUser.facilityLocation,
    batchNumber: `BAT-${Math.floor(1000 + Math.random() * 9000)}`,
    qcOfficer: currentUser.name,
    mfgNotes: '',
    additionalInfo: '',
    calories: '',
    protein: '',
    carbs: '',
  });

  // Dispatch form state (FR4 / FR5)
  const [dispatchData, setDispatchData] = useState({
    supplierOrg: defaultSupplierOrg,
    dispatchLocation: currentUser.facilityLocation,
    destinationLocation: 'Hub A-3, Central Agri Logistics Park, Delhi NCR',
    quantity: '250',
    temperatureCelsius: '20.0',
    notes: '',
  });

  // Quantity / Wastage adjustment form state (FR4 / FR23)
  const [qtyForm, setQtyForm] = useState({
    changeType: 'wastage' as 'wastage' | 'damage' | 'expiry_writeoff' | 'adjustment',
    quantityDelta: '5',
    reason: 'Quality control sample / damaged carton',
  });

  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Dynamically calculated KPI cards
  const totalRegistered = products.length;
  const totalUnitsProduced = products.reduce((sum, p) => sum + (p.quantityOriginal || 0), 0);
  const dispatchedCount = shipments.filter((s) => s.senderRole === 'MANUFACTURER').length;
  const pendingDeliveries = shipments.filter(
    (s) =>
      s.senderRole === 'MANUFACTURER' &&
      s.status !== 'delivered' &&
      s.status !== 'received_by_retailer'
  ).length;
  const pendingTxCount = transactions.filter((t) => t.status === 'PENDING').length;

  const categories = [
    'all',
    'Pharmaceuticals',
    'Food & Beverage',
    'Electronics & Materials',
    'Chemicals',
  ];

  const filteredProducts = products.filter((p) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      p.name.toLowerCase().includes(q) ||
      p.productId.toLowerCase().includes(q) ||
      (p.sku || '').toLowerCase().includes(q) ||
      p.manufacturingDetails.batchNumber.toLowerCase().includes(q);
    const matchesCategory = categoryFilter === 'all' || p.category === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!formData.name.trim() || !formData.sku.trim() || !formData.batchNumber.trim()) {
      setFormError('Please fill in required fields: Product Name, SKU, and Batch Number.');
      return;
    }

    const parsedQty = Number(formData.quantity);
    const parsedPrice = Math.max(0.01, parseFloat(formData.basePrice) || 25);

    const validationError = validateBatchRegistration({
      manufacturingDate: formData.manufacturingDate,
      expiryDate: formData.expiryDate,
      quantity: parsedQty,
    });
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setIsSubmitting(true);
    try {
      const regResult = await batchService.registerBatch({
        name: formData.name.trim(),
        category: formData.category,
        description: formData.description.trim() || undefined,
        manufacturingDate: formData.manufacturingDate,
        expiryDate: formData.expiryDate,
        quantity: parsedQty,
        basePrice: parsedPrice,
        unit: formData.unit,
      });

      if (USE_MOCK) {
        const ingredients = formData.ingredientsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

        portalService.enrichBatchMetadata(regResult.productId, {
          sku: formData.sku.trim(),
          ingredients,
          nutritionalInfo: {
            calories: formData.calories ? `${formData.calories} kcal` : undefined,
            protein: formData.protein ? `${formData.protein} g` : undefined,
            carbohydrates: formData.carbs ? `${formData.carbs} g` : undefined,
          },
          packingDetails: {
            packingDate: formData.packingDate || formData.manufacturingDate,
            packagingType: formData.packagingType.trim() || 'Standard Sealed Carton',
            packingLocation: formData.packingLocation.trim() || formData.location,
          },
          manufacturingDetails: {
            date: formData.manufacturingDate,
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            location: formData.location,
            facilityName: formData.facilityName,
            batchNumber: formData.batchNumber,
            ambientTemperature: formData.ambientTemperature,
            humidity: formData.humidity,
            qualityControlOfficer: formData.qcOfficer,
            notes: formData.mfgNotes,
          },
          additionalInfo: formData.additionalInfo,
        });
      }

      setLastRegisteredBatch({
        ...regResult,
        name: formData.name.trim(),
        expiryDate: formData.expiryDate,
        quantity: parsedQty,
        unit: formData.unit,
      });
      setShowRegisterModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to register product.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDispatchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProductForDispatch) return;
    setActionError(null);

    try {
      const parsedQty = Math.max(
        1,
        Math.min(
          selectedProductForDispatch.currentQuantity,
          parseInt(dispatchData.quantity, 10) || selectedProductForDispatch.currentQuantity
        )
      );
      const parsedTemp = parseFloat(dispatchData.temperatureCelsius);

      portalService.initiateDispatch({
        productId: selectedProductForDispatch.productId,
        destinationSupplierOrg: dispatchData.supplierOrg,
        dispatchLocation: dispatchData.dispatchLocation,
        destinationLocation: dispatchData.destinationLocation,
        quantity: parsedQty,
        temperatureCelsius: Number.isFinite(parsedTemp) ? parsedTemp : undefined,
        notes: dispatchData.notes,
        user: currentUser,
      });

      setShowDispatchModal(false);
      setSelectedProductForDispatch(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to dispatch product.');
    }
  };

  const handleQtySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProductForQty) return;
    const delta = parseInt(qtyForm.quantityDelta, 10);
    if (!Number.isFinite(delta) || delta === 0) return;

    portalService.recordQuantityChange({
      productId: selectedProductForQty.productId,
      changeType: qtyForm.changeType,
      quantityDelta: delta,
      reason: qtyForm.reason,
      location: currentUser.facilityLocation,
      user: currentUser,
    });
    setSelectedProductForQty(null);
  };

  return (
    <RoleGuard
      allowedRoles={['MANUFACTURER']}
      sectionName="Manufacturer Operations & Batch Registration"
      onNavigateHome={onNavigateHome}
    >
      <div className="space-y-6">
        {/* Top Banner & Quick Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#DDD4C8]">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#1B1713]">
              Manufacturer Operations Dashboard
            </h1>
            <p className="text-xs text-[#837A72] mt-0.5">
              {currentUser.organization} · Facility: {currentUser.facilityLocation}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {products.length === 0 && (
              <button
                onClick={onSeedData}
                className="flex items-center gap-1.5 py-2 px-3 text-xs font-medium text-[#1B1713] bg-[#EADDD0] hover:bg-[#DDD4C8] rounded-lg transition-colors border border-[#DDD4C8]"
                title="Populate sample supply chain flow for testing"
              >
                <Database className="w-3.5 h-3.5 text-[#747E67]" />
                Load Demo Dataset
              </button>
            )}
            {products.length > 0 && (
              <button
                onClick={onClearData}
                className="py-2 px-3 text-xs font-medium text-[#837A72] hover:text-[#1B1713] rounded-lg hover:bg-[#EADDD0] transition-colors"
              >
                Clear Records
              </button>
            )}
            <button
              onClick={() => {
                setFormError(null);
                setShowRegisterModal(true);
              }}
              className="flex items-center gap-1.5 py-2 px-4 text-xs font-semibold text-[#FFFFFF] bg-[#747E67] hover:bg-[#5E6752] rounded-md transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Register Product & Batch
            </button>
          </div>
        </div>

        {actionError && (
          <div className="p-3 bg-[#EADDD0] border border-[#837A72] rounded-lg flex items-center justify-between gap-2 text-xs text-[#3E2B22]">
            <span>{actionError}</span>
            <button onClick={() => setActionError(null)} className="text-[#3E2B22] hover:text-[#1B1713]">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Newly Registered Batch QR Confirmation Card */}
        {lastRegisteredBatch && (
          <div className="bg-[#FFFFFF] border border-[#747E67] rounded-lg p-5 flex flex-col sm:flex-row items-center gap-5">
            <div className="p-2 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg shrink-0">
              <img
                src={lastRegisteredBatch.qrDataUrl}
                alt={`QR for ${shortUuid(lastRegisteredBatch.productId)}`}
                className="w-32 h-32 object-contain"
              />
            </div>

            <div className="flex-1 min-w-0 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#747E67] shrink-0" />
                  <h2 className="text-sm font-bold text-[#1B1713]">
                    Batch Registered: {lastRegisteredBatch.name}
                  </h2>
                </div>
                <button
                  onClick={() => setLastRegisteredBatch(null)}
                  className="text-[#837A72] hover:text-[#1B1713] p-1"
                  title="Dismiss"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <div>
                  <span className="text-[10px] text-[#837A72] block">Product ID</span>
                  <span className="font-mono font-bold text-[#1B1713]">
                    {shortUuid(lastRegisteredBatch.productId)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-[#837A72] block">Expiry Date</span>
                  <span className="font-mono font-medium text-[#1B1713]">
                    {lastRegisteredBatch.expiryDate}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-[#837A72] block">TX Status</span>
                  <span className="inline-block px-2 py-0.5 rounded bg-[#A9D1AB] text-[#1B1713] font-mono font-semibold text-[10px]">
                    {lastRegisteredBatch.txStatus}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-[#837A72] block">Volume</span>
                  <span className="font-mono text-[#1B1713]">
                    {lastRegisteredBatch.quantity} {lastRegisteredBatch.unit}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadDataUrlAsPng(
                      lastRegisteredBatch.qrDataUrl,
                      `${shortUuid(lastRegisteredBatch.productId)}-tracechain-qr.png`
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#747E67] hover:bg-[#5E6752] text-[#FFFFFF] text-xs font-semibold transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download QR
                </button>
                <span className="text-[11px] font-mono text-[#837A72] truncate">
                  {lastRegisteredBatch.redirectUrl}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Unified Summary Strip */}
        <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg grid grid-cols-2 md:grid-cols-5 divide-y md:divide-y-0 md:divide-x divide-[#EADDD0]">
          <div className="px-4 py-3.5">
            <div className="text-[11px] font-medium text-[#837A72]">Registered Batches</div>
            <div className="text-2xl font-bold text-[#1B1713] font-mono tabular-nums mt-1">
              {totalRegistered}
            </div>
            <div className="text-[11px] text-[#837A72] mt-0.5">Active catalog SKUs</div>
          </div>

          <div className="px-4 py-3.5">
            <div className="text-[11px] font-medium text-[#837A72]">Units Produced</div>
            <div className="text-2xl font-bold text-[#747E67] font-mono tabular-nums mt-1">
              {totalUnitsProduced.toLocaleString()}
            </div>
            <div className="text-[11px] text-[#837A72] mt-0.5">Total batch volume</div>
          </div>

          <div className="px-4 py-3.5">
            <div className="text-[11px] font-medium text-[#837A72]">Batches Dispatched</div>
            <div className="text-2xl font-bold text-[#3E2B22] font-mono tabular-nums mt-1">
              {dispatchedCount}
            </div>
            <div className="text-[11px] text-[#837A72] mt-0.5">Handed over to suppliers</div>
          </div>

          <div className="px-4 py-3.5">
            <div className="text-[11px] font-medium text-[#837A72]">Active In-Transit</div>
            <div className="text-2xl font-bold text-[#837A72] font-mono tabular-nums mt-1">
              {pendingDeliveries}
            </div>
            <div className="text-[11px] text-[#837A72] mt-0.5">En route to retail</div>
          </div>

          <div className="px-4 py-3.5 col-span-2 md:col-span-1">
            <div className="text-[11px] font-medium text-[#837A72]">Pending Blockchain TX</div>
            <div className="text-2xl font-bold text-[#3E2B22] font-mono tabular-nums mt-1">
              {pendingTxCount}
            </div>
            <div className="text-[11px] text-[#837A72] mt-0.5">Consensus confirmations</div>
          </div>
        </div>

        {/* Products Catalog Table */}
        <div className="bg-[#FFFFFF] rounded-lg border border-[#DDD4C8] overflow-hidden">
          <div className="p-4 border-b border-[#EADDD0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <div className="relative w-full">
                <Search className="w-3.5 h-3.5 text-[#837A72] absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search products by name, SKU, Batch #, or Product ID..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-[#DDD4C8] rounded-lg bg-[#F6F2EA]/40 text-[#1B1713] focus:outline-hidden focus:ring-1 focus:ring-[#747E67]"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Filter className="w-3.5 h-3.5 text-[#837A72]" />
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="text-xs border border-[#DDD4C8] rounded-lg px-2.5 py-1.5 bg-[#FFFFFF] text-[#1B1713] focus:outline-hidden"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c === 'all' ? 'All Categories' : c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="text-center py-16 px-4">
              <Boxes className="w-8 h-8 text-[#837A72] mx-auto mb-2" />
              <h3 className="text-sm font-semibold text-[#1B1713]">No products registered</h3>
              <p className="text-xs text-[#837A72] max-w-sm mx-auto mt-1 mb-4">
                Register your first product batch with manufacturing, packing, quantity, and expiry details to mint its verifiable QR code.
              </p>
              <button
                onClick={() => setShowRegisterModal(true)}
                className="py-2 px-3 text-xs font-semibold text-[#FFFFFF] bg-[#747E67] hover:bg-[#5E6752] rounded-lg transition-colors"
              >
                Register First Batch
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F6F2EA] text-[#3E2B22] border-b border-[#DDD4C8]">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Product Name / ID</th>
                    <th className="py-2.5 px-4 font-semibold">Batch · Mfg / Pack / Exp</th>
                    <th className="py-2.5 px-4 font-semibold">Batch Quantity</th>
                    <th className="py-2.5 px-4 font-semibold">Lifecycle Status</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EADDD0]">
                  {filteredProducts.map((prod) => (
                    <tr key={prod.productId} className="hover:bg-[#F6F2EA]/60 transition-colors">
                      <td className="py-3 px-4">
                        <button
                          onClick={() => onOpenProductDetails(prod)}
                          className="font-semibold text-[#1B1713] hover:text-[#747E67] text-left block"
                        >
                          {prod.name}
                        </button>
                        <span className="font-mono text-[11px] text-[#837A72]" title={prod.productId}>
                          {shortUuid(prod.productId)} · SKU: {prod.sku || '—'}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums">
                        <div className="text-[#1B1713] font-medium">
                          #{prod.manufacturingDetails.batchNumber}
                        </div>
                        <div className="text-[11px] text-[#837A72]">
                          Mfg: {prod.manufacturingDate} · Pack:{' '}
                          {prod.packingDetails?.packingDate || prod.manufacturingDate}
                        </div>
                        <div className="text-[11px] text-[#3E2B22]">
                          Exp: {prod.expiryDate || 'N/A'}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums">
                        <div className="font-semibold text-[#1B1713]">
                          {prod.currentQuantity} / {prod.quantityOriginal} {prod.unit}
                        </div>
                        <div className="text-[10px] text-[#837A72]">
                          Sold: {prod.soldQuantity} · Loss: {prod.wastedQuantity}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {prod.status === 'REGISTERED' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-medium bg-[#A9D1AB] text-[#1B1713]">
                            <CheckCircle2 className="w-3 h-3 text-[#3E2B22]" />
                            Ready for Dispatch
                          </span>
                        ) : prod.status === 'IN_TRANSIT' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-medium bg-[#EADDD0] text-[#3E2B22]">
                            <Clock className="w-3 h-3 text-[#3E2B22]" />
                            In Transit ({formatRoleLabel(prod.currentHolderRole)})
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-[#F6F2EA] text-[#837A72] border border-[#DDD4C8] capitalize">
                            {formatProductStatus(prod.status)} ({formatRoleLabel(prod.currentHolderRole)})
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => onOpenQR(prod)}
                            className="flex items-center gap-1 py-1 px-2.5 text-xs text-[#1B1713] bg-[#EADDD0] hover:bg-[#DDD4C8] rounded-md transition-colors"
                            title="View & Download QR Code"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            QR
                          </button>
                          <button
                            onClick={() => {
                              setSelectedProductForQty(prod);
                              setQtyForm({
                                changeType: 'wastage',
                                quantityDelta: '5',
                                reason: 'Pre-dispatch inspection loss / QA sample',
                              });
                            }}
                            className="flex items-center gap-1 py-1 px-2 text-xs text-[#3E2B22] hover:bg-[#EADDD0] rounded-md border border-[#DDD4C8] transition-colors"
                            title="Record batch quantity change or wastage"
                          >
                            <AlertTriangle className="w-3 h-3" />
                            Qty
                          </button>
                          {prod.status === 'REGISTERED' && (
                            <button
                              onClick={() => {
                                setSelectedProductForDispatch(prod);
                                setDispatchData((prev) => ({
                                  ...prev,
                                  quantity: String(prod.currentQuantity || 100),
                                }));
                                setShowDispatchModal(true);
                              }}
                              className="flex items-center gap-1 py-1 px-2.5 text-xs font-semibold text-[#FFFFFF] bg-[#747E67] hover:bg-[#5E6752] rounded-md transition-colors"
                            >
                              <Send className="w-3 h-3" />
                              Dispatch
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Registration Modal (FR2) */}
        {showRegisterModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1713]/60 backdrop-blur-xs p-4">
            <div className="bg-[#FFFFFF] rounded-xl shadow-2xl border border-[#DDD4C8] max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              <div className="px-6 py-4 border-b border-[#EADDD0] flex items-center justify-between bg-[#F6F2EA]">
                <div>
                  <h3 className="text-base font-semibold text-[#1B1713]">
                    Register Product & Batch (FR2)
                  </h3>
                  <p className="text-xs text-[#837A72]">
                    Records manufacturing, packing, batch quantity, and expiry details on-chain
                  </p>
                </div>
                <button
                  onClick={() => setShowRegisterModal(false)}
                  className="text-[#837A72] hover:text-[#1B1713] p-1"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleRegisterSubmit} className="p-6 overflow-y-auto space-y-4 text-xs bg-[#FFFFFF]">
                {formError && (
                  <div className="p-3 bg-[#EADDD0] border border-[#837A72] rounded-lg text-[#3E2B22] text-xs">
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[#1B1713] font-medium mb-1">
                      Product Commercial Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. BioThera Ultra-Pure Insulin Vial"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs focus:ring-1 focus:ring-[#747E67]"
                    />
                  </div>

                  <div>
                    <label className="block text-[#1B1713] font-medium mb-1">Internal SKU *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. BIO-INS-4401"
                      value={formData.sku}
                      onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
                      className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs focus:ring-1 focus:ring-[#747E67]"
                    />
                  </div>

                  <div>
                    <label className="block text-[#1B1713] font-medium mb-1">Category</label>
                    <select
                      value={formData.category}
                      onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                      className="w-full border border-[#DDD4C8] rounded-lg p-2 text-xs bg-[#FFFFFF] text-[#1B1713] focus:ring-1 focus:ring-[#747E67]"
                    >
                      <option value="Pharmaceuticals">Pharmaceuticals</option>
                      <option value="Food & Beverage">Food & Beverage</option>
                      <option value="Electronics & Materials">Electronics & Materials</option>
                      <option value="Chemicals">Chemicals</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">Product Description</label>
                  <textarea
                    rows={2}
                    placeholder="Clinical formulation, grade, storage guidelines..."
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs focus:ring-1 focus:ring-[#747E67]"
                  />
                </div>

                <div className="pt-2 border-t border-[#EADDD0]">
                  <h4 className="font-semibold text-[#1B1713] mb-2">
                    Batch Quantity & Valuation (FR2 / FR4)
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[#1B1713] font-medium mb-1">Initial Batch Quantity *</label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={formData.quantity}
                        onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                        className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 rounded-lg p-2 text-xs font-mono text-[#1B1713]"
                      />
                    </div>
                    <div>
                      <label className="block text-[#1B1713] font-medium mb-1">Unit of Measure *</label>
                      <select
                        value={formData.unit}
                        onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                        className="w-full border border-[#DDD4C8] rounded-lg p-2 text-xs bg-[#FFFFFF] text-[#1B1713]"
                      >
                        <option value="boxes">boxes</option>
                        <option value="bottles">bottles</option>
                        <option value="cartons">cartons</option>
                        <option value="packs">packs</option>
                        <option value="units">units</option>
                        <option value="kg">kg</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[#1B1713] font-medium mb-1">Unit Price (USD) *</label>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        required
                        value={formData.basePrice}
                        onChange={(e) => setFormData({ ...formData, basePrice: e.target.value })}
                        className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 rounded-lg p-2 text-xs font-mono text-[#1B1713]"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#EADDD0]">
                  <h4 className="font-semibold text-[#1B1713] mb-2">
                    Manufacturing, Packing & Expiry Details (FR2)
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[#1B1713] font-medium mb-1">Batch Number *</label>
                      <input
                        type="text"
                        required
                        value={formData.batchNumber}
                        onChange={(e) => setFormData({ ...formData, batchNumber: e.target.value })}
                        className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 rounded-lg p-2 text-xs font-mono text-[#1B1713]"
                      />
                    </div>

                    <div>
                      <label className="block text-[#1B1713] font-medium mb-1">Manufacturing Date *</label>
                      <input
                        type="date"
                        required
                        value={formData.manufacturingDate}
                        onChange={(e) => setFormData({ ...formData, manufacturingDate: e.target.value })}
                        className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 rounded-lg p-2 text-xs text-[#1B1713]"
                      />
                    </div>

                    <div>
                      <label className="block text-[#1B1713] font-medium mb-1">Packing Date *</label>
                      <input
                        type="date"
                        required
                        value={formData.packingDate}
                        onChange={(e) => setFormData({ ...formData, packingDate: e.target.value })}
                        className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 rounded-lg p-2 text-xs text-[#1B1713]"
                      />
                    </div>

                    <div>
                      <label className="block text-[#1B1713] font-medium mb-1">Expiry Date *</label>
                      <input
                        type="date"
                        required
                        value={formData.expiryDate}
                        onChange={(e) => setFormData({ ...formData, expiryDate: e.target.value })}
                        className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 rounded-lg p-2 text-xs text-[#1B1713]"
                      />
                    </div>

                    <div>
                      <label className="block text-[#1B1713] font-medium mb-1">Packaging Type</label>
                      <input
                        type="text"
                        value={formData.packagingType}
                        onChange={(e) => setFormData({ ...formData, packagingType: e.target.value })}
                        placeholder="e.g. Blister-Sealed Cartons"
                        className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 rounded-lg p-2 text-xs text-[#1B1713]"
                      />
                    </div>

                    <div>
                      <label className="block text-[#1B1713] font-medium mb-1">
                        Ambient Temp & Humidity
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="20°C"
                          value={formData.ambientTemperature}
                          onChange={(e) => setFormData({ ...formData, ambientTemperature: e.target.value })}
                          className="w-1/2 border border-[#DDD4C8] bg-[#F6F2EA]/40 rounded-lg p-2 text-xs text-[#1B1713]"
                        />
                        <input
                          type="text"
                          placeholder="40% RH"
                          value={formData.humidity}
                          onChange={(e) => setFormData({ ...formData, humidity: e.target.value })}
                          className="w-1/2 border border-[#DDD4C8] bg-[#F6F2EA]/40 rounded-lg p-2 text-xs text-[#1B1713]"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#EADDD0]">
                  <h4 className="font-semibold text-[#1B1713] mb-2">Ingredients & Formulation Specs</h4>
                  <div>
                    <label className="block text-[#1B1713] font-medium mb-1">
                      Ingredients (comma separated)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Purified Water, Recombinant Factor, Glycerol"
                      value={formData.ingredientsText}
                      onChange={(e) => setFormData({ ...formData, ingredientsText: e.target.value })}
                      className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-[#EADDD0] flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowRegisterModal(false)}
                    className="py-2 px-3 text-xs text-[#837A72] hover:bg-[#F6F2EA] rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="py-2 px-4 text-xs font-semibold text-[#FFFFFF] bg-[#747E67] hover:bg-[#5E6752] rounded-lg disabled:opacity-50"
                  >
                    {isSubmitting ? 'Minting on Blockchain...' : 'Register & Generate QR Code'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Dispatch Modal */}
        {showDispatchModal && selectedProductForDispatch && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1713]/60 backdrop-blur-xs p-4">
            <div className="bg-[#FFFFFF] rounded-xl shadow-2xl border border-[#DDD4C8] max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              <div className="px-6 py-4 border-b border-[#EADDD0] flex items-center justify-between bg-[#F6F2EA]">
                <div>
                  <h3 className="text-base font-semibold text-[#1B1713]">
                    Initiate Dispatch to Supplier (FR4 / FR5)
                  </h3>
                  <p className="text-xs text-[#837A72] font-mono mt-0.5">
                    {selectedProductForDispatch.name} ({shortUuid(selectedProductForDispatch.productId)})
                  </p>
                </div>
                <button
                  onClick={() => setShowDispatchModal(false)}
                  className="text-[#837A72] hover:text-[#1B1713] p-1"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleDispatchSubmit} className="p-6 space-y-4 text-xs bg-[#FFFFFF]">
                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">
                    Destination Supplier Organization *
                  </label>
                  <select
                    value={dispatchData.supplierOrg}
                    onChange={(e) => setDispatchData({ ...dispatchData, supplierOrg: e.target.value })}
                    className="w-full border border-[#DDD4C8] rounded-lg p-2 text-xs bg-[#FFFFFF] text-[#1B1713]"
                  >
                    {supplierUsers.map((u) => (
                      <option key={u.userId} value={u.organization || u.name}>
                        {u.organization || u.name}
                      </option>
                    ))}
                    <option value="Nordic Central Logistics Hub">Nordic Central Logistics Hub</option>
                    <option value="Alpine Cross-Docking Terminal">Alpine Cross-Docking Terminal</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#1B1713] font-medium mb-1">
                      Dispatch Quantity ({selectedProductForDispatch.unit}) *
                    </label>
                    <input
                      type="number"
                      min="1"
                      max={selectedProductForDispatch.currentQuantity}
                      required
                      value={dispatchData.quantity}
                      onChange={(e) => setDispatchData({ ...dispatchData, quantity: e.target.value })}
                      className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[#1B1713] font-medium mb-1">Dock Temp (°C)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={dispatchData.temperatureCelsius}
                      onChange={(e) =>
                        setDispatchData({ ...dispatchData, temperatureCelsius: e.target.value })
                      }
                      className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">Dispatch Location *</label>
                  <input
                    type="text"
                    required
                    value={dispatchData.dispatchLocation}
                    onChange={(e) => setDispatchData({ ...dispatchData, dispatchLocation: e.target.value })}
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">
                    Destination Facility Location *
                  </label>
                  <input
                    type="text"
                    required
                    value={dispatchData.destinationLocation}
                    onChange={(e) =>
                      setDispatchData({ ...dispatchData, destinationLocation: e.target.value })
                    }
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">Dispatch Protocol & Notes</label>
                  <textarea
                    rows={2}
                    placeholder="Temperature constraints, handling protocols..."
                    value={dispatchData.notes}
                    onChange={(e) => setDispatchData({ ...dispatchData, notes: e.target.value })}
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                  />
                </div>

                <div className="pt-3 border-t border-[#EADDD0] flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowDispatchModal(false)}
                    className="py-2 px-3 text-xs text-[#837A72] hover:bg-[#F6F2EA] rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="py-2 px-4 text-xs font-semibold text-[#FFFFFF] bg-[#747E67] hover:bg-[#5E6752] rounded-lg shadow-2xs"
                  >
                    Confirm Dispatch & Transmit On-Chain
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Quantity / Wastage Adjustment Modal (FR4 / FR23) */}
        {selectedProductForQty && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1713]/60 backdrop-blur-xs p-4">
            <div className="bg-[#FFFFFF] rounded-xl shadow-2xl border border-[#DDD4C8] max-w-md w-full overflow-hidden">
              <div className="px-6 py-4 border-b border-[#EADDD0] flex items-center justify-between bg-[#F6F2EA]">
                <div>
                  <h3 className="text-base font-semibold text-[#1B1713]">
                    Record Quantity Change / Wastage
                  </h3>
                  <p className="text-xs text-[#837A72] font-mono mt-0.5">
                    {selectedProductForQty.name} · Stock: {selectedProductForQty.currentQuantity}{' '}
                    {selectedProductForQty.unit}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedProductForQty(null)}
                  className="text-[#837A72] hover:text-[#1B1713] p-1"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleQtySubmit} className="p-6 space-y-4 text-xs bg-[#FFFFFF]">
                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">Change Type *</label>
                  <select
                    value={qtyForm.changeType}
                    onChange={(e) =>
                      setQtyForm({
                        ...qtyForm,
                        changeType: e.target.value as
                          | 'wastage'
                          | 'damage'
                          | 'expiry_writeoff'
                          | 'adjustment',
                      })
                    }
                    className="w-full border border-[#DDD4C8] rounded-lg p-2 text-xs bg-[#FFFFFF] text-[#1B1713]"
                  >
                    <option value="wastage">Production Spoilage / Wastage (-)</option>
                    <option value="damage">Handling / Packaging Damage (-)</option>
                    <option value="expiry_writeoff">Expiry Write-Off (-)</option>
                    <option value="adjustment">Inventory Count Adjustment (+/-)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">
                    Quantity ({selectedProductForQty.unit}) *
                  </label>
                  <input
                    type="number"
                    required
                    min={qtyForm.changeType === 'adjustment' ? -99999 : 1}
                    value={qtyForm.quantityDelta}
                    onChange={(e) => setQtyForm({ ...qtyForm, quantityDelta: e.target.value })}
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">Reason / Audit Notes *</label>
                  <textarea
                    rows={2}
                    required
                    value={qtyForm.reason}
                    onChange={(e) => setQtyForm({ ...qtyForm, reason: e.target.value })}
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                  />
                </div>

                <div className="pt-3 border-t border-[#EADDD0] flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedProductForQty(null)}
                    className="py-2 px-3 text-xs text-[#837A72] hover:bg-[#F6F2EA] rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="py-2 px-4 text-xs font-semibold text-[#FFFFFF] bg-[#3E2B22] hover:bg-[#1B1713] rounded-lg"
                  >
                    Commit Quantity Change
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </RoleGuard>
  );
};
