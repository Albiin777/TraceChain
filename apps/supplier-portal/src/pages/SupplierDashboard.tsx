import React, { useState } from 'react';
import type {
  EventTypeName,
  PortalEvent,
  PortalProduct,
  PortalTransaction,
  PortalUser,
  RecordEventResponse,
  Shipment,
} from '../types';
import { authService } from '../services/authService';
import { batchService } from '../services/batchService';
import { portalService } from '../services/portalService';
import { RoleGuard } from '../components/RoleGuard';
import { formatEventTypeLabel, shortUuid } from '../utils/formatters';
import {
  PackageCheck,
  Truck,
  Clock,
  MapPin,
  QrCode,
  Thermometer,
  AlertTriangle,
  Plus,
  CheckCircle2,
  X,
} from 'lucide-react';

interface SupplierDashboardProps {
  currentUser: PortalUser;
  products: PortalProduct[];
  shipments: Shipment[];
  transactions: PortalTransaction[];
  events: PortalEvent[];
  onOpenQR: (product: PortalProduct) => void;
  onOpenProductDetails: (product: PortalProduct) => void;
  onInspectTx: (tx: PortalTransaction) => void;
  onNavigateHome?: () => void;
}

const SUPPLIER_EVENT_TYPES: EventTypeName[] = [
  'RECEIVED',
  'PACKAGED',
  'SHIPPED',
  'UPDATED',
  'OWNERSHIP_TRANSFER',
  'WASTED',
];

