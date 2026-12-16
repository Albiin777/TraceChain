import React, { useState } from 'react';
import type { PortalProduct, PortalUser, Shipment } from '../types';
import { RoleGuard } from '../components/RoleGuard';
import { shortUuid } from '../utils/formatters';
import {
  Truck,
  MapPin,
  Clock,
  CheckCircle2,
  Search,
  Filter,
  Navigation,
  ArrowRight,
  Warehouse,
  Factory,
} from 'lucide-react';

interface ShipmentsViewProps {
  shipments: Shipment[];
  products: PortalProduct[];
  currentUser: PortalUser;
  onOpenProductDetails: (product: PortalProduct) => void;
  onNavigateHome?: () => void;
}

export const ShipmentsView: React.FC<ShipmentsViewProps> = ({
  shipments,
  products,
  onOpenProductDetails,
  onNavigateHome,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const filteredShipments = shipments.filter((s) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      s.id.toLowerCase().includes(q) ||
      s.productId.toLowerCase().includes(q) ||
      s.productName.toLowerCase().includes(q) ||
      s.destinationLocation.toLowerCase().includes(q) ||
      s.currentLocation.toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'all' || s.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'dispatched':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-medium bg-[#EADDD0] text-[#837A72]">
            <Clock className="w-3 h-3 text-[#837A72]" />
            Dispatched to Supplier
          </span>
        );
      case 'received_by_supplier':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-medium bg-[#EADDD0] text-[#3E2B22]">
            <Warehouse className="w-3 h-3 text-[#3E2B22]" />
            Received by Supplier
          </span>
        );
      case 'assigned_to_carrier':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-medium bg-[#EADDD0] text-[#3E2B22]">
            <Clock className="w-3 h-3 text-[#747E67]" />
            Carrier Assigned
          </span>
        );
      case 'picked_up':
      case 'in_transit':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-medium bg-[#EADDD0] text-[#1B1713]">
            <Truck className="w-3 h-3 text-[#747E67]" />
            In Transit
          </span>
        );
      case 'out_for_delivery':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-medium bg-[#EADDD0] text-[#3E2B22]">
            <Navigation className="w-3 h-3 text-[#3E2B22]" />
            Out for Delivery
          </span>
        );
      case 'received_by_retailer':
      case 'delivered':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-medium bg-[#A9D1AB] text-[#1B1713]">
            <CheckCircle2 className="w-3 h-3 text-[#3E2B22]" />
            Delivered
          </span>
        );
      default:
        return <span>{status}</span>;
    }
  };

  return (
    <RoleGuard
      allowedRoles={['MANUFACTURER', 'SUPPLIER', 'CARRIER', 'RETAILER', 'ADMIN']}
      sectionName="Shipments & Custody Overview"
      onNavigateHome={onNavigateHome}
    >
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#DDD4C8]">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#1B1713] flex items-center gap-2">
              <Truck className="w-5 h-5 text-[#747E67]" />
              Custody Handover & Shipments Overview
            </h1>
            <p className="text-xs text-[#837A72] mt-0.5">
              End-to-end custody tracking across Manufacturer ➔ Supplier ➔ Carrier networks
            </p>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="bg-[#FFFFFF] px-4 py-3 rounded-lg border border-[#DDD4C8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-[#837A72] absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search by Shipment ID, product, or location..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-[#DDD4C8] rounded-md bg-[#F6F2EA]/40 text-[#1B1713] focus:outline-hidden focus:ring-1 focus:ring-[#747E67]"
            />
          </div>

          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-[#837A72]" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="text-xs border border-[#DDD4C8] rounded-md px-2.5 py-1.5 bg-[#FFFFFF] text-[#1B1713] focus:outline-hidden"
            >
              <option value="all">All Statuses</option>
              <option value="dispatched">Dispatched</option>
              <option value="received_by_supplier">Received by Supplier</option>
              <option value="assigned_to_carrier">Assigned to Carrier</option>
              <option value="in_transit">In Transit</option>
              <option value="received_by_retailer">Received by Retailer</option>
              <option value="delivered">Delivered</option>
            </select>
          </div>
        </div>

        {/* Shipment List Grid */}
        {filteredShipments.length === 0 ? (
          <div className="bg-[#FFFFFF] p-12 text-center rounded-lg border border-[#DDD4C8] text-xs text-[#837A72]">
            No shipments found matching criteria.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredShipments.map((shipment) => {
              const product = products.find((p) => p.productId === shipment.productId);

              return (
                <div
                  key={shipment.id}
                  className="bg-[#FFFFFF] rounded-lg border border-[#DDD4C8] hover:border-[#837A72] transition-colors divide-y divide-[#EADDD0]"
                >
                  <div className="p-5 flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-[#1B1713]">{shipment.productName}</h3>
                      <div className="text-[11px] font-mono text-[#837A72] mt-0.5">
                        {shipment.id} · Batch {shortUuid(shipment.productId)}
                      </div>
                    </div>
                    <div className="shrink-0">{getStatusBadge(shipment.status)}</div>
                  </div>

                  {/* Route & Current Position */}
                  <div className="px-5 py-3.5 bg-[#F6F2EA]/35 text-xs space-y-2.5">
                    <div className="flex items-center justify-between text-[#1B1713] gap-2">
                      <span className="flex items-center gap-1.5 truncate">
                        <Factory className="w-3.5 h-3.5 text-[#747E67] shrink-0" />
                        <span className="truncate">{shipment.senderOrg}</span>
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#837A72] shrink-0" />
                      <span className="flex items-center gap-1.5 truncate text-right">
                        <Warehouse className="w-3.5 h-3.5 text-[#3E2B22] shrink-0" />
                        <span className="truncate">{shipment.receiverOrg}</span>
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#837A72]">Current Position</span>
                      <span className="font-medium text-[#1B1713] flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-[#747E67]" />
                        {shipment.currentLocation}
                      </span>
                    </div>

                    {shipment.transportConditions && (
                      <div className="text-[11px] text-[#3E2B22]">
                        <span className="text-[#837A72]">Conditions:</span> {shipment.transportConditions}
                      </div>
                    )}
                  </div>

                  <div className="px-5 py-3 flex items-center justify-between">
                    <span className="text-[11px] text-[#837A72] font-mono tabular-nums">
                      Updated{' '}
                      {new Date(shipment.updatedAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>

                    {product && (
                      <button
                        onClick={() => onOpenProductDetails(product)}
                        className="text-xs font-semibold text-[#747E67] hover:text-[#3E2B22] hover:underline"
                      >
                        View Product & Audit Trail ➔
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </RoleGuard>
  );
};
