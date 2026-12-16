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
import { batchService } from '../services/batchService';
import { portalService } from '../services/portalService';
import { RoleGuard } from '../components/RoleGuard';
import { formatEventTypeLabel, shortUuid } from '../utils/formatters';
import {
  Truck,
  MapPin,
  CheckCircle2,
  Clock,
  ArrowRight,
  Navigation,
  AlertTriangle,
  Plus,
  X,
} from 'lucide-react';

interface CarrierDashboardProps {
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

const CARRIER_EVENT_TYPES: EventTypeName[] = [
  'SHIPPED',
  'DELIVERED',
  'UPDATED',
  'OWNERSHIP_TRANSFER',
  'WASTED',
];

export const CarrierDashboard: React.FC<CarrierDashboardProps> = ({
  currentUser,
  products,
  shipments,
  transactions,
  onOpenProductDetails,
  onNavigateHome,
}) => {
  // Modal states
  const [selectedShipmentForPickup, setSelectedShipmentForPickup] = useState<Shipment | null>(null);
  const [selectedShipmentForStatusUpdate, setSelectedShipmentForStatusUpdate] = useState<Shipment | null>(null);
  const [selectedShipmentForWaypoint, setSelectedShipmentForWaypoint] = useState<Shipment | null>(null);
  const [selectedShipmentForDamage, setSelectedShipmentForDamage] = useState<Shipment | null>(null);
  const [showRecordEventModal, setShowRecordEventModal] = useState(false);

  const [actionError, setActionError] = useState<string | null>(null);
  const [eventConfirmation, setEventConfirmation] = useState<(RecordEventResponse & { productName: string; eventType: EventTypeName }) | null>(null);
  const [isSubmittingEvent, setIsSubmittingEvent] = useState(false);

  // Record Event form state
  const [eventFormData, setEventFormData] = useState({
    productId: products[0]?.productId || '',
    eventType: 'SHIPPED' as EventTypeName,
    location: currentUser.facilityLocation,
    temperature: '4.2',
    humidity: '42',
    quantity: '',
    description: 'Transit checkpoint telemetry verified by carrier.',
  });

  // Pickup form state (FR4 / FR5)
  const [pickupData, setPickupData] = useState({
    pickupLocation: currentUser.facilityLocation,
    temperatureCelsius: '4.2',
    vehicleId: 'MH-04-TRK-8812',
    remarks: 'Cargo verified against manifest. Seals checked, driver inspection passed.',
  });

  // Status update form state (FR5 / FR6)
  const [statusUpdateData, setStatusUpdateData] = useState({
    newStatus: 'in_transit' as 'in_transit' | 'out_for_delivery' | 'delivered',
    location: '',
    temperatureCelsius: '4.2',
    conditions: 'Standard refrigerated transit container (4.2°C)',
    notes: 'Continuing on express transit corridor.',
  });

  // Waypoint form state (FR5)
  const [waypointData, setWaypointData] = useState({
    location: '',
    temperatureCelsius: '4.2',
    humidityPercent: '42',
    conditions: 'Monitored ambient telemetry',
    remarks: 'Transit depot checkpoint passed',
  });

  // Transit damage form state (FR4 / FR23)
  const [damageData, setDamageData] = useState({
    quantityDelta: '2',
    location: currentUser.facilityLocation,
    reason: 'Transit vibration / damaged outer carton during highway leg',
  });

  // Assigned shipments
  const carrierShipments = shipments.filter(
    (s) =>
      s.carrierOrg === currentUser.organization ||
      ['assigned_to_carrier', 'picked_up', 'in_transit', 'out_for_delivery', 'received_by_retailer', 'delivered'].includes(
        s.status
      )
  );

  // Dynamic KPI calculations
  const assignedCount = carrierShipments.length;
  const awaitingPickup = carrierShipments.filter((s) => s.status === 'assigned_to_carrier').length;
  const inTransitCount = carrierShipments.filter((s) =>
    ['picked_up', 'in_transit', 'out_for_delivery'].includes(s.status)
  ).length;
  const deliveredCount = carrierShipments.filter(
    (s) => s.status === 'delivered' || s.status === 'received_by_retailer'
  ).length;
  const pendingTxCount = transactions.filter((t) => t.status === 'PENDING').length;

  const handleConfirmPickup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedShipmentForPickup) return;
    setActionError(null);

