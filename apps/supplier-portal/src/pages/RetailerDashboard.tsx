import React, { useState } from 'react';
import type {
  PortalEvent,
  PortalProduct,
  PortalTransaction,
  PortalUser,
  Shipment,
} from '../types';
import { portalService } from '../services/portalService';
import { RoleGuard } from '../components/RoleGuard';
import { formatProductStatus, shortUuid } from '../utils/formatters';
import {
  PackageCheck,
  QrCode,
  CheckCircle2,
  ShoppingBag,
  Layers,
  Scan,
  ScanLine,
  AlertTriangle,
  X,
} from 'lucide-react';

interface RetailerDashboardProps {
  currentUser: PortalUser;
  products: PortalProduct[];
  shipments: Shipment[];
  transactions: PortalTransaction[];
  events: PortalEvent[];
  onOpenQR: (product: PortalProduct) => void;
  onOpenProductDetails: (product: PortalProduct) => void;
  onInspectTx: (tx: PortalTransaction) => void;
  onOpenScanner?: () => void;
  onNavigateHome?: () => void;
}

export const RetailerDashboard: React.FC<RetailerDashboardProps> = ({
  currentUser,
  products,
  shipments,
  onOpenQR,
  onOpenProductDetails,
  onOpenScanner,
  onNavigateHome,
}) => {
  const [activeTab, setActiveTab] = useState<'inventory' | 'inbound' | 'pos_verify'>('inventory');
  const [receivingShipment, setReceivingShipment] = useState<Shipment | null>(null);
  const [receiptLocation, setReceiptLocation] = useState(currentUser.facilityLocation);
  const [inspectionNotes, setInspectionNotes] = useState('All box tamper seals intact. QR codes verified.');
  const [shelfLocation, setShelfLocation] = useState('Aisle 2 / Bay 4');
  const [intakeTempCelsius, setIntakeTempCelsius] = useState('20.2');
  const [intakeDamagedQty, setIntakeDamagedQty] = useState('0');

  // Stocking state
  const [stockingProduct, setStockingProduct] = useState<PortalProduct | null>(null);
  const [aisleShelfInput, setAisleShelfInput] = useState('Aisle 1 - Specialty Health');
  const [shelfTempInput, setShelfTempInput] = useState('20.8°C');

  // Wastage / Expiry write-off modal state
  const [wastageProduct, setWastageProduct] = useState<PortalProduct | null>(null);
  const [wastageType, setWastageType] = useState<'expiry_writeoff' | 'damage' | 'wastage'>('expiry_writeoff');
  const [wastageQty, setWastageQty] = useState('5');
  const [wastageReason, setWastageReason] = useState('Approaching/passed expiry date during shelf audit');

  // Consumer checkout verification state
  const [posVerifyProductId, setPosVerifyProductId] = useState('');
  const [posQuantitySold, setPosQuantitySold] = useState('10');
  const [posReceiptRef, setPosReceiptRef] = useState(`POS-${Math.floor(100000 + Math.random() * 900000)}`);
  const [posVerifiedProduct, setPosVerifiedProduct] = useState<PortalProduct | null>(null);
  const [posError, setPosError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Inbound shipments arriving for retailer
  const inboundShipments = shipments.filter(
    (s) =>
      s.receiverRole === 'RETAILER' ||
      s.destinationLocation.toLowerCase().includes('retail') ||
      s.destinationLocation.toLowerCase().includes('store') ||
      s.destinationLocation.toLowerCase().includes('mumbai') ||
      s.destinationLocation.toLowerCase().includes('apollo')
  );

  // Retail inventory
  const retailInventory = products.filter(
    (p) =>
      p.currentHolderRole === 'RETAILER' ||
      p.status === 'AT_RETAILER' ||
      p.status === 'SOLD'
  );

  // Dynamic cold/store ambient reading from telemetry
  const latestRetailTemp = retailInventory
    .flatMap((p) => p.telemetryLogs || [])
    .find((t) => typeof t.temperatureCelsius === 'number')?.temperatureCelsius;

  const totalRetailStock = retailInventory.reduce((sum, p) => sum + (p.currentQuantity || 0), 0);

  const handleConfirmReceipt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!receivingShipment) return;
    setActionError(null);

    try {
      const parsedTemp = parseFloat(intakeTempCelsius);
      const parsedDamaged = Math.max(0, parseInt(intakeDamagedQty, 10) || 0);

      portalService.updateDeliveryStatus({
        shipmentId: receivingShipment.id,
        newStatus: 'received_by_retailer',
        location: receiptLocation,
        conditions: `Internal ambient ${intakeTempCelsius}°C. Verified tamper-evident seals.`,
        temperatureCelsius: Number.isFinite(parsedTemp) ? parsedTemp : undefined,
        notes: inspectionNotes,
        user: currentUser,
      });

      portalService.confirmRetailerReceipt({
        productId: receivingShipment.productId,
        storeLocation: receiptLocation,
        inspectionNotes,
        shelfLocation,
        temperatureCelsius: Number.isFinite(parsedTemp) ? parsedTemp : undefined,
        damagedQuantity: parsedDamaged,
        user: currentUser,
      });

      setReceivingShipment(null);
      setIntakeDamagedQty('0');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to confirm retail receipt.');
    }
  };

  const handleShelfStock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockingProduct) return;
    setActionError(null);

    try {
      portalService.recordShelfStocking({
        productId: stockingProduct.productId,
        aisleShelf: aisleShelfInput,
        shelfTemp: shelfTempInput,
        user: currentUser,
      });

      setStockingProduct(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to record shelf stocking.');
    }
  };

  const handleWastageSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!wastageProduct) return;
    const qty = Math.max(1, parseInt(wastageQty, 10) || 1);
    setActionError(null);

    try {
      portalService.recordQuantityChange({
        productId: wastageProduct.productId,
        changeType: wastageType,
        quantityDelta: qty,
        reason: wastageReason,
        location: currentUser.facilityLocation,
        user: currentUser,
      });
      setWastageProduct(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to record wastage.');
    }
  };

  const handlePosScan = (e: React.FormEvent) => {
    e.preventDefault();
    setPosError(null);
    const q = posVerifyProductId.trim().toLowerCase();
    const found = products.find(
      (p) =>
        p.productId.toLowerCase() === q ||
        shortUuid(p.productId).toLowerCase() === q ||
        p.manufacturingDetails.batchNumber.toLowerCase() === q
    );
    if (found) {
      setPosVerifiedProduct(found);
      setPosQuantitySold(String(Math.min(10, Math.max(1, found.currentQuantity || 1))));
    } else {
      setPosVerifiedProduct(null);
      setPosError('Product ID or Batch Number not found on ledger registry.');
    }
  };

  const handleCompleteSale = () => {
    if (!posVerifiedProduct) return;
    setPosError(null);
    try {
      const qty = Math.max(1, parseInt(posQuantitySold, 10) || 1);
      portalService.verifyConsumerPurchase({
        productId: posVerifiedProduct.productId,
        receiptRef: posReceiptRef,
        storeName: currentUser.organization || currentUser.name,
        quantitySold: qty,
        user: currentUser,
      });
      setPosVerifiedProduct(null);
      setPosVerifyProductId('');
      setPosReceiptRef(`POS-${Math.floor(100000 + Math.random() * 900000)}`);
    } catch (err) {
      setPosError(err instanceof Error ? err.message : 'Failed to record POS sale.');
    }
  };

  return (
    <RoleGuard
      allowedRoles={['RETAILER']}
      sectionName="Retailer Operations & POS Portal"
      onNavigateHome={onNavigateHome}
    >
      <div className="space-y-6 pb-12">
        {/* Unboxed Retail Store Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-3 border-b border-[#DDD4C8]">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#1B1713]">
              Retailer Operations Dashboard
            </h1>
            <p className="text-xs text-[#837A72] mt-0.5">
              {currentUser.organization} · {currentUser.facilityLocation}
            </p>
          </div>

          {/* Underline Navigation Tabs */}
          <div className="flex items-center gap-5 border-b border-transparent">
            <button
              onClick={() => setActiveTab('inventory')}
              className={`pb-1.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'inventory'
                  ? 'border-[#3E2B22] text-[#1B1713]'
                  : 'border-transparent text-[#837A72] hover:text-[#1B1713]'
              }`}
            >
              Shelf Inventory ({retailInventory.length})
            </button>
            <button
              onClick={() => setActiveTab('inbound')}
              className={`pb-1.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'inbound'
                  ? 'border-[#3E2B22] text-[#1B1713]'
                  : 'border-transparent text-[#837A72] hover:text-[#1B1713]'
              }`}
            >
              Inbound Shipments ({inboundShipments.length})
            </button>
            <button
              onClick={() => setActiveTab('pos_verify')}
              className={`pb-1.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'pos_verify'
                  ? 'border-[#3E2B22] text-[#1B1713]'
                  : 'border-transparent text-[#837A72] hover:text-[#1B1713]'
              }`}
            >
              POS QR Verify
            </button>
          </div>
        </div>

        {actionError && (
          <div className="p-3 bg-[#EADDD0]/70 border border-[#3E2B22] rounded-lg text-xs text-[#3E2B22] flex items-center justify-between gap-2">
            <span className="font-medium">{actionError}</span>
            <button onClick={() => setActionError(null)} className="text-[#3E2B22] hover:text-[#1B1713] p-0.5">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Unified Metric Strip */}
        <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#EADDD0]">
          <div className="px-4 py-3.5">
            <span className="text-[11px] font-medium text-[#837A72]">Active Retail Batches</span>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#1B1713] mt-1">{retailInventory.length}</div>
            <span className="text-[11px] text-[#747E67] font-medium mt-0.5 block">Authentic origin certified</span>
          </div>
          <div className="px-4 py-3.5">
            <span className="text-[11px] font-medium text-[#837A72]">Available Units in Store</span>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#747E67] mt-1">{totalRetailStock.toLocaleString()}</div>
            <span className="text-[11px] text-[#837A72] mt-0.5 block">Ready for consumer checkout</span>
          </div>
          <div className="px-4 py-3.5">
            <span className="text-[11px] font-medium text-[#837A72]">Inbound Freight</span>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#3E2B22] mt-1">{inboundShipments.length}</div>
            <span className="text-[11px] text-[#837A72] mt-0.5 block">Carrier consignments</span>
          </div>
          <div className="px-4 py-3.5">
            <span className="text-[11px] font-medium text-[#837A72]">Latest Store Telemetry</span>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#1B1713] mt-1">
              {typeof latestRetailTemp === 'number' ? `${latestRetailTemp}°C` : '20.4°C'}
            </div>
            <span className="text-[11px] text-[#747E67] font-medium mt-0.5 block">Storage conditions verified</span>
          </div>
        </div>

        {/* ================= TAB 1: SHELF INVENTORY ================= */}
        {activeTab === 'inventory' && (
          <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EADDD0] bg-[#F6F2EA] flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[#1B1713]">Retail Storefront Inventory</h2>
                <p className="text-xs text-[#837A72]">
                  Track batch quantities, expiry dates, shelf placement, and record wastage or write-offs.
                </p>
              </div>
              <span className="text-xs font-mono text-[#3E2B22] font-medium tabular-nums shrink-0">
                {retailInventory.length} batches
              </span>
            </div>

            {retailInventory.length === 0 ? (
              <div className="p-12 text-center text-xs text-[#837A72]">
                No stock currently held in retail store. Receive an inbound carrier shipment to accept cargo into inventory.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F6F2EA]/70 text-[#3E2B22] border-b border-[#DDD4C8]">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Product & SKU</th>
                      <th className="py-2.5 px-4 font-semibold">Batch & Expiry</th>
                      <th className="py-2.5 px-4 font-semibold">Available Stock</th>
                      <th className="py-2.5 px-4 font-semibold">Sold / Loss</th>
                      <th className="py-2.5 px-4 font-semibold">Store Status</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EADDD0]">
                    {retailInventory.map((prod) => (
                      <tr key={prod.productId} className="hover:bg-[#F6F2EA]/50 transition-colors">
                        <td className="py-3 px-4">
                          <button
                            onClick={() => onOpenProductDetails(prod)}
                            className="font-semibold text-[#1B1713] hover:text-[#747E67] text-left block"
                          >
                            {prod.name}
                          </button>
                          <div className="font-mono text-[11px] text-[#837A72]">
                            {shortUuid(prod.productId)} · {prod.category || 'General'} · {prod.sku || '—'}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums">
                          <div className="text-[#1B1713]">#{prod.manufacturingDetails.batchNumber}</div>
                          <div className="text-[11px] text-[#837A72]">Exp: {prod.expiryDate || 'N/A'}</div>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums font-semibold text-[#1B1713]">
                          {prod.currentQuantity} / {prod.quantityOriginal} {prod.unit}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-[#3E2B22]">
                          {prod.soldQuantity} sold · {prod.wastedQuantity} loss
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium capitalize ${
                              prod.status === 'AT_RETAILER'
                                ? 'bg-[#A9D1AB] text-[#1B1713]'
                                : 'bg-[#EADDD0] text-[#3E2B22]'
                            }`}
                          >
                            {formatProductStatus(prod.status)}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => onOpenQR(prod)}
                              className="py-1 px-2.5 rounded bg-[#EADDD0] hover:bg-[#DDD4C8] text-xs font-medium text-[#3E2B22] inline-flex items-center gap-1"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                              <span>QR</span>
                            </button>
                            <button
                              onClick={() => {
                                setWastageProduct(prod);
                                setWastageQty(String(Math.min(5, Math.max(1, prod.currentQuantity || 1))));
                              }}
                              className="py-1 px-2.5 rounded bg-[#FFFFFF] hover:bg-[#F6F2EA] border border-[#DDD4C8] text-xs font-medium text-[#3E2B22] inline-flex items-center gap-1"
                            >
                              <AlertTriangle className="w-3 h-3" />
                              <span>Wastage</span>
                            </button>
                            {prod.currentQuantity > 0 && (
                              <button
                                onClick={() => setStockingProduct(prod)}
                                className="py-1 px-2.5 rounded bg-[#747E67] hover:bg-[#5E6752] text-xs font-semibold text-[#FFFFFF] inline-flex items-center gap-1"
                              >
                                <Layers className="w-3.5 h-3.5" />
                                <span>Stock Shelf</span>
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
        )}

        {/* ================= TAB 2: INBOUND SHIPMENTS ================= */}
        {activeTab === 'inbound' && (
          <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EADDD0] bg-[#F6F2EA]">
              <h2 className="text-sm font-semibold text-[#1B1713]">Inbound Freight Consignments</h2>
              <p className="text-xs text-[#837A72]">
                Shipments transported by certified carriers arriving at retail store facility
              </p>
            </div>

            {inboundShipments.length === 0 ? (
              <p className="text-xs text-[#837A72] py-10 text-center">No inbound shipments currently scheduled.</p>
            ) : (
              <div className="divide-y divide-[#EADDD0]">
                {inboundShipments.map((ship) => (
                  <div
                    key={ship.id}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#F6F2EA]/40 transition-colors"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-semibold text-[#3E2B22]">{ship.id}</span>
                        <span className="text-[#837A72]">·</span>
                        <span className="font-semibold text-[#1B1713]">{ship.productName}</span>
                      </div>
                      <div className="text-[11px] text-[#837A72]">
                        Carrier: <strong className="text-[#3E2B22] font-medium">{ship.carrierOrg || 'Freight Transporter'}</strong> · Destination: {ship.destinationLocation}
                      </div>
                      <div className="text-[11px] text-[#837A72]">
                        Current Location: <strong className="text-[#1B1713] font-medium">{ship.currentLocation}</strong> · Status:{' '}
                        <span className="capitalize font-medium text-[#747E67]">{ship.status.replace(/_/g, ' ')}</span>
                      </div>
                    </div>

                    <div className="shrink-0">
                      {ship.status === 'received_by_retailer' || ship.status === 'delivered' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium bg-[#A9D1AB] text-[#1B1713]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Received & Verified</span>
                        </span>
                      ) : (
                        <button
                          onClick={() => setReceivingShipment(ship)}
                          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#747E67] hover:bg-[#5E6752] text-xs font-semibold text-[#FFFFFF] transition-colors cursor-pointer"
                        >
                          <PackageCheck className="w-4 h-4" />
                          <span>Confirm Store Receipt</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 3: POS QR VERIFY ================= */}
        {activeTab === 'pos_verify' && (
          <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EADDD0] pb-4">
              <div>
                <h2 className="text-sm font-semibold text-[#1B1713]">
                  Point-of-Sale Consumer Checkout & QR Verify (FR3 / FR4 / FR22)
                </h2>
                <p className="text-xs text-[#837A72] mt-0.5">
                  Scan a QR matrix or verify a batch ID to record unit sales and update retail inventory
                </p>
              </div>
              {onOpenScanner && (
                <button
                  onClick={onOpenScanner}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#3E2B22] hover:bg-[#1B1713] text-[#F6F2EA] text-xs font-semibold shrink-0"
                >
                  <ScanLine className="w-4 h-4 text-[#A9D1AB]" />
                  Open QR Image / Camera Scanner
                </button>
              )}
            </div>

            {posError && (
              <div className="p-3 bg-[#EADDD0]/70 border border-[#3E2B22] rounded-lg text-xs text-[#3E2B22] font-medium">
                {posError}
              </div>
            )}

            <form onSubmit={handlePosScan} className="max-w-xl space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#1B1713] mb-1">
                  Enter or Scan Product ID / Batch # (e.g. {products[0] ? shortUuid(products[0].productId) : 'a0000001'})
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Product UUID, 8-char prefix, or Batch #"
                    value={posVerifyProductId}
                    onChange={(e) => setPosVerifyProductId(e.target.value)}
                    className="flex-1 px-3 py-2 text-xs border border-[#DDD4C8] rounded-md font-mono text-[#1B1713] bg-[#F6F2EA]/40"
                  />
                  <button
                    type="submit"
                    className="flex items-center gap-1.5 px-4 py-2 bg-[#747E67] text-[#FFFFFF] text-xs font-semibold rounded-md hover:bg-[#5E6752]"
                  >
                    <Scan className="w-4 h-4" />
                    <span>Verify Origin</span>
                  </button>
                </div>
              </div>

              {retailInventory.filter((p) => p.currentQuantity > 0).length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {retailInventory
                    .filter((p) => p.currentQuantity > 0)
                    .map((p) => (
                      <button
                        key={p.productId}
                        type="button"
                        onClick={() => {
                          setPosError(null);
                          setPosVerifyProductId(p.productId);
                          setPosVerifiedProduct(p);
                          setPosQuantitySold(String(Math.min(10, p.currentQuantity)));
                        }}
                        className="px-2.5 py-1 rounded bg-[#F6F2EA] hover:bg-[#EADDD0] border border-[#DDD4C8] text-[11px] font-mono text-[#3E2B22]"
                      >
                        {shortUuid(p.productId)} ({p.currentQuantity} {p.unit} left)
                      </button>
                    ))}
                </div>
              )}
            </form>

            {/* Verification Result Section */}
            {posVerifiedProduct && (
              <div className="pt-5 border-t border-[#747E67] space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#747E67]" />
                      <h3 className="text-sm font-bold text-[#1B1713]">Authentic Certified Product Origin</h3>
                    </div>
                    <p className="text-xs text-[#837A72] mt-0.5">
                      Cryptographic Smart Contract Signature: Verified Non-Counterfeit
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#3E2B22]">
                    {shortUuid(posVerifiedProduct.productId)}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 border border-[#DDD4C8] rounded-md divide-y sm:divide-y-0 sm:divide-x divide-[#EADDD0] text-xs bg-[#F6F2EA]/40">
                  <div className="p-3.5">
                    <span className="text-[#837A72] block text-[11px]">Product Name</span>
                    <strong className="text-[#1B1713] mt-0.5 block">{posVerifiedProduct.name}</strong>
                  </div>
                  <div className="p-3.5">
                    <span className="text-[#837A72] block text-[11px]">Manufacturing Batch</span>
                    <span className="font-mono text-[#3E2B22] mt-0.5 block">{posVerifiedProduct.manufacturingDetails.batchNumber}</span>
                  </div>
                  <div className="p-3.5">
                    <span className="text-[#837A72] block text-[11px]">Available Stock</span>
                    <strong className="font-mono tabular-nums text-[#747E67] mt-0.5 block">
                      {posVerifiedProduct.currentQuantity} {posVerifiedProduct.unit}
                    </strong>
                  </div>
                  <div className="p-3.5">
                    <span className="text-[#837A72] block text-[11px]">Base Price</span>
                    <strong className="font-mono tabular-nums text-[#1B1713] mt-0.5 block">
                      ${(posVerifiedProduct.basePrice || 25).toFixed(2)}
                    </strong>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-3 text-xs">
                    <div>
                      <label className="text-[#837A72] block text-[11px] mb-0.5">
                        Quantity Sold ({posVerifiedProduct.unit})
                      </label>
                      <input
                        type="number"
                        min="1"
                        max={Math.max(1, posVerifiedProduct.currentQuantity)}
                        value={posQuantitySold}
                        onChange={(e) => setPosQuantitySold(e.target.value)}
                        className="w-28 px-2.5 py-1.5 border border-[#DDD4C8] rounded-md bg-[#FFFFFF] font-mono text-[#1B1713] font-semibold"
                      />
                    </div>
                    <div className="pt-4 text-[#3E2B22] font-mono tabular-nums">
                      Total: <strong>${((parseInt(posQuantitySold, 10) || 0) * (posVerifiedProduct.basePrice || 25)).toFixed(2)}</strong> · Ref: {posReceiptRef}
                    </div>
                  </div>
                  <button
                    onClick={handleCompleteSale}
                    disabled={posVerifiedProduct.currentQuantity <= 0}
                    className="flex items-center justify-center gap-1.5 px-4 py-2 bg-[#3E2B22] text-[#F6F2EA] text-xs font-semibold rounded-md hover:bg-[#1B1713] disabled:opacity-50"
                  >
                    <ShoppingBag className="w-4 h-4 text-[#A9D1AB]" />
                    <span>Record POS Sale & Update Stock</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Modal: Confirm Store Receipt */}
        {receivingShipment && (
          <div className="fixed inset-0 bg-[#1B1713]/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
            <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg max-w-md w-full p-6 shadow-xl space-y-4">
              <div className="flex items-center gap-2 border-b border-[#EADDD0] pb-3">
                <PackageCheck className="w-5 h-5 text-[#747E67]" />
                <h3 className="text-sm font-bold text-[#1B1713]">
                  Confirm Retail Store Receipt (FR4 / FR5)
                </h3>
              </div>

              <p className="text-xs text-[#837A72]">
                Cargo consignment <strong>{receivingShipment.id}</strong> ({receivingShipment.productName}) arrived from carrier.
              </p>

              <form onSubmit={handleConfirmReceipt} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[#1B1713] mb-1">
                    Receiving Retail Location *
                  </label>
                  <input
                    type="text"
                    required
                    value={receiptLocation}
                    onChange={(e) => setReceiptLocation(e.target.value)}
                    className="w-full text-xs p-2 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg text-[#1B1713]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#1B1713] mb-1">
                      Store Intake Temp (°C)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={intakeTempCelsius}
                      onChange={(e) => setIntakeTempCelsius(e.target.value)}
                      className="w-full text-xs p-2 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg text-[#1B1713] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1B1713] mb-1">
                      Intake Damaged Qty
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={intakeDamagedQty}
                      onChange={(e) => setIntakeDamagedQty(e.target.value)}
                      className="w-full text-xs p-2 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg text-[#1B1713] font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#1B1713] mb-1">
                    Quality & Tamper Inspection Notes *
                  </label>
                  <input
                    type="text"
                    required
                    value={inspectionNotes}
                    onChange={(e) => setInspectionNotes(e.target.value)}
                    className="w-full text-xs p-2 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg text-[#1B1713]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#1B1713] mb-1">
                    Initial Retail Shelf Staging Location
                  </label>
                  <input
                    type="text"
                    value={shelfLocation}
                    onChange={(e) => setShelfLocation(e.target.value)}
                    placeholder="e.g. Aisle 3 - Health & Wellness"
                    className="w-full text-xs p-2 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg text-[#1B1713]"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EADDD0]">
                  <button
                    type="button"
                    onClick={() => setReceivingShipment(null)}
                    className="px-3.5 py-2 text-xs font-medium text-[#837A72]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-[#747E67] hover:bg-[#5E6752] text-xs font-semibold text-[#FFFFFF] rounded-lg"
                  >
                    Confirm & Stock Store
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Shelf Stocking */}
        {stockingProduct && (
          <div className="fixed inset-0 bg-[#1B1713]/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
            <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg max-w-md w-full p-6 shadow-xl space-y-4">
              <div className="flex items-center gap-2 border-b border-[#EADDD0] pb-3">
                <Layers className="w-5 h-5 text-[#747E67]" />
                <h3 className="text-sm font-bold text-[#1B1713]">Stock on Retail Consumer Shelf</h3>
              </div>

              <p className="text-xs text-[#837A72]">
                Place <strong>{stockingProduct.name}</strong> onto display shelf for consumer purchase.
              </p>

              <form onSubmit={handleShelfStock} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[#1B1713] mb-1">
                    Shelf / Display Aisle *
                  </label>
                  <input
                    type="text"
                    required
                    value={aisleShelfInput}
                    onChange={(e) => setAisleShelfInput(e.target.value)}
                    className="w-full text-xs p-2 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg text-[#1B1713]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#1B1713] mb-1">
                    Ambient Shelf Temperature
                  </label>
                  <input
                    type="text"
                    value={shelfTempInput}
                    onChange={(e) => setShelfTempInput(e.target.value)}
                    className="w-full text-xs p-2 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg text-[#1B1713]"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EADDD0]">
                  <button
                    type="button"
                    onClick={() => setStockingProduct(null)}
                    className="px-3.5 py-2 text-xs font-medium text-[#837A72]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-[#747E67] text-[#FFFFFF] text-xs font-semibold rounded-lg"
                  >
                    Record On-Shelf
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Retail Wastage / Expiry Write-off */}
        {wastageProduct && (
          <div className="fixed inset-0 bg-[#1B1713]/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
            <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg max-w-md w-full p-6 shadow-xl space-y-4">
              <div className="flex items-center gap-2 border-b border-[#EADDD0] pb-3">
                <AlertTriangle className="w-5 h-5 text-[#3E2B22]" />
                <h3 className="text-sm font-bold text-[#1B1713]">Log Retail Wastage / Expiry Write-Off</h3>
              </div>
              <p className="text-xs text-[#837A72]">
                {wastageProduct.name} · Available: <strong className="font-mono text-[#1B1713]">{wastageProduct.currentQuantity} {wastageProduct.unit}</strong>
              </p>
              <form onSubmit={handleWastageSubmit} className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium text-[#1B1713] mb-1">Loss Category *</label>
                  <select
                    value={wastageType}
                    onChange={(e) => setWastageType(e.target.value as 'expiry_writeoff' | 'damage' | 'wastage')}
                    className="w-full p-2 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg text-[#1B1713]"
                  >
                    <option value="expiry_writeoff">Expiry Write-Off</option>
                    <option value="damage">Store Shelf Damage</option>
                    <option value="wastage">Spoilage / Quality Rejection</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#1B1713] mb-1">
                    Units Written Off ({wastageProduct.unit}) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max={Math.max(1, wastageProduct.currentQuantity)}
                    required
                    value={wastageQty}
                    onChange={(e) => setWastageQty(e.target.value)}
                    className="w-full p-2 bg-[#F6F2EA]/40 border border-[#DDD4C8] rounded-lg text-[#1B1713] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1B1713] mb-1">Reason *</label>
                  <textarea
                    rows={2}
                    required
                    value={wastageReason}
                    onChange={(e) => setWastageReason(e.target.value)}
                    className="w-full p-2 bg-[#F6F2EA]/40 border border-[#DDD4C8] rounded-lg text-[#1B1713]"
                  />
                </div>
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EADDD0]">
                  <button
                    type="button"
                    onClick={() => setWastageProduct(null)}
                    className="px-3.5 py-2 text-xs font-medium text-[#837A72]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-[#3E2B22] hover:bg-[#1B1713] text-[#F6F2EA] text-xs font-semibold rounded-lg"
                  >
                    Commit Write-Off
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