export const SupplierDashboard: React.FC<SupplierDashboardProps> = ({
  currentUser,
  products,
  shipments,
  transactions,
  onOpenQR,
  onOpenProductDetails,
  onNavigateHome,
}) => {
  const carrierUsers = authService.getRegisteredUsers().filter((u) => u.role === 'CARRIER');
  const primaryCarrier = carrierUsers[0] || {
    userId: '',
    organization: 'TransContinental Freight & Logistics',
  };

  // Modal states
  const [selectedShipmentForReceipt, setSelectedShipmentForReceipt] = useState<Shipment | null>(null);
  const [selectedShipmentForHandover, setSelectedShipmentForHandover] = useState<Shipment | null>(null);
  const [selectedProductForTransport, setSelectedProductForTransport] = useState<PortalProduct | null>(null);
  const [selectedProductForWastage, setSelectedProductForWastage] = useState<PortalProduct | null>(null);
  const [showRecordEventModal, setShowRecordEventModal] = useState(false);

  const [actionError, setActionError] = useState<string | null>(null);
  const [eventConfirmation, setEventConfirmation] = useState<(RecordEventResponse & { productName: string; eventType: EventTypeName }) | null>(null);
  const [isSubmittingEvent, setIsSubmittingEvent] = useState(false);

  // Record Event form state
  const [eventFormData, setEventFormData] = useState({
    productId: products[0]?.productId || '',
    eventType: 'RECEIVED' as EventTypeName,
    location: currentUser.facilityLocation,
    temperature: '4.2',
    humidity: '40',
    quantity: '',
    description: 'Warehouse intake inspection completed and storage telemetry logged.',
  });

  // Receipt form state (FR4 / FR5)
  const [receiptData, setReceiptData] = useState({
    receiptLocation: currentUser.facilityLocation,
    temperatureCelsius: '4.5',
    storageZone: 'Cold Room Chamber B-2',
    damagedQuantity: '0',
    recordedConditions: 'Temperature verified at 4.5°C. Tamper-evident seals intact.',
    remarks: 'Clearance verification approved by receiving warehouse supervisor.',
  });

  // Handover form state (FR4 / FR5)
  const [handoverData, setHandoverData] = useState({
    carrierOrg: primaryCarrier.organization || 'TransContinental Freight & Logistics',
    carrierId: primaryCarrier.userId,
    vehicleId: 'MH-04-TRK-8812',
    pickupLocation: currentUser.facilityLocation,
    destinationLocation: 'Apollo Wellness Retail Pharmacy, Mumbai',
    transportDetails: 'Active cooling refrigerated container, target +4°C.',
  });

  // Transportation & Storage log form state (FR5)
  const [transportLogData, setTransportLogData] = useState({
    location: currentUser.facilityLocation,
    storageZone: 'Cold Room Chamber B-2',
    temperatureCelsius: '3.8',
    humidityPercent: '38',
    conditions: 'Cold room chamber 2, ambient 3.8°C, humidity 38%',
    remarks: 'Routine environmental check logged on-chain.',
  });

  // Wastage / Quantity change state
  const [wastageData, setWastageData] = useState({
    changeType: 'damage' as 'wastage' | 'damage' | 'expiry_writeoff' | 'adjustment',
    quantityDelta: '2',
    reason: 'Warehouse pallet crush during cross-docking',
  });

  // Dynamic KPI metrics
  const incomingShipments = shipments.filter(
    (s) => s.receiverRole === 'SUPPLIER' && s.status === 'dispatched'
  );

  const receivedShipments = shipments.filter(
    (s) =>
      s.receiverRole === 'SUPPLIER' &&
      ['received_by_supplier', 'assigned_to_carrier', 'picked_up', 'in_transit', 'received_by_retailer', 'delivered'].includes(
        s.status
      )
  );

  const awaitingHandoverShipments = shipments.filter(
    (s) => s.receiverRole === 'SUPPLIER' && s.status === 'received_by_supplier'
  );

  const handedOverShipments = shipments.filter(
    (s) =>
      s.receiverRole === 'SUPPLIER' &&
      ['assigned_to_carrier', 'picked_up', 'in_transit', 'out_for_delivery', 'received_by_retailer', 'delivered'].includes(
        s.status
      )
  );

  const pendingTxCount = transactions.filter((t) => t.status === 'PENDING').length;

  const handleConfirmReceipt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedShipmentForReceipt) return;
    setActionError(null);

    try {
      const parsedTemp = parseFloat(receiptData.temperatureCelsius);
      const parsedDamaged = Math.max(0, parseInt(receiptData.damagedQuantity, 10) || 0);

      portalService.confirmSupplierReceipt({
        shipmentId: selectedShipmentForReceipt.id,
        receiptLocation: receiptData.receiptLocation,
        recordedConditions: receiptData.recordedConditions,
        temperatureCelsius: Number.isFinite(parsedTemp) ? parsedTemp : undefined,
        storageZone: receiptData.storageZone,
        damagedQuantity: parsedDamaged,
        remarks: receiptData.remarks,
        user: currentUser,
      });

      setSelectedShipmentForReceipt(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to confirm receipt.');
    }
  };

  const handleCarrierHandover = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedShipmentForHandover) return;
    setActionError(null);

    try {
      portalService.handoverToCarrier({
        shipmentId: selectedShipmentForHandover.id,
        carrierOrg: handoverData.carrierOrg,
        carrierId: handoverData.carrierId,
        pickupLocation: handoverData.pickupLocation,
        destinationLocation: handoverData.destinationLocation,
        transportDetails: handoverData.transportDetails,
        vehicleId: handoverData.vehicleId,
        user: currentUser,
      });

      setSelectedShipmentForHandover(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to handover to carrier.');
    }
  };

  const handleTransportLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProductForTransport) return;
    setActionError(null);

    try {
      const parsedTemp = parseFloat(transportLogData.temperatureCelsius);
      const parsedHumidity = parseFloat(transportLogData.humidityPercent);

      portalService.recordTransportationLog({
        productId: selectedProductForTransport.productId,
        location: transportLogData.location,
        storageZone: transportLogData.storageZone,
        temperatureCelsius: Number.isFinite(parsedTemp) ? parsedTemp : undefined,
        humidityPercent: Number.isFinite(parsedHumidity) ? parsedHumidity : undefined,
        conditions: transportLogData.conditions,
        remarks: transportLogData.remarks,
        user: currentUser,
      });

      setSelectedProductForTransport(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to record transport.');
    }
  };

  const handleWastageSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProductForWastage) return;
    const delta = parseInt(wastageData.quantityDelta, 10);
    if (!Number.isFinite(delta) || delta === 0) return;

    try {
      setActionError(null);
      portalService.recordQuantityChange({
        productId: selectedProductForWastage.productId,
        changeType: wastageData.changeType,
        quantityDelta: delta,
        reason: wastageData.reason,
        location: currentUser.facilityLocation,
        user: currentUser,
      });
      setSelectedProductForWastage(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to record quantity adjustment.');
    }
  };

  const handleRecordSupplyChainEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    const targetProductId = eventFormData.productId || products[0]?.productId || '';
    if (!targetProductId) {
      setActionError('Select a registered batch to record an event.');
      return;
    }

    const parsedTemp = eventFormData.temperature.trim() ? parseFloat(eventFormData.temperature) : undefined;
    const parsedHumidity = eventFormData.humidity.trim() ? parseFloat(eventFormData.humidity) : undefined;
    const parsedQuantity = eventFormData.quantity.trim() ? parseInt(eventFormData.quantity, 10) : undefined;

    try {
      setIsSubmittingEvent(true);
      const res = await batchService.recordEvent(targetProductId, {
        eventType: eventFormData.eventType,
        location: eventFormData.location.trim() || undefined,
        temperature: Number.isFinite(parsedTemp) ? parsedTemp : undefined,
        humidity: Number.isFinite(parsedHumidity) ? parsedHumidity : undefined,
        quantity: typeof parsedQuantity === 'number' && Number.isFinite(parsedQuantity) ? parsedQuantity : undefined,
        description: eventFormData.description.trim() || undefined,
      });

      const matched = products.find((p) => p.productId === targetProductId);
      setEventConfirmation({
        ...res,
        productName: matched?.name || shortUuid(targetProductId),
        eventType: eventFormData.eventType,
      });
      setShowRecordEventModal(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to record supply-chain event.');
    } finally {
      setIsSubmittingEvent(false);
    }
  };

  return (
    <RoleGuard
      allowedRoles={['SUPPLIER']}
      sectionName="Supplier Warehouse & Record Event Portal"
      onNavigateHome={onNavigateHome}
    >
      <div className="space-y-6">
        {/* Top Banner */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#DDD4C8]">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#1B1713]">
              Supplier & Logistics Hub Dashboard
            </h1>
            <p className="text-xs text-[#837A72] mt-0.5">
              {currentUser.organization} · {currentUser.facilityLocation}
            </p>
          </div>
          <button
            onClick={() => {
              setActionError(null);
              setEventFormData((prev) => ({
                ...prev,
                productId: prev.productId || products[0]?.productId || '',
                location: currentUser.facilityLocation,
              }));
              setShowRecordEventModal(true);
            }}
            disabled={products.length === 0}
            className="flex items-center gap-1.5 py-2 px-4 text-xs font-semibold text-[#FFFFFF] bg-[#747E67] hover:bg-[#5E6752] rounded-lg transition-colors disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            Record Event
          </button>
        </div>

        {actionError && (
          <div className="p-3 bg-[#EADDD0]/70 border border-[#3E2B22] rounded-lg text-xs text-[#3E2B22] flex items-center justify-between gap-2">
            <span className="font-medium">{actionError}</span>
            <button onClick={() => setActionError(null)} className="text-[#3E2B22] hover:text-[#1B1713] p-0.5">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {eventConfirmation && (
          <div className="bg-[#FFFFFF] border border-[#747E67] rounded-lg p-4 flex items-center justify-between gap-4 text-xs">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#747E67] shrink-0" />
              <div>
                <span className="font-semibold text-[#1B1713]">
                  Event Recorded: {formatEventTypeLabel(eventConfirmation.eventType)}
                </span>{' '}
                for <span className="font-medium text-[#3E2B22]">{eventConfirmation.productName}</span>
                <span className="block font-mono text-[11px] text-[#837A72] mt-0.5">
                  TX: {shortUuid(eventConfirmation.txId || eventConfirmation.transactionId)} · Block: {shortUuid(eventConfirmation.blockHash)}
                </span>
              </div>
            </div>
            <button
              onClick={() => setEventConfirmation(null)}
              className="text-[#837A72] hover:text-[#1B1713] p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Unified Summary Strip */}
        <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg grid grid-cols-2 md:grid-cols-5 divide-y md:divide-y-0 md:divide-x divide-[#EADDD0]">
          <div className="px-4 py-3.5">
            <div className="text-[11px] font-medium text-[#837A72]">Incoming Products</div>
            <div className="text-2xl font-bold text-[#3E2B22] font-mono tabular-nums mt-1">
              {incomingShipments.length}
            </div>
            <div className="text-[11px] text-[#837A72] mt-0.5">Dispatched to your hub</div>
          </div>

          <div className="px-4 py-3.5">
            <div className="text-[11px] font-medium text-[#837A72]">Products Received</div>
            <div className="text-2xl font-bold text-[#747E67] font-mono tabular-nums mt-1">
              {receivedShipments.length}
            </div>
            <div className="text-[11px] text-[#837A72] mt-0.5">Receipt confirmed on-chain</div>
          </div>

          <div className="px-4 py-3.5">
            <div className="text-[11px] font-medium text-[#837A72]">Awaiting Handover</div>
            <div className="text-2xl font-bold text-[#1B1713] font-mono tabular-nums mt-1">
              {awaitingHandoverShipments.length}
            </div>
            <div className="text-[11px] text-[#837A72] mt-0.5">In warehouse custody</div>
          </div>

          <div className="px-4 py-3.5">
            <div className="text-[11px] font-medium text-[#837A72]">Handed Over</div>
            <div className="text-2xl font-bold text-[#747E67] font-mono tabular-nums mt-1">
              {handedOverShipments.length}
            </div>
            <div className="text-[11px] text-[#837A72] mt-0.5">Assigned to carrier</div>
          </div>

          <div className="px-4 py-3.5 col-span-2 md:col-span-1">
            <div className="text-[11px] font-medium text-[#837A72]">Pending Blockchain TX</div>
            <div className="text-2xl font-bold text-[#837A72] font-mono tabular-nums mt-1">
              {pendingTxCount}
            </div>
            <div className="text-[11px] text-[#837A72] mt-0.5">Consensus in progress</div>
          </div>
        </div>

        {/* Section 1: Incoming Products & Receipt Confirmation */}
        <div className="bg-[#FFFFFF] rounded-lg border border-[#DDD4C8] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EADDD0] flex items-center justify-between bg-[#F6F2EA]">
            <div>
              <h3 className="text-sm font-semibold text-[#1B1713]">
                Incoming Dispatches from Manufacturers (FR4 / FR5)
              </h3>
              <p className="text-xs text-[#837A72]">
                Verify physical batch quantity, storage temperature, and confirm ownership transfer on-chain.
              </p>
            </div>
            <span className="text-xs font-mono text-[#3E2B22] font-medium tabular-nums shrink-0">
              {incomingShipments.length} pending intake
            </span>
          </div>

          {incomingShipments.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#837A72]">
              No incoming product dispatches awaiting receipt at this moment.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F6F2EA] text-[#3E2B22] border-b border-[#DDD4C8]">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Shipment / Product</th>
                    <th className="py-2.5 px-4 font-semibold">Manufacturer Origin</th>
                    <th className="py-2.5 px-4 font-semibold">Cargo Qty</th>
                    <th className="py-2.5 px-4 font-semibold">Status</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EADDD0]">
                  {incomingShipments.map((shipment) => {
                    const product = products.find((p) => p.productId === shipment.productId);

                    return (
                      <tr key={shipment.id} className="hover:bg-[#F6F2EA]/60 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#1B1713]">{shipment.productName}</div>
                          <div className="font-mono text-[11px] text-[#837A72]">
                            {shipment.id} · Batch: {shortUuid(shipment.productId)}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-[#1B1713]">{shipment.senderOrg}</div>
                          <div className="text-[11px] text-[#837A72] flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-[#747E67]" />
                            {shipment.dispatchLocation}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-[#1B1713]">
                          {shipment.quantity || product?.currentQuantity || 0} {shipment.unit || product?.unit || 'units'}
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-medium bg-[#EADDD0] text-[#3E2B22]">
                            <Clock className="w-3 h-3 text-[#3E2B22]" />
                            In Transit from Manufacturer
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            {product && (
                              <button
                                onClick={() => onOpenProductDetails(product)}
                                className="py-1 px-2 text-xs text-[#837A72] hover:text-[#1B1713] hover:bg-[#EADDD0] rounded"
                              >
                                Details
                              </button>
                            )}
                            <button
                              onClick={() => {
                                setSelectedShipmentForReceipt(shipment);
                                setReceiptData((prev) => ({
                                  ...prev,
                                  damagedQuantity: '0',
                                }));
                              }}
                              className="flex items-center gap-1 py-1.5 px-3 text-xs font-semibold text-[#FFFFFF] bg-[#747E67] hover:bg-[#5E6752] rounded-md transition-colors shadow-2xs"
                            >
                              <PackageCheck className="w-3.5 h-3.5" />
                              Confirm Receipt
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Section 2: Products In Warehouse (Awaiting Carrier Handover) */}
        <div className="bg-[#FFFFFF] rounded-lg border border-[#DDD4C8] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EADDD0] flex items-center justify-between bg-[#F6F2EA]">
            <div>
              <h3 className="text-sm font-semibold text-[#1B1713]">
                Warehouse Inventory & Carrier Handover (FR4 / FR5)
              </h3>
              <p className="text-xs text-[#837A72]">
                Record storage temperature/zone telemetry, adjust damaged inventory, or dispatch via freight carriers.
              </p>
            </div>
            <span className="text-xs font-mono text-[#747E67] font-semibold tabular-nums shrink-0">
              {awaitingHandoverShipments.length} ready for carrier
            </span>
          </div>

          {awaitingHandoverShipments.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#837A72]">
              No products currently in storage awaiting carrier handover. Confirm receipt of an incoming shipment above.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F6F2EA] text-[#3E2B22] border-b border-[#DDD4C8]">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Shipment / Product</th>
                    <th className="py-2.5 px-4 font-semibold">Available Qty</th>
                    <th className="py-2.5 px-4 font-semibold">Storage Zone & Temp</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EADDD0]">
                  {awaitingHandoverShipments.map((shipment) => {
                    const product = products.find((p) => p.productId === shipment.productId);

                    return (
                      <tr key={shipment.id} className="hover:bg-[#F6F2EA]/60 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#1B1713]">{shipment.productName}</div>
                          <div className="font-mono text-[11px] text-[#837A72]">
                            {shipment.id} · {shortUuid(shipment.productId)}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-[#1B1713] font-semibold">
                          {product ? `${product.currentQuantity} / ${product.quantityOriginal} ${product.unit}` : '—'}
                        </td>
                        <td className="py-3 px-4 text-[#3E2B22]">
                          <div>{shipment.storageZone || shipment.currentLocation}</div>
                          <div className="text-[11px] text-[#747E67] font-mono">
                            {typeof shipment.temperatureCelsius === 'number'
                              ? `${shipment.temperatureCelsius}°C`
                              : shipment.transportConditions || 'Standard storage'}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {product && (
                              <>
                                <button
                                  onClick={() => setSelectedProductForTransport(product)}
                                  className="flex items-center gap-1 py-1 px-2.5 text-xs text-[#1B1713] bg-[#EADDD0] hover:bg-[#DDD4C8] rounded-md transition-colors"
                                  title="Log storage temperature & humidity"
                                >
                                  <Thermometer className="w-3 h-3" />
                                  Storage Log
                                </button>
                                <button
                                  onClick={() => setSelectedProductForWastage(product)}
                                  className="flex items-center gap-1 py-1 px-2 text-xs text-[#3E2B22] hover:bg-[#EADDD0] rounded-md border border-[#DDD4C8]"
                                  title="Log warehouse wastage or damage"
                                >
                                  <AlertTriangle className="w-3 h-3" />
                                  Loss
                                </button>
                                <button
                                  onClick={() => onOpenQR(product)}
                                  className="flex items-center gap-1 py-1 px-2 text-xs text-[#837A72] hover:bg-[#EADDD0] rounded-md"
                                >
                                  <QrCode className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            <button
                              onClick={() => setSelectedShipmentForHandover(shipment)}
                              className="flex items-center gap-1 py-1.5 px-3 text-xs font-semibold text-[#FFFFFF] bg-[#3E2B22] hover:bg-[#2B1D16] rounded-md transition-colors shadow-2xs"
                            >
                              <Truck className="w-3.5 h-3.5" />
                              Handover to Carrier
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Record Supply-Chain Event Modal (batchService.recordEvent) */}
        {showRecordEventModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1713]/60 backdrop-blur-xs p-4">
            <div className="bg-[#FFFFFF] rounded-xl shadow-2xl border border-[#DDD4C8] max-w-md w-full overflow-hidden">
              <div className="px-6 py-4 border-b border-[#EADDD0] flex items-center justify-between bg-[#F6F2EA]">
                <div>
                  <h3 className="text-base font-semibold text-[#1B1713]">
                    Record Supply-Chain Event
                  </h3>
                  <p className="text-xs text-[#837A72] mt-0.5">
                    POST /api/v1/batches/:productId/events
                  </p>
                </div>
                <button
                  onClick={() => setShowRecordEventModal(false)}
                  className="text-[#837A72] hover:text-[#1B1713] p-1"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleRecordSupplyChainEvent} className="p-6 space-y-4 text-xs bg-[#FFFFFF]">
                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">Batch *</label>
                  <select
                    value={eventFormData.productId}
                    onChange={(e) => setEventFormData({ ...eventFormData, productId: e.target.value })}
                    className="w-full border border-[#DDD4C8] rounded-lg p-2 text-xs bg-[#FFFFFF] text-[#1B1713]"
                  >
                    {products.map((p) => (
                      <option key={p.productId} value={p.productId}>
                        {p.name} ({shortUuid(p.productId)})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#1B1713] font-medium mb-1">Event Type *</label>
                    <select
                      value={eventFormData.eventType}
                      onChange={(e) => setEventFormData({ ...eventFormData, eventType: e.target.value as EventTypeName })}
                      className="w-full border border-[#DDD4C8] rounded-lg p-2 text-xs bg-[#FFFFFF] text-[#1B1713]"
                    >
                      {SUPPLIER_EVENT_TYPES.map((ev) => (
                        <option key={ev} value={ev}>
                          {ev}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[#1B1713] font-medium mb-1">Quantity (Optional)</label>
                    <input
                      type="number"
                      min="1"
                      placeholder="Units"
                      value={eventFormData.quantity}
                      onChange={(e) => setEventFormData({ ...eventFormData, quantity: e.target.value })}
                      className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">Facility / Hub Location</label>
                  <input
                    type="text"
                    value={eventFormData.location}
                    onChange={(e) => setEventFormData({ ...eventFormData, location: e.target.value })}
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#1B1713] font-medium mb-1">Temp (°C)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={eventFormData.temperature}
                      onChange={(e) => setEventFormData({ ...eventFormData, temperature: e.target.value })}
                      className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[#1B1713] font-medium mb-1">Humidity (%)</label>
                    <input
                      type="number"
                      step="1"
                      value={eventFormData.humidity}
                      onChange={(e) => setEventFormData({ ...eventFormData, humidity: e.target.value })}
                      className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={eventFormData.description}
                    onChange={(e) => setEventFormData({ ...eventFormData, description: e.target.value })}
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                  />
                </div>

                <div className="pt-3 border-t border-[#EADDD0] flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowRecordEventModal(false)}
                    className="py-2 px-3 text-xs text-[#837A72] hover:bg-[#F6F2EA] rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingEvent}
                    className="py-2 px-4 text-xs font-semibold text-[#FFFFFF] bg-[#747E67] hover:bg-[#5E6752] rounded-lg shadow-2xs disabled:opacity-60"
                  >
                    {isSubmittingEvent ? 'Recording...' : 'Commit Event On-Chain'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Confirm Receipt Modal */}
        {selectedShipmentForReceipt && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1713]/60 backdrop-blur-xs p-4">
            <div className="bg-[#FFFFFF] rounded-xl shadow-2xl border border-[#DDD4C8] max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              <div className="px-6 py-4 border-b border-[#EADDD0] flex items-center justify-between bg-[#F6F2EA]">
                <div>
                  <h3 className="text-base font-semibold text-[#1B1713]">
                    Confirm Product Receipt & Custody (FR4 / FR5)
                  </h3>
                  <p className="text-xs text-[#837A72] font-mono mt-0.5">
                    Shipment: {selectedShipmentForReceipt.id}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedShipmentForReceipt(null)}
                  className="text-[#837A72] hover:text-[#1B1713] p-1"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleConfirmReceipt} className="p-6 space-y-4 text-xs bg-[#FFFFFF]">
                <div className="p-3 bg-[#A9D1AB]/30 border border-[#A9D1AB] rounded-lg text-[#1B1713] text-[11px] leading-relaxed">
                  Confirming receipt records ownership transfer to your organization, logs storage environment, and deducts any intake damage.
                </div>

                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">Receipt Location *</label>
                  <input
                    type="text"
                    required
                    value={receiptData.receiptLocation}
                    onChange={(e) =>
                      setReceiptData({ ...receiptData, receiptLocation: e.target.value })
                    }
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[#1B1713] font-medium mb-1">Temp (°C)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={receiptData.temperatureCelsius}
                      onChange={(e) =>
                        setReceiptData({ ...receiptData, temperatureCelsius: e.target.value })
                      }
                      className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[#1B1713] font-medium mb-1">Storage Zone</label>
                    <input
                      type="text"
                      value={receiptData.storageZone}
                      onChange={(e) =>
                        setReceiptData({ ...receiptData, storageZone: e.target.value })
                      }
                      className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[#1B1713] font-medium mb-1">Damaged Qty</label>
                    <input
                      type="number"
                      min="0"
                      value={receiptData.damagedQuantity}
                      onChange={(e) =>
                        setReceiptData({ ...receiptData, damagedQuantity: e.target.value })
                      }
                      className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">
                    Recorded Intake Conditions & Verification *
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={receiptData.recordedConditions}
                    onChange={(e) =>
                      setReceiptData({ ...receiptData, recordedConditions: e.target.value })
                    }
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">Additional Remarks</label>
                  <input
                    type="text"
                    value={receiptData.remarks}
                    onChange={(e) => setReceiptData({ ...receiptData, remarks: e.target.value })}
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                  />
                </div>

                <div className="pt-3 border-t border-[#EADDD0] flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedShipmentForReceipt(null)}
                    className="py-2 px-3 text-xs text-[#837A72] hover:bg-[#F6F2EA] rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="py-2 px-4 text-xs font-semibold text-[#FFFFFF] bg-[#747E67] hover:bg-[#5E6752] rounded-lg shadow-2xs"
                  >
                    Confirm Receipt & Sign Block
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Handover to Carrier Modal */}
        {selectedShipmentForHandover && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1713]/60 backdrop-blur-xs p-4">
            <div className="bg-[#FFFFFF] rounded-xl shadow-2xl border border-[#DDD4C8] max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              <div className="px-6 py-4 border-b border-[#EADDD0] flex items-center justify-between bg-[#F6F2EA]">
                <div>
                  <h3 className="text-base font-semibold text-[#1B1713]">
                    Handover Product to Carrier (FR4)
                  </h3>
                  <p className="text-xs text-[#837A72] font-mono mt-0.5">
                    Shipment: {selectedShipmentForHandover.id} · {selectedShipmentForHandover.productName}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedShipmentForHandover(null)}
                  className="text-[#837A72] hover:text-[#1B1713] p-1"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleCarrierHandover} className="p-6 space-y-4 text-xs bg-[#FFFFFF]">
                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">
                    Assigned Carrier Organization *
                  </label>
                  <select
                    value={handoverData.carrierOrg}
                    onChange={(e) => {
                      const matched = carrierUsers.find((c) => c.organization === e.target.value);
                      setHandoverData({
                        ...handoverData,
                        carrierOrg: e.target.value,
                        carrierId: matched?.userId || primaryCarrier.userId,
                      });
                    }}
                    className="w-full border border-[#DDD4C8] rounded-lg p-2 text-xs bg-[#FFFFFF] text-[#1B1713]"
                  >
                    {carrierUsers.map((c) => (
                      <option key={c.userId} value={c.organization || c.name}>
                        {c.organization || c.name}
                      </option>
                    ))}
                    <option value="TransContinental Secure Freight">TransContinental Secure Freight</option>
                    <option value="ScanRail Intermodal Express">ScanRail Intermodal Express</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#1B1713] font-medium mb-1">Vehicle / Fleet ID *</label>
                    <input
                      type="text"
                      required
                      value={handoverData.vehicleId}
                      onChange={(e) =>
                        setHandoverData({ ...handoverData, vehicleId: e.target.value })
                      }
                      className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[#1B1713] font-medium mb-1">Pickup Bay *</label>
                    <input
                      type="text"
                      required
                      value={handoverData.pickupLocation}
                      onChange={(e) =>
                        setHandoverData({ ...handoverData, pickupLocation: e.target.value })
                      }
                      className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">Final Destination *</label>
                  <input
                    type="text"
                    required
                    value={handoverData.destinationLocation}
                    onChange={(e) =>
                      setHandoverData({ ...handoverData, destinationLocation: e.target.value })
                    }
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">
                    Transportation Protocol & Specs *
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={handoverData.transportDetails}
                    onChange={(e) =>
                      setHandoverData({ ...handoverData, transportDetails: e.target.value })
                    }
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                  />
                </div>

                <div className="pt-3 border-t border-[#EADDD0] flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedShipmentForHandover(null)}
                    className="py-2 px-3 text-xs text-[#837A72] hover:bg-[#F6F2EA] rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="py-2 px-4 text-xs font-semibold text-[#FFFFFF] bg-[#3E2B22] hover:bg-[#2B1D16] rounded-lg shadow-2xs"
                  >
                    Assign Carrier & Commit Handover
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Record Storage & Environmental Info Modal (FR5) */}
        {selectedProductForTransport && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1713]/60 backdrop-blur-xs p-4">
            <div className="bg-[#FFFFFF] rounded-xl shadow-2xl border border-[#DDD4C8] max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              <div className="px-6 py-4 border-b border-[#EADDD0] flex items-center justify-between bg-[#F6F2EA]">
                <div>
                  <h3 className="text-base font-semibold text-[#1B1713]">
                    Record Storage & Temperature Telemetry (FR5)
                  </h3>
                  <p className="text-xs text-[#837A72] font-mono mt-0.5">
                    {selectedProductForTransport.name} ({shortUuid(selectedProductForTransport.productId)})
                  </p>
                </div>
                <button
                  onClick={() => setSelectedProductForTransport(null)}
                  className="text-[#837A72] hover:text-[#1B1713] p-1"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleTransportLog} className="p-6 space-y-4 text-xs bg-[#FFFFFF]">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#1B1713] font-medium mb-1">Facility Location *</label>
                    <input
                      type="text"
                      required
                      value={transportLogData.location}
                      onChange={(e) =>
                        setTransportLogData({ ...transportLogData, location: e.target.value })
                      }
                      className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[#1B1713] font-medium mb-1">Storage Zone</label>
                    <input
                      type="text"
                      value={transportLogData.storageZone}
                      onChange={(e) =>
                        setTransportLogData({ ...transportLogData, storageZone: e.target.value })
                      }
                      className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#1B1713] font-medium mb-1">Temperature (°C) *</label>
                    <input
                      type="number"
                      step="0.1"
                      required
                      value={transportLogData.temperatureCelsius}
                      onChange={(e) =>
                        setTransportLogData({ ...transportLogData, temperatureCelsius: e.target.value })
                      }
                      className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[#1B1713] font-medium mb-1">Humidity (%)</label>
                    <input
                      type="number"
                      step="1"
                      value={transportLogData.humidityPercent}
                      onChange={(e) =>
                        setTransportLogData({ ...transportLogData, humidityPercent: e.target.value })
                      }
                      className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">
                    Recorded Storage Conditions *
                  </label>
                  <input
                    type="text"
                    required
                    value={transportLogData.conditions}
                    onChange={(e) =>
                      setTransportLogData({ ...transportLogData, conditions: e.target.value })
                    }
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">Additional Remarks</label>
                  <textarea
                    rows={2}
                    value={transportLogData.remarks}
                    onChange={(e) =>
                      setTransportLogData({ ...transportLogData, remarks: e.target.value })
                    }
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                  />
                </div>

                <div className="pt-3 border-t border-[#EADDD0] flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedProductForTransport(null)}
                    className="py-2 px-3 text-xs text-[#837A72] hover:bg-[#F6F2EA] rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="py-2 px-4 text-xs font-semibold text-[#FFFFFF] bg-[#747E67] hover:bg-[#5E6752] rounded-lg shadow-2xs"
                  >
                    Commit Telemetry to Blockchain
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Warehouse Wastage Modal */}
        {selectedProductForWastage && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1713]/60 backdrop-blur-xs p-4">
            <div className="bg-[#FFFFFF] rounded-xl shadow-2xl border border-[#DDD4C8] max-w-md w-full overflow-hidden">
              <div className="px-6 py-4 border-b border-[#EADDD0] flex items-center justify-between bg-[#F6F2EA]">
                <div>
                  <h3 className="text-base font-semibold text-[#1B1713]">
                    Log Warehouse Wastage / Loss (FR4)
                  </h3>
                  <p className="text-xs text-[#837A72] font-mono mt-0.5">
                    {selectedProductForWastage.name} · Stock: {selectedProductForWastage.currentQuantity} {selectedProductForWastage.unit}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedProductForWastage(null)}
                  className="text-[#837A72] hover:text-[#1B1713] p-1"
                >
                  ✕
                </button>
              </div>
              <form onSubmit={handleWastageSubmit} className="p-6 space-y-4 text-xs bg-[#FFFFFF]">
                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">Loss Type *</label>
                  <select
                    value={wastageData.changeType}
                    onChange={(e) =>
                      setWastageData({
                        ...wastageData,
                        changeType: e.target.value as 'wastage' | 'damage' | 'expiry_writeoff' | 'adjustment',
                      })
                    }
                    className="w-full border border-[#DDD4C8] rounded-lg p-2 text-xs bg-[#FFFFFF] text-[#1B1713]"
                  >
                    <option value="damage">Handling / Storage Damage (-)</option>
                    <option value="wastage">Spoilage / Temperature Excursion (-)</option>
                    <option value="expiry_writeoff">Expiry Write-off (-)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">
                    Quantity Lost ({selectedProductForWastage.unit}) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max={selectedProductForWastage.currentQuantity}
                    required
                    value={wastageData.quantityDelta}
                    onChange={(e) => setWastageData({ ...wastageData, quantityDelta: e.target.value })}
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">Audit Reason *</label>
                  <textarea
                    rows={2}
                    required
                    value={wastageData.reason}
                    onChange={(e) => setWastageData({ ...wastageData, reason: e.target.value })}
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                  />
                </div>
                <div className="pt-3 border-t border-[#EADDD0] flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedProductForWastage(null)}
                    className="py-2 px-3 text-xs text-[#837A72] hover:bg-[#F6F2EA] rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="py-2 px-4 text-xs font-semibold text-[#FFFFFF] bg-[#3E2B22] hover:bg-[#1B1713] rounded-lg"
                  >
                    Commit Loss Record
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
