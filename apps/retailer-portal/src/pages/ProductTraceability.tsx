import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { BlockchainTransaction, EventTypeName } from '../types';
import { shortUuid } from '../utils/pricing';
import {
  ArrowLeft,
  ShieldCheck,
  CheckCircle2,
  Clock,
  QrCode,
  UserCheck,
  MapPin,
  Thermometer,
  FileCheck,
  X,
} from 'lucide-react';

export const ProductTraceability: React.FC = () => {
  const { productId } = useParams<{ productId: string }>();
  const {
    products,
    events,
    transactions,
    fabricInfo,
    getUserName,
    openQRScanner,
  } = useApp();
  const navigate = useNavigate();

  const [selectedTxModal, setSelectedTxModal] = useState<BlockchainTransaction | null>(null);

  const normalizedId = (productId || '').toLowerCase();
  const product =
    products.find(
      (p) =>
        p.productId.toLowerCase() === normalizedId ||
        shortUuid(p.productId).toLowerCase() === normalizedId
    ) || products[0];

  if (!product) {
    return (
      <div className="p-8 text-center max-w-xl mx-auto text-xs text-[#7E7469]">
        Loading supply-chain provenance...
      </div>
    );
  }

  const productEvents = events
    .filter((e) => e.productId === product.productId)
    .sort((a, b) => new Date(a.eventTimestamp).getTime() - new Date(b.eventTimestamp).getTime());

  const findTxForEvent = (eventId: string): BlockchainTransaction | undefined =>
    transactions.find((t) => t.eventId === eventId) ||
    transactions.find((t) => t.productId === product.productId);

  const getStageBadge = (type: EventTypeName) => {
    switch (type) {
      case 'MANUFACTURED':
        return { label: '1. Manufactured', color: 'bg-blue-100 text-blue-800' };
      case 'PACKAGED':
        return { label: '2. Packaged', color: 'bg-purple-100 text-purple-800' };
      case 'SHIPPED':
        return { label: '3. Shipped', color: 'bg-amber-100 text-amber-800' };
      case 'RECEIVED':
        return { label: '4. Retailer Received', color: 'bg-[#EBF3EA] text-[#4F7A38]' };
      case 'DELIVERED':
        return { label: 'Delivered', color: 'bg-emerald-100 text-emerald-800' };
      case 'UPDATED':
        return { label: 'Storage Telemetry', color: 'bg-teal-100 text-teal-800' };
      case 'OWNERSHIP_TRANSFER':
        return { label: 'Custody Transfer', color: 'bg-indigo-100 text-indigo-800' };
      case 'SOLD':
        return { label: 'Consumer Sale', color: 'bg-stone-200 text-stone-900' };
      case 'EXPIRED':
        return { label: 'Expired', color: 'bg-red-100 text-red-800' };
      case 'WASTED':
        return { label: 'Wasted / Disposed', color: 'bg-red-100 text-red-800' };
      case 'RECALLED':
        return { label: 'Recalled', color: 'bg-red-200 text-red-900' };
      default:
        return { label: type, color: 'bg-gray-100 text-gray-800' };
    }
  };

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-5xl mx-auto">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/inventory')}
            className="rounded-xl border border-[#D5C6B5] bg-white p-2 text-[#3E2B22] hover:bg-[#F6F2EA] transition"
            aria-label="Back"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-[#1B1713] tracking-tight">
                Supply-Chain Provenance
              </h1>
              <span className="rounded-full bg-[#EBF3EA] px-2.5 py-0.5 text-xs font-bold text-[#4F7A38]">
                Hyperledger Fabric Ledger
              </span>
            </div>
            <p className="text-xs text-[#7E7469] mt-0.5">
              {product.name} ({product.sku}) • Batch #{shortUuid(product.productId)}
            </p>
          </div>
        </div>

        <button
          onClick={() =>
            openQRScanner((scannedProductId) => {
              navigate(`/product-history/${scannedProductId}`);
            })
          }
          className="flex items-center gap-2 rounded-xl bg-[#3E2B22] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2A1D17]"
        >
          <QrCode size={16} />
          <span>Scan Any Batch QR</span>
        </button>
      </div>

      {/* Product Batch Switcher */}
      {products.length > 0 && (
        <div className="rounded-2xl border border-[#EADDD0] bg-white p-4 shadow-2xs flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-[#7E7469] mr-2">Select Product Batch:</span>
          {products.map((p) => (
            <button
              key={p.productId}
              onClick={() => navigate(`/product-history/${p.productId}`)}
              className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                p.productId === product.productId
                  ? 'bg-[#6B734A] text-white shadow-xs'
                  : 'border border-[#D5C6B5] bg-white text-[#1B1713] hover:bg-[#F6F2EA]'
              }`}
              title={p.productId}
            >
              {p.name} (#{shortUuid(p.productId)})
            </button>
          ))}
        </div>
      )}

      {/* Chronological Timeline */}
      <div className="rounded-3xl border border-[#EADDD0] bg-white p-6 md:p-8 shadow-2xs space-y-8">
        <div className="flex items-center justify-between border-b border-[#F0E6D8] pb-4">
          <div className="flex items-center gap-2">
            <ShieldCheck size={20} className="text-[#6B734A]" />
            <h2 className="text-base font-bold text-[#1B1713]">
              Chronological Audit Ledger ({productEvents.length} immutable events)
            </h2>
          </div>
          <span className="text-xs text-[#7E7469]">Hyperledger Fabric Consensus Verified</span>
        </div>

        {productEvents.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#7E7469]">
            No verified ledger events found for this product batch.
          </div>
        ) : (
          <div className="relative pl-6 md:pl-8 border-l-2 border-[#EADDD0] space-y-8 ml-3">
            {productEvents.map((evt) => {
              const badge = getStageBadge(evt.eventType);
              const tx = findTxForEvent(evt.eventId);

              return (
                <div key={evt.eventId} className="relative group">
                  <div className="absolute -left-[31px] md:-left-[39px] top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#6B734A] text-white ring-4 ring-white shadow-xs">
                    <CheckCircle2 size={14} />
                  </div>

                  <div className="rounded-2xl border border-[#EADDD0] bg-[#FAF7F2] p-5 hover:border-[#6B734A] transition shadow-2xs space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badge.color}`}
                        >
                          {badge.label}
                        </span>
                        <span className="font-mono text-xs font-semibold text-[#1B1713]">
                          Batch #{shortUuid(evt.productId)}
                        </span>
                      </div>
                      <span className="text-xs text-[#7E7469] flex items-center gap-1">
                        <Clock size={13} />
                        <span>{new Date(evt.eventTimestamp).toLocaleString()}</span>
                      </span>
                    </div>

                    <p className="text-xs text-[#1B1713] leading-relaxed font-medium">
                      {evt.description || `${evt.eventType} recorded for ${product.name}`}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#7E7469] pt-2 border-t border-[#EADDD0]">
                      <div className="flex items-center gap-1.5 truncate">
                        <UserCheck size={13} className="text-[#3E2B22] shrink-0" />
                        <span className="truncate">{getUserName(evt.userId)}</span>
                      </div>
                      {evt.temperature !== undefined && (
                        <div className="flex items-center gap-1.5 truncate">
                          <Thermometer size={13} className="text-[#6B734A] shrink-0" />
                          <span>
                            {evt.temperature}°C
                            {evt.humidity !== undefined ? ` • ${evt.humidity}% RH` : ''}
                          </span>
                        </div>
                      )}
                      {evt.location && (
                        <div className="flex items-center gap-1.5 truncate col-span-2">
                          <MapPin size={13} className="text-[#6B734A] shrink-0" />
                          <span className="truncate">{evt.location}</span>
                        </div>
                      )}
                    </div>

                    {tx && (
                      <div className="flex items-center justify-between pt-2 border-t border-dashed border-[#D5C6B5] text-[11px] font-mono text-[#7E7469]">
                        <span className="truncate max-w-[320px]">
                          Tx: {tx.txId || tx.transactionId}
                        </span>
                        <button
                          onClick={() => setSelectedTxModal(tx)}
                          className="flex items-center gap-1 text-[#4F7A38] font-bold hover:underline shrink-0"
                        >
                          <FileCheck size={13} />
                          <span>Verify Proof</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Transaction Proof Verification Modal */}
      {selectedTxModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl border border-[#CCE0C7] bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#F0E6D8] pb-3">
              <div className="flex items-center gap-2 text-[#4F7A38]">
                <ShieldCheck size={20} />
                <h2 className="text-base font-bold text-[#1B1713]">
                  Hyperledger Fabric Ledger Proof
                </h2>
              </div>
              <button
                onClick={() => setSelectedTxModal(null)}
                className="rounded-full p-1 text-[#8A8177] hover:bg-[#F6F2EA]"
              >
                <X size={18} />
              </button>
            </div>

            <div className="rounded-2xl bg-[#EBF3EA] p-4 text-xs font-mono space-y-2 border border-[#CCE0C7]">
              <div className="flex justify-between">
                <span className="text-[#556942]">Commit Status:</span>
                <span className="font-bold text-[#4F7A38]">{selectedTxModal.status}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#556942]">Channel ID:</span>
                <span className="text-[#1B1713]">
                  {fabricInfo?.channel || 'foodtrace-consortium'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#556942]">Smart Contract ID:</span>
                <span className="text-[#1B1713]">
                  {selectedTxModal.smartContractId || fabricInfo?.chaincode || 'tracechain-cc'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#556942]">Recorded At:</span>
                <span className="text-[#1B1713]">
                  {new Date(selectedTxModal.recordedAt).toLocaleString()}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[#556942]">Transaction ID:</span>
                <span className="text-[11px] text-[#1B1713] break-all">
                  {selectedTxModal.txId || selectedTxModal.transactionId}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[#556942]">Block Hash:</span>
                <span className="text-[11px] text-[#1B1713] break-all">
                  {selectedTxModal.blockHash || '—'}
                </span>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setSelectedTxModal(null)}
                className="rounded-xl bg-[#3E2B22] px-5 py-2 text-xs font-semibold text-white"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