    try {
      const parsedTemp = parseFloat(pickupData.temperatureCelsius);
      portalService.confirmCarrierPickup({
        shipmentId: selectedShipmentForPickup.id,
        pickupLocation: pickupData.pickupLocation,
        temperatureCelsius: Number.isFinite(parsedTemp) ? parsedTemp : undefined,
        vehicleId: pickupData.vehicleId,
        remarks: pickupData.remarks,
        user: currentUser,
      });

      setSelectedShipmentForPickup(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to confirm pickup.');
    }
  };

  const handleStatusUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedShipmentForStatusUpdate) return;
    setActionError(null);

    try {
      const parsedTemp = parseFloat(statusUpdateData.temperatureCelsius);
      portalService.updateDeliveryStatus({
        shipmentId: selectedShipmentForStatusUpdate.id,
        newStatus: statusUpdateData.newStatus,
        location: statusUpdateData.location || selectedShipmentForStatusUpdate.currentLocation,
        conditions: statusUpdateData.conditions,
        temperatureCelsius: Number.isFinite(parsedTemp) ? parsedTemp : undefined,
        notes: statusUpdateData.notes,
        user: currentUser,
      });

      setSelectedShipmentForStatusUpdate(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update delivery status.');
    }
  };

  const handleRecordWaypoint = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedShipmentForWaypoint) return;
    setActionError(null);

    try {
      const parsedTemp = parseFloat(waypointData.temperatureCelsius);
      const parsedHumidity = parseFloat(waypointData.humidityPercent);
      portalService.recordTransportationLog({
        productId: selectedShipmentForWaypoint.productId,
        shipmentId: selectedShipmentForWaypoint.id,
        location: waypointData.location || selectedShipmentForWaypoint.currentLocation,
        temperatureCelsius: Number.isFinite(parsedTemp) ? parsedTemp : undefined,
        humidityPercent: Number.isFinite(parsedHumidity) ? parsedHumidity : undefined,
        vehicleId: selectedShipmentForWaypoint.vehicleId,
        conditions: waypointData.conditions,
        remarks: waypointData.remarks,
        user: currentUser,
      });

      setSelectedShipmentForWaypoint(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to record waypoint.');
    }
  };

  const handleTransitDamage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedShipmentForDamage) return;
    const delta = parseInt(damageData.quantityDelta, 10);
    if (!Number.isFinite(delta) || delta <= 0) return;

    try {
      setActionError(null);
      portalService.recordQuantityChange({
        productId: selectedShipmentForDamage.productId,
        changeType: 'damage',
        quantityDelta: delta,
        reason: damageData.reason,
        location: damageData.location || selectedShipmentForDamage.currentLocation,
        user: currentUser,
      });
      setSelectedShipmentForDamage(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to record transit damage.');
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

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'assigned_to_carrier':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-medium bg-[#EADDD0] text-[#3E2B22]">
            <Clock className="w-3 h-3 text-[#3E2B22]" />
            Awaiting Pickup
          </span>
        );
      case 'picked_up':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-medium bg-[#EADDD0] text-[#1B1713]">
            <Truck className="w-3 h-3 text-[#747E67]" />
            Picked Up / Cargo Loaded
          </span>
        );
      case 'in_transit':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-medium bg-[#EADDD0] text-[#1B1713]">
            <Navigation className="w-3 h-3 text-[#747E67]" />
            In Transit
          </span>
        );
      case 'out_for_delivery':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-medium bg-[#EADDD0] text-[#3E2B22]">
            <Truck className="w-3 h-3 text-[#3E2B22]" />
            Out for Delivery
          </span>
        );
      case 'received_by_retailer':
      case 'delivered':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-medium bg-[#A9D1AB] text-[#1B1713]">
            <CheckCircle2 className="w-3 h-3 text-[#3E2B22]" />
            Delivered
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-medium bg-[#F6F2EA] text-[#837A72]">
            {status}
          </span>
        );
    }
  };

  const getAllowedNextStatuses = (current: string) => {
    switch (current) {
      case 'picked_up':
        return ['in_transit', 'out_for_delivery'];
      case 'in_transit':
        return ['out_for_delivery', 'delivered'];
      case 'out_for_delivery':
        return ['delivered'];
      default:
        return [];
    }
  };

  return (
    <RoleGuard
      allowedRoles={['CARRIER']}
      sectionName="Carrier Logistics & Record Event Portal"
      onNavigateHome={onNavigateHome}
    >
      <div className="space-y-6">
        {/* Top Banner */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#DDD4C8]">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#1B1713]">
              Carrier Transportation & Delivery Operations
            </h1>
            <p className="text-xs text-[#837A72] mt-0.5">
              {currentUser.organization} · Depot: {currentUser.facilityLocation}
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
            <div className="text-[11px] font-medium text-[#837A72]">Assigned Shipments</div>
            <div className="text-2xl font-bold text-[#1B1713] font-mono tabular-nums mt-1">
              {assignedCount}
            </div>
            <div className="text-[11px] text-[#837A72] mt-0.5">In carrier workflow</div>
          </div>

          <div className="px-4 py-3.5">
            <div className="text-[11px] font-medium text-[#837A72]">Awaiting Pickup</div>
            <div className="text-2xl font-bold text-[#3E2B22] font-mono tabular-nums mt-1">
              {awaitingPickup}
            </div>
            <div className="text-[11px] text-[#837A72] mt-0.5">At supplier terminal</div>
          </div>

          <div className="px-4 py-3.5">
            <div className="text-[11px] font-medium text-[#837A72]">Active In-Transit</div>
            <div className="text-2xl font-bold text-[#747E67] font-mono tabular-nums mt-1">
              {inTransitCount}
            </div>
            <div className="text-[11px] text-[#837A72] mt-0.5">Waypoints & freight line</div>
          </div>

          <div className="px-4 py-3.5">
            <div className="text-[11px] font-medium text-[#837A72]">Delivered Shipments</div>
            <div className="text-2xl font-bold text-[#747E67] font-mono tabular-nums mt-1">
              {deliveredCount}
            </div>
            <div className="text-[11px] text-[#837A72] mt-0.5">Final custody completed</div>
          </div>

          <div className="px-4 py-3.5 col-span-2 md:col-span-1">
            <div className="text-[11px] font-medium text-[#837A72]">Pending Blockchain TX</div>
            <div className="text-2xl font-bold text-[#837A72] font-mono tabular-nums mt-1">
              {pendingTxCount}
            </div>
            <div className="text-[11px] text-[#837A72] mt-0.5">Ledger confirmations</div>
          </div>
        </div>

        {/* Shipments List */}
        <div className="bg-[#FFFFFF] rounded-lg border border-[#DDD4C8] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EADDD0] flex items-center justify-between bg-[#F6F2EA]">
            <div>
              <h3 className="text-sm font-semibold text-[#1B1713]">
                Assigned Shipments & Route Manifests (FR4 / FR5 / FR6)
              </h3>
              <p className="text-xs text-[#837A72]">
                Record vehicle IDs, cold-chain temperatures, transit waypoints, and delivery custody handovers.
              </p>
            </div>
          </div>

          {carrierShipments.length === 0 ? (
            <div className="p-12 text-center text-xs text-[#837A72]">
              No freight shipments currently assigned to this carrier.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F6F2EA] text-[#3E2B22] border-b border-[#DDD4C8]">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Shipment / Cargo</th>
                    <th className="py-2.5 px-4 font-semibold">Origin & Destination</th>
                    <th className="py-2.5 px-4 font-semibold">Location & Telemetry</th>
                    <th className="py-2.5 px-4 font-semibold">Delivery Status</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EADDD0]">
                  {carrierShipments.map((shipment) => {
                    const product = products.find((p) => p.productId === shipment.productId);
                    const allowedNext = getAllowedNextStatuses(shipment.status);

                    return (
                      <tr key={shipment.id} className="hover:bg-[#F6F2EA]/60 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#1B1713]">{shipment.productName}</div>
                          <div className="font-mono text-[11px] text-[#837A72]">
                            {shipment.id} · {shortUuid(shipment.productId)} · {shipment.quantity || product?.currentQuantity || 0} {shipment.unit || product?.unit || 'units'}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-[#1B1713] text-[11px]">
                            From: {shipment.pickupLocation || shipment.dispatchLocation}
                          </div>
                          <div className="text-[#747E67] font-medium text-[11px]">
                            To: {shipment.destinationLocation}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-[#1B1713]">
                          <div className="flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-[#747E67]" />
                            <span>{shipment.currentLocation}</span>
                          </div>
                          <div className="font-mono text-[10px] text-[#837A72] mt-0.5">
                            {shipment.vehicleId ? `Vehicle: ${shipment.vehicleId}` : 'Fleet assigned'}
                            {typeof shipment.temperatureCelsius === 'number'
                              ? ` · ${shipment.temperatureCelsius}°C`
                              : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4">{getStatusBadge(shipment.status)}</td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {product && (
                              <button
                                onClick={() => onOpenProductDetails(product)}
                                className="py-1 px-2 text-xs text-[#837A72] hover:text-[#1B1713] hover:bg-[#EADDD0] rounded"
                              >
                                Details
                              </button>
                            )}

                            {/* Pickup button */}
                            {shipment.status === 'assigned_to_carrier' && (
                              <button
                                onClick={() => {
                                  setSelectedShipmentForPickup(shipment);
                                  setPickupData({
                                    pickupLocation:
                                      shipment.pickupLocation || currentUser.facilityLocation,
                                    temperatureCelsius:
                                      typeof shipment.temperatureCelsius === 'number'
                                        ? String(shipment.temperatureCelsius)
                                        : '4.2',
                                    vehicleId: shipment.vehicleId || 'MH-04-TRK-8812',
                                    remarks: 'Cargo verified against manifest and securely loaded.',
                                  });
                                }}
                                className="flex items-center gap-1 py-1.5 px-3 text-xs font-semibold text-[#FFFFFF] bg-[#747E67] hover:bg-[#5E6752] rounded-md transition-colors"
                              >
                                <Truck className="w-3.5 h-3.5" />
                                Confirm Pickup
                              </button>
                            )}

                            {/* Record Waypoint & Damage buttons */}
                            {['picked_up', 'in_transit', 'out_for_delivery'].includes(
                              shipment.status
                            ) && (
                              <>
                                <button
                                  onClick={() => {
                                    setSelectedShipmentForWaypoint(shipment);
                                    setWaypointData({
                                      location: shipment.currentLocation,
                                      temperatureCelsius:
                                        typeof shipment.temperatureCelsius === 'number'
                                          ? String(shipment.temperatureCelsius)
                                          : '4.2',
                                      humidityPercent: '42',
                                      conditions: shipment.transportConditions || 'Ambient normal',
                                      remarks: 'Transit checkpoint logged',
                                    });
                                  }}
                                  className="flex items-center gap-1 py-1 px-2.5 text-xs text-[#1B1713] bg-[#EADDD0] hover:bg-[#DDD4C8] rounded-md transition-colors"
                                  title="Log intermediate transit waypoint or temperature"
                                >
                                  <Navigation className="w-3 h-3 text-[#747E67]" />
                                  Waypoint
                                </button>
                                <button
                                  onClick={() => {
                                    setSelectedShipmentForDamage(shipment);
                                    setDamageData({
                                      quantityDelta: '2',
                                      location: shipment.currentLocation,
                                      reason: 'Transit shock / outer carton damage noted at checkpoint',
                                    });
                                  }}
                                  className="flex items-center gap-1 py-1 px-2 text-xs text-[#3E2B22] hover:bg-[#EADDD0] rounded-md border border-[#DDD4C8]"
                                  title="Record transit damage or loss"
                                >
                                  <AlertTriangle className="w-3 h-3" />
                                  Loss
                                </button>
                              </>
                            )}

                            {/* Update status button */}
                            {allowedNext.length > 0 && (
                              <button
                                onClick={() => {
                                  setSelectedShipmentForStatusUpdate(shipment);
                                  setStatusUpdateData({
                                    newStatus: allowedNext[0] as 'in_transit' | 'out_for_delivery' | 'delivered',
                                    location: shipment.currentLocation,
                                    temperatureCelsius:
                                      typeof shipment.temperatureCelsius === 'number'
                                        ? String(shipment.temperatureCelsius)
                                        : '4.2',
                                    conditions: shipment.transportConditions || 'Monitored',
                                    notes: 'Status transition logged on ledger',
                                  });
                                }}
                                className="flex items-center gap-1 py-1.5 px-3 text-xs font-semibold text-[#FFFFFF] bg-[#3E2B22] hover:bg-[#2B1D16] rounded-md transition-colors shadow-2xs"
                              >
                                Update Status
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            )}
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
                      {CARRIER_EVENT_TYPES.map((ev) => (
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
                  <label className="block text-[#1B1713] font-medium mb-1">Checkpoint / Transit Location</label>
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

        {/* Confirm Shipment Pickup Modal */}
        {selectedShipmentForPickup && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1713]/60 backdrop-blur-xs p-4">
            <div className="bg-[#FFFFFF] rounded-xl shadow-2xl border border-[#DDD4C8] max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              <div className="px-6 py-4 border-b border-[#EADDD0] flex items-center justify-between bg-[#F6F2EA]">
                <div>
                  <h3 className="text-base font-semibold text-[#1B1713]">
                    Confirm Shipment Pickup (FR4 / FR5)
                  </h3>
                  <p className="text-xs text-[#837A72] font-mono mt-0.5">
                    Shipment: {selectedShipmentForPickup.id}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedShipmentForPickup(null)}
                  className="text-[#837A72] hover:text-[#1B1713] p-1"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleConfirmPickup} className="p-6 space-y-4 text-xs bg-[#FFFFFF]">
                <div className="p-3 bg-[#EADDD0]/50 border border-[#EADDD0] rounded-lg text-[#3E2B22] text-[11px] leading-relaxed">
                  Confirming pickup transitions shipment custody from the supplier to{' '}
                  <strong>{currentUser.organization}</strong> and records vehicle & cargo telemetry.
                </div>

                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">Pickup Location *</label>
                  <input
                    type="text"
                    required
                    value={pickupData.pickupLocation}
                    onChange={(e) =>
                      setPickupData({ ...pickupData, pickupLocation: e.target.value })
                    }
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#1B1713] font-medium mb-1">Vehicle / Fleet ID *</label>
                    <input
                      type="text"
                      required
                      value={pickupData.vehicleId}
                      onChange={(e) =>
                        setPickupData({ ...pickupData, vehicleId: e.target.value })
                      }
                      className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[#1B1713] font-medium mb-1">Cargo Temp (°C)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={pickupData.temperatureCelsius}
                      onChange={(e) =>
                        setPickupData({ ...pickupData, temperatureCelsius: e.target.value })
                      }
                      className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">
                    Driver Inspection & Remarks
                  </label>
                  <textarea
                    rows={2}
                    value={pickupData.remarks}
                    onChange={(e) => setPickupData({ ...pickupData, remarks: e.target.value })}
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                  />
                </div>

                <div className="pt-3 border-t border-[#EADDD0] flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedShipmentForPickup(null)}
                    className="py-2 px-3 text-xs text-[#837A72] hover:bg-[#F6F2EA] rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="py-2 px-4 text-xs font-semibold text-[#FFFFFF] bg-[#747E67] hover:bg-[#5E6752] rounded-lg shadow-2xs"
                  >
                    Confirm Pickup & Sign Transfer
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Update Delivery Status Modal */}
        {selectedShipmentForStatusUpdate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1713]/60 backdrop-blur-xs p-4">
            <div className="bg-[#FFFFFF] rounded-xl shadow-2xl border border-[#DDD4C8] max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              <div className="px-6 py-4 border-b border-[#EADDD0] flex items-center justify-between bg-[#F6F2EA]">
                <div>
                  <h3 className="text-base font-semibold text-[#1B1713]">
                    Update Delivery Progress (FR5 / FR6)
                  </h3>
                  <p className="text-xs text-[#837A72] font-mono mt-0.5">
                    Shipment: {selectedShipmentForStatusUpdate.id}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedShipmentForStatusUpdate(null)}
                  className="text-[#837A72] hover:text-[#1B1713] p-1"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleStatusUpdate} className="p-6 space-y-4 text-xs bg-[#FFFFFF]">
                <div className="p-3 bg-[#F6F2EA] border border-[#DDD4C8] rounded-lg">
                  <div className="text-[#837A72] text-[11px]">Current Status:</div>
                  <div className="font-semibold text-[#1B1713] capitalize">
                    {selectedShipmentForStatusUpdate.status.replace(/_/g, ' ')}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#1B1713] font-medium mb-1">
                      Permitted Target Status *
                    </label>
                    <select
                      value={statusUpdateData.newStatus}
                      onChange={(e) =>
                        setStatusUpdateData({
                          ...statusUpdateData,
                          newStatus: e.target.value as 'in_transit' | 'out_for_delivery' | 'delivered',
                        })
                      }
                      className="w-full border border-[#DDD4C8] rounded-lg p-2 text-xs bg-[#FFFFFF] text-[#1B1713] capitalize"
                    >
                      {getAllowedNextStatuses(selectedShipmentForStatusUpdate.status).map((s) => (
                        <option key={s} value={s}>
                          {s.replace(/_/g, ' ').toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[#1B1713] font-medium mb-1">
                      Cargo Temp (°C)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={statusUpdateData.temperatureCelsius}
                      onChange={(e) =>
                        setStatusUpdateData({ ...statusUpdateData, temperatureCelsius: e.target.value })
                      }
                      className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">Current Location *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Mumbai Cargo Hub Gate 4"
                    value={statusUpdateData.location}
                    onChange={(e) =>
                      setStatusUpdateData({ ...statusUpdateData, location: e.target.value })
                    }
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">
                    Recorded Conditions & Telemetry
                  </label>
                  <input
                    type="text"
                    value={statusUpdateData.conditions}
                    onChange={(e) =>
                      setStatusUpdateData({ ...statusUpdateData, conditions: e.target.value })
                    }
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">Transit Remarks</label>
                  <textarea
                    rows={2}
                    value={statusUpdateData.notes}
                    onChange={(e) =>
                      setStatusUpdateData({ ...statusUpdateData, notes: e.target.value })
                    }
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                  />
                </div>

                <div className="pt-3 border-t border-[#EADDD0] flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedShipmentForStatusUpdate(null)}
                    className="py-2 px-3 text-xs text-[#837A72] hover:bg-[#F6F2EA] rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="py-2 px-4 text-xs font-semibold text-[#FFFFFF] bg-[#747E67] hover:bg-[#5E6752] rounded-lg shadow-2xs"
                  >
                    Submit Status Transition
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Record Waypoint Event Modal */}
        {selectedShipmentForWaypoint && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1713]/60 backdrop-blur-xs p-4">
            <div className="bg-[#FFFFFF] rounded-xl shadow-2xl border border-[#DDD4C8] max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              <div className="px-6 py-4 border-b border-[#EADDD0] flex items-center justify-between bg-[#F6F2EA]">
                <div>
                  <h3 className="text-base font-semibold text-[#1B1713]">
                    Record Transit Waypoint & Telemetry (FR5)
                  </h3>
                  <p className="text-xs text-[#837A72] font-mono mt-0.5">
                    Shipment: {selectedShipmentForWaypoint.id}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedShipmentForWaypoint(null)}
                  className="text-[#837A72] hover:text-[#1B1713] p-1"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleRecordWaypoint} className="p-6 space-y-4 text-xs bg-[#FFFFFF]">
                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">
                    Waypoint / Depot Location *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Surat Highway Transit Checkpoint A-7"
                    value={waypointData.location}
                    onChange={(e) =>
                      setWaypointData({ ...waypointData, location: e.target.value })
                    }
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#1B1713] font-medium mb-1">Temperature (°C) *</label>
                    <input
                      type="number"
                      step="0.1"
                      required
                      value={waypointData.temperatureCelsius}
                      onChange={(e) =>
                        setWaypointData({ ...waypointData, temperatureCelsius: e.target.value })
                      }
                      className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[#1B1713] font-medium mb-1">Humidity (%)</label>
                    <input
                      type="number"
                      step="1"
                      value={waypointData.humidityPercent}
                      onChange={(e) =>
                        setWaypointData({ ...waypointData, humidityPercent: e.target.value })
                      }
                      className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">
                    Transportation Conditions
                  </label>
                  <input
                    type="text"
                    value={waypointData.conditions}
                    onChange={(e) =>
                      setWaypointData({ ...waypointData, conditions: e.target.value })
                    }
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">Observation Details</label>
                  <textarea
                    rows={2}
                    value={waypointData.remarks}
                    onChange={(e) =>
                      setWaypointData({ ...waypointData, remarks: e.target.value })
                    }
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                  />
                </div>

                <div className="pt-3 border-t border-[#EADDD0] flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedShipmentForWaypoint(null)}
                    className="py-2 px-3 text-xs text-[#837A72] hover:bg-[#F6F2EA] rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="py-2 px-4 text-xs font-semibold text-[#FFFFFF] bg-[#747E67] hover:bg-[#5E6752] rounded-lg shadow-2xs"
                  >
                    Commit Waypoint to Ledger
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Transit Damage Modal */}
        {selectedShipmentForDamage && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1713]/60 backdrop-blur-xs p-4">
            <div className="bg-[#FFFFFF] rounded-xl shadow-2xl border border-[#DDD4C8] max-w-md w-full overflow-hidden">
              <div className="px-6 py-4 border-b border-[#EADDD0] flex items-center justify-between bg-[#F6F2EA]">
                <div>
                  <h3 className="text-base font-semibold text-[#1B1713]">
                    Log Transit Damage / Wastage (FR4)
                  </h3>
                  <p className="text-xs text-[#837A72] font-mono mt-0.5">
                    Shipment: {selectedShipmentForDamage.id} · {selectedShipmentForDamage.productName}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedShipmentForDamage(null)}
                  className="text-[#837A72] hover:text-[#1B1713] p-1"
                >
                  ✕
                </button>
              </div>
              <form onSubmit={handleTransitDamage} className="p-6 space-y-4 text-xs bg-[#FFFFFF]">
                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">Damaged Quantity *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={damageData.quantityDelta}
                    onChange={(e) => setDamageData({ ...damageData, quantityDelta: e.target.value })}
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">Incident Location *</label>
                  <input
                    type="text"
                    required
                    value={damageData.location}
                    onChange={(e) => setDamageData({ ...damageData, location: e.target.value })}
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[#1B1713] font-medium mb-1">Damage Details *</label>
                  <textarea
                    rows={2}
                    required
                    value={damageData.reason}
                    onChange={(e) => setDamageData({ ...damageData, reason: e.target.value })}
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 text-[#1B1713] rounded-lg p-2 text-xs"
                  />
                </div>
                <div className="pt-3 border-t border-[#EADDD0] flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedShipmentForDamage(null)}
                    className="py-2 px-3 text-xs text-[#837A72] hover:bg-[#F6F2EA] rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="py-2 px-4 text-xs font-semibold text-[#FFFFFF] bg-[#3E2B22] hover:bg-[#1B1713] rounded-lg"
                  >
                    Commit Damage Record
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
