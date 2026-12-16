import React from 'react';
import type { EventTypeName, PortalEvent, PortalTransaction } from '../types';
import { formatRoleLabel } from '../utils/formatters';
import {
  PackageCheck,
  QrCode,
  Send,
  Warehouse,
  Truck,
  MapPin,
  CheckCircle,
  ExternalLink,
  ShieldCheck,
  Clock,
} from 'lucide-react';

interface EventTimelineProps {
  events: PortalEvent[];
  transactions: PortalTransaction[];
  onInspectTx: (tx: PortalTransaction) => void;
}

export const EventTimeline: React.FC<EventTimelineProps> = ({
  events,
  transactions,
  onInspectTx,
}) => {
  if (events.length === 0) {
    return (
      <div className="text-center py-12 px-4 border border-dashed border-[#DDD4C8] rounded-xl bg-[#F6F2EA]/30">
        <p className="text-sm font-medium text-[#1B1713]">No supply chain events recorded yet</p>
        <p className="text-xs text-[#837A72] mt-1">
          Events will appear here as manufacturing, dispatches, handovers, and deliveries occur.
        </p>
      </div>
    );
  }

  const getEventIcon = (type: EventTypeName) => {
    switch (type) {
      case 'MANUFACTURED':
        return <PackageCheck className="w-4 h-4 text-[#747E67]" />;
      case 'PACKAGED':
        return <QrCode className="w-4 h-4 text-[#3E2B22]" />;
      case 'SHIPPED':
        return <Send className="w-4 h-4 text-[#747E67]" />;
      case 'RECEIVED':
        return <Warehouse className="w-4 h-4 text-[#3E2B22]" />;
      case 'OWNERSHIP_TRANSFER':
        return <Truck className="w-4 h-4 text-[#747E67]" />;
      case 'UPDATED':
        return <MapPin className="w-4 h-4 text-[#3E2B22]" />;
      case 'DELIVERED':
      case 'SOLD':
        return <CheckCircle className="w-4 h-4 text-[#747E67]" />;
      default:
        return <ShieldCheck className="w-4 h-4 text-[#837A72]" />;
    }
  };

  return (
    <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-[#DDD4C8]">
      {events.map((evt, idx) => {
        const tx = transactions.find(
          (t) =>
            t.eventId === evt.eventId ||
            (t.txId && evt.txHash && t.txId === evt.txHash)
        );

        return (
          <div key={evt.eventId || idx} className="relative group">
            <div className="absolute -left-6 top-1.5 w-5 h-5 rounded-full bg-[#FFFFFF] border-2 border-[#747E67] flex items-center justify-center shadow-xs">
              <div className="w-1.5 h-1.5 rounded-full bg-[#747E67]" />
            </div>

            <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg p-4 hover:border-[#837A72] transition-colors">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pb-2 border-b border-[#EADDD0]">
                <div className="flex items-center gap-2">
                  {getEventIcon(evt.eventType)}
                  <h4 className="text-sm font-semibold text-[#1B1713]">{evt.title}</h4>
                </div>

                <div className="flex items-center gap-2 text-xs text-[#837A72] font-mono">
                  <Clock className="w-3.5 h-3.5 text-[#837A72]" />
                  <span>
                    {new Date(evt.eventTimestamp).toLocaleString(undefined, {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              </div>

              <div className="mt-2.5 space-y-2 text-xs">
                <p className="text-[#3E2B22] leading-relaxed">
                  {evt.description || `${evt.eventType} recorded.`}
                </p>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#837A72] pt-1">
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[#747E67]" />
                    <span>{evt.location || 'Facility Checkpoint'}</span>
                  </span>
                  <span>·</span>
                  <span>
                    By <strong className="text-[#1B1713] font-medium">{evt.recordedByName}</strong> (
                    {evt.recordedByOrg})
                  </span>
                  <span>·</span>
                  <span>{formatRoleLabel(evt.recordedByRole)}</span>
                </div>

                {tx && (
                  <div className="mt-3 pt-2.5 border-t border-[#EADDD0] flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-[#837A72]">On-Chain Ledger:</span>
                      <span className="font-mono text-[11px] text-[#3E2B22] truncate max-w-[140px] sm:max-w-xs">
                        {tx.txId || tx.transactionId}
                      </span>
                      {tx.status === 'CONFIRMED' ? (
                        <span className="text-[10px] font-mono text-[#1B1713] bg-[#A9D1AB] px-1.5 py-0.5 rounded font-medium">
                          Block #{tx.blockNumber}
                        </span>
                      ) : (
                        <span className="text-[10px] font-mono text-[#3E2B22] bg-[#EADDD0] px-1.5 py-0.5 rounded">
                          {tx.status}
                        </span>
                      )}
                    </div>

                    <button
                      onClick={() => onInspectTx(tx)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#747E67] hover:text-[#3E2B22] hover:underline"
                    >
                      Inspect Receipt
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
