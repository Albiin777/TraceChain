import React, { useState } from 'react';
import type { PortalProduct, PortalTransaction } from '../types';
import { SMART_CONTRACT_ADDRESS } from '../services/crypto';
import { formatEventTypeLabel, shortUuid } from '../utils/formatters';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  Search,
  Filter,
  Layers,
  ArrowUpRight,
} from 'lucide-react';

interface LedgerViewProps {
  transactions: PortalTransaction[];
  products: PortalProduct[];
  onInspectTx: (tx: PortalTransaction) => void;
  onOpenProductDetails: (product: PortalProduct) => void;
}

export const LedgerView: React.FC<LedgerViewProps> = ({
  transactions,
  products,
  onInspectTx,
  onOpenProductDetails,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const filteredTx = transactions.filter((tx) => {
    const q = searchTerm.toLowerCase();
    const txHash = (tx.txId || tx.transactionId).toLowerCase();
    const matchesSearch =
      txHash.includes(q) ||
      tx.productId.toLowerCase().includes(q) ||
      tx.eventType.toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'all' || tx.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const confirmedCount = transactions.filter((t) => t.status === 'CONFIRMED').length;
  const pendingCount = transactions.filter((t) => t.status === 'PENDING').length;
  const totalGasUsed = transactions.reduce(
    (acc, t) => acc + (t.status === 'CONFIRMED' ? t.gasUsed : 0),
    0
  );

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#DDD4C8]">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#1B1713] flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#747E67]" />
            Blockchain Transaction Ledger (FR-18)
          </h1>
          <p className="text-xs text-[#837A72] mt-0.5">
            Immutable Smart Contract State & Cryptographic Verification Node (Hyperledger Fabric)
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="text-[#837A72]">Smart Contract:</span>
          <span className="font-mono text-[#3E2B22] font-medium">
            {SMART_CONTRACT_ADDRESS.slice(0, 10)}...{SMART_CONTRACT_ADDRESS.slice(-8)}
          </span>
        </div>
      </div>

      {/* Unified Summary Strip */}
      <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[#EADDD0]">
        <div className="px-4 py-3.5">
          <div className="text-[11px] font-medium text-[#837A72]">Total Transactions</div>
          <div className="text-2xl font-bold text-[#1B1713] font-mono tabular-nums mt-1">
            {transactions.length}
          </div>
          <div className="text-[11px] text-[#837A72] mt-0.5">Logged on ledger</div>
        </div>

        <div className="px-4 py-3.5">
          <div className="text-[11px] font-medium text-[#837A72]">Confirmed On-Chain</div>
          <div className="text-2xl font-bold text-[#747E67] font-mono tabular-nums mt-1">
            {confirmedCount}
          </div>
          <div className="text-[11px] text-[#837A72] mt-0.5">Permanent consensus</div>
        </div>

        <div className="px-4 py-3.5">
          <div className="text-[11px] font-medium text-[#837A72]">Pending Mining</div>
          <div className="text-2xl font-bold text-[#3E2B22] font-mono tabular-nums mt-1">
            {pendingCount}
          </div>
          <div className="text-[11px] text-[#837A72] mt-0.5">Mempool queue</div>
        </div>

        <div className="px-4 py-3.5">
          <div className="text-[11px] font-medium text-[#837A72]">Cumulative Gas</div>
          <div className="text-2xl font-bold text-[#837A72] font-mono tabular-nums mt-1">
            {totalGasUsed.toLocaleString()}
          </div>
          <div className="text-[11px] text-[#837A72] mt-0.5">Computational units</div>
        </div>
      </div>

      {/* Filter and Ledger Table */}
      <div className="bg-[#FFFFFF] rounded-lg border border-[#DDD4C8] overflow-hidden">
        <div className="p-4 border-b border-[#EADDD0] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#F6F2EA]">
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-[#837A72] absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Filter by TX hash, product ID, or event type..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-[#DDD4C8] rounded-lg bg-[#FFFFFF] text-[#1B1713] focus:outline-hidden focus:ring-1 focus:ring-[#747E67]"
            />
          </div>

          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-[#837A72]" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="text-xs border border-[#DDD4C8] rounded-lg px-2.5 py-1.5 bg-[#FFFFFF] text-[#1B1713] focus:outline-hidden"
            >
              <option value="all">All Statuses</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="PENDING">Pending</option>
              <option value="FAILED">Failed</option>
            </select>
          </div>
        </div>

        {filteredTx.length === 0 ? (
          <div className="p-12 text-center text-xs text-[#837A72]">
            No blockchain transactions match current search criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F6F2EA] text-[#3E2B22] border-b border-[#DDD4C8]">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Transaction Hash</th>
                  <th className="py-2.5 px-4 font-semibold">Block / Time</th>
                  <th className="py-2.5 px-4 font-semibold">Event Method</th>
                  <th className="py-2.5 px-4 font-semibold">Product Link</th>
                  <th className="py-2.5 px-4 font-semibold">Status</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EADDD0]">
                {filteredTx.map((tx) => {
                  const product = products.find((p) => p.productId === tx.productId);
                  const txIdentifier = tx.txId || tx.transactionId;

                  return (
                    <tr key={tx.transactionId} className="hover:bg-[#F6F2EA]/60 transition-colors">
                      <td className="py-3 px-4 font-mono">
                        <button
                          onClick={() => onInspectTx(tx)}
                          className="text-[#747E67] hover:underline font-semibold block truncate max-w-[180px] sm:max-w-xs text-left"
                        >
                          {txIdentifier}
                        </button>
                        <span className="text-[10px] text-[#837A72]">
                          Gas: {tx.gasUsed.toLocaleString()} units
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums">
                        <div className="text-[#1B1713]">
                          {tx.blockNumber > 0 ? `#${tx.blockNumber}` : 'Pending Mining'}
                        </div>
                        <div className="text-[11px] text-[#837A72]">
                          {new Date(tx.recordedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-mono text-[#3E2B22] text-[11px] font-medium uppercase">
                          {formatEventTypeLabel(tx.eventType)}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px]">
                        {product ? (
                          <button
                            onClick={() => onOpenProductDetails(product)}
                            className="text-[#1B1713] hover:text-[#747E67] font-semibold text-left block"
                          >
                            {product.name}
                            <span className="block text-[#837A72] font-normal">{shortUuid(product.productId)}</span>
                          </button>
                        ) : (
                          <span className="text-[#837A72]">{shortUuid(tx.productId)}</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {tx.status === 'CONFIRMED' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-medium bg-[#A9D1AB] text-[#1B1713]">
                            <CheckCircle2 className="w-3 h-3 text-[#3E2B22]" />
                            Confirmed ({tx.confirmations})
                          </span>
                        ) : tx.status === 'PENDING' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-medium bg-[#EADDD0] text-[#3E2B22]">
                            <Clock className="w-3 h-3 text-[#3E2B22]" />
                            Pending
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-medium bg-[#3E2B22] text-[#F6F2EA]">
                            <AlertTriangle className="w-3 h-3 text-[#F6F2EA]" />
                            Failed
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => onInspectTx(tx)}
                          className="inline-flex items-center gap-1 py-1 px-2.5 text-xs text-[#1B1713] bg-[#EADDD0] hover:bg-[#DDD4C8] rounded-md transition-colors"
                        >
                          View
                          <ArrowUpRight className="w-3 h-3 text-[#747E67]" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
