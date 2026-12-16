import React, { useState } from 'react';
import type { PortalEvent, PortalProduct, PortalTransaction } from '../types';
import { EventTimeline } from '../components/EventTimeline';
import { shortUuid } from '../utils/formatters';
import { Search, Filter, History, Download } from 'lucide-react';

interface EventsViewProps {
  events: PortalEvent[];
  transactions: PortalTransaction[];
  products: PortalProduct[];
  onInspectTx: (tx: PortalTransaction) => void;
  onOpenProductDetails: (product: PortalProduct) => void;
}

export const EventsView: React.FC<EventsViewProps> = ({
  events,
  transactions,
  products,
  onInspectTx,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<string>('all');

  const filteredEvents = events.filter((e) => {
    const q = searchTerm.toLowerCase();
    const matchesProduct = selectedProductId === 'all' || e.productId === selectedProductId;
    const matchesSearch =
      e.title.toLowerCase().includes(q) ||
      (e.description || '').toLowerCase().includes(q) ||
      (e.location || '').toLowerCase().includes(q) ||
      e.recordedByName.toLowerCase().includes(q) ||
      e.txHash.toLowerCase().includes(q);
    return matchesProduct && matchesSearch;
  });

  const handleExportJSON = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(events, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `tracechain-events-audit-${Date.now()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#DDD4C8]">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#1B1713] flex items-center gap-2">
            <History className="w-5 h-5 text-[#747E67]" />
            Supply Chain Event Audit Trail (FR-17)
          </h1>
          <p className="text-xs text-[#837A72] mt-0.5">
            Cryptographically anchored non-repudiation ledger of all product handovers and custody events
          </p>
        </div>

        <button
          onClick={handleExportJSON}
          disabled={events.length === 0}
          className="flex items-center gap-1.5 py-2 px-3 text-xs font-medium text-[#1B1713] bg-[#EADDD0] hover:bg-[#DDD4C8] border border-[#DDD4C8] rounded-lg transition-colors disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5 text-[#747E67]" />
          Export Audit Trail JSON
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-[#FFFFFF] px-4 py-3 rounded-lg border border-[#DDD4C8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-[#837A72] absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search events by keywords, operator, or location..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 text-xs border border-[#DDD4C8] rounded-md bg-[#F6F2EA]/40 text-[#1B1713] focus:outline-hidden focus:ring-1 focus:ring-[#747E67]"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-[#837A72]" />
          <select
            value={selectedProductId}
            onChange={(e) => setSelectedProductId(e.target.value)}
            className="text-xs border border-[#DDD4C8] rounded-md px-2.5 py-1.5 bg-[#FFFFFF] text-[#1B1713] focus:outline-hidden"
          >
            <option value="all">All Products ({events.length} events)</option>
            {products.map((p) => (
              <option key={p.productId} value={p.productId}>
                {p.name} ({shortUuid(p.productId)})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Chronological Timeline */}
      <div className="bg-[#FFFFFF] p-6 rounded-lg border border-[#DDD4C8]">
        <EventTimeline
          events={filteredEvents}
          transactions={transactions}
          onInspectTx={onInspectTx}
        />
      </div>
    </div>
  );
};
