import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { formatDate } from '../utils/dateUtils';
import { shortUuid } from '../utils/pricing';
import {
  PackagePlus,
  QrCode,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  Loader2,
  AlertTriangle,
} from 'lucide-react';

export const ReceiveStock: React.FC = () => {
  const { inventoryRows, products, receiveBatch, openQRScanner, retailer } = useApp();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialProductId = searchParams.get('productId') || products[0]?.productId || '';

  const [selectedProductId, setSelectedProductId] = useState(initialProductId);
  const [quantity, setQuantity] = useState<number>(25);
  const [location, setLocation] = useState('Dairy Chiller A1');
  const [description, setDescription] = useState(
    'Transit seals intact. Custody verified at retailer receiving bay.'
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [commitResult, setCommitResult] = useState<{
    productId: string;
    txId: string;
    blockHash: string;
    status: string;
  } | null>(null);

  useEffect(() => {
    const paramId = searchParams.get('productId');
    if (paramId) {
      setSelectedProductId(paramId);
    } else if (!selectedProductId && products.length > 0) {
      setSelectedProductId(products[0].productId);
    }
  }, [products, selectedProductId, searchParams]);

  const selectedProduct = products.find((p) => p.productId === selectedProductId);
  const selectedInventory = inventoryRows.find((r) => r.productId === selectedProductId);

  useEffect(() => {
    if (selectedInventory?.location) {
      setLocation(selectedInventory.location);
    }
  }, [selectedInventory?.location]);

  const handleQRScanFill = (resolvedProductId: string) => {
    setSelectedProductId(resolvedProductId);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProductId || quantity <= 0) return;

    setSubmitting(true);
    setError(null);
    try {
      const res = await receiveBatch(selectedProductId, Number(quantity), location, description);
      setCommitResult({
        productId: res.product.productId,
        txId: res.transaction.txId || res.transaction.transactionId,
        blockHash: res.transaction.blockHash || '—',
        status: res.transaction.status,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Stock receipt failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1B1713] tracking-tight">Receive Inbound Stock</h1>
          <p className="text-sm text-[#7E7469] mt-0.5">
            Verify product batch QR, record RECEIVED supply-chain event, and anchor transaction on
            Hyperledger Fabric.
          </p>
        </div>

        <button
          onClick={() => openQRScanner(handleQRScanFill)}
          className="flex items-center gap-2 rounded-xl border border-[#D5C6B5] bg-white px-4 py-2 text-xs font-semibold text-[#1B1713] shadow-2xs hover:bg-[#F6F2EA] transition"
        >
          <QrCode size={16} className="text-[#3E2B22]" />
          <span>Scan Batch QR (codeData)</span>
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {commitResult ? (
        <div className="rounded-3xl border border-[#CCE0C7] bg-[#EBF3EA] p-8 text-center shadow-sm space-y-4">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#4F7A38] text-white">
            <CheckCircle2 size={32} />
          </div>
          <h2 className="text-xl font-bold text-[#1B1713]">
            Custody Transfer Confirmed &amp; Committed
          </h2>
          <p className="text-xs text-[#556942] max-w-md mx-auto">
            Batch {shortUuid(commitResult.productId)} has been updated in {retailer.name} inventory
            with a RECEIVED event on Hyperledger Fabric.
          </p>

          <div className="mx-auto max-w-lg rounded-2xl border border-[#CCE0C7] bg-white p-4 text-left font-mono text-xs space-y-1.5 shadow-2xs">
            <div className="flex justify-between text-[#7E7469]">
              <span>Transaction Status:</span>
              <span className="font-bold text-[#4F7A38]">{commitResult.status}</span>
            </div>
            <div className="flex justify-between text-[#7E7469]">
              <span>Block Hash:</span>
              <span className="truncate max-w-[240px] font-bold text-[#1B1713]">
                {commitResult.blockHash}
              </span>
            </div>
            <div className="flex justify-between text-[#7E7469]">
              <span>Transaction ID:</span>
              <span className="truncate max-w-[240px] text-[#1B1713]">{commitResult.txId}</span>
            </div>
          </div>

          <div className="flex justify-center gap-3 pt-3">
            <button
              onClick={() => setCommitResult(null)}
              className="rounded-xl border border-[#D5C6B5] bg-white px-4 py-2 text-xs font-semibold text-[#1B1713] hover:bg-[#F6F2EA]"
            >
              Receive Another Batch
            </button>
            <button
              onClick={() => navigate(`/batches/${commitResult.productId}`)}
              className="flex items-center gap-1.5 rounded-xl bg-[#3E2B22] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2A1D17]"
            >
              <span>View Batch Tracking</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-[#EADDD0] bg-white p-5 shadow-2xs space-y-4">
              <div className="flex items-center gap-2 border-b border-[#F0E6D8] pb-3">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#3E2B22] text-xs font-bold text-white">
                  1
                </span>
                <h2 className="text-sm font-bold text-[#1B1713]">Select Product Batch</h2>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#7E7469] mb-1">
                  Registered Product Batch *
                </label>
                <select
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                  className="w-full rounded-xl border border-[#D5C6B5] px-3 py-2 text-xs text-[#1B1713] focus:outline-none"
                >
                  {products.map((p) => (
                    <option key={p.productId} value={p.productId}>
                      {p.name} ({shortUuid(p.productId)}) — Exp: {formatDate(p.expiryDate)}
                    </option>
                  ))}
                </select>
              </div>

              {selectedProduct && (
                <div className="rounded-xl border border-[#F0E6D8] bg-[#FAF7F2] p-3 text-xs space-y-1">
                  <p className="font-mono text-[11px] text-[#7E7469]">
                    UUID: {selectedProduct.productId}
                  </p>
                  <p className="text-[#1B1713]">
                    Mfg: <span className="font-semibold">{formatDate(selectedProduct.manufacturingDate)}</span>{' '}
                    • Exp: <span className="font-semibold">{formatDate(selectedProduct.expiryDate)}</span>
                  </p>
                  <p className="text-[#7E7469]">
                    Current Inventory: {selectedInventory?.quantity ?? 0} {selectedProduct.unit} •
                    Base Price: ₹{selectedProduct.basePrice.toFixed(2)}
                  </p>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#7E7469] mb-1">
                  Storage Location *
                </label>
                <input
                  type="text"
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full rounded-xl border border-[#D5C6B5] px-3.5 py-2 text-xs text-[#1B1713] focus:outline-none"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-[#EADDD0] bg-white p-5 shadow-2xs space-y-4">
              <div className="flex items-center gap-2 border-b border-[#F0E6D8] pb-3">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#3E2B22] text-xs font-bold text-white">
                  2
                </span>
                <h2 className="text-sm font-bold text-[#1B1713]">Quantity &amp; Event Details</h2>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#7E7469] mb-1">
                  Quantity Received *
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#D5C6B5] px-3 py-2 text-xs font-bold text-[#1B1713]"
                />
              </div>

              <div className="rounded-xl border border-[#CCE0C7] bg-[#EBF3EA]/60 p-3 text-xs space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-[#4F7A38]">
                  <ShieldCheck size={16} />
                  <span>SupplyChainEvent: RECEIVED</span>
                </div>
                <p className="text-[11px] text-[#556942]">
                  Dispatches POST /api/v1/batches/:productId/events and commits a CONFIRMED
                  BlockchainTransaction.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#7E7469] mb-1">
                  Event Description
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-xl border border-[#D5C6B5] p-2 text-xs text-[#1B1713]"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 rounded-2xl border border-[#EADDD0] bg-[#FAF7F2] p-4">
            <div className="text-xs text-[#7E7469]">
              <p className="font-semibold text-[#1B1713]">
                Target Ledger Node: peer0.org1.greenmart.internal:7051
              </p>
              <p>Cryptographic receipt endorsement will be signed with RetailerMSP credentials.</p>
            </div>

            <button
              type="submit"
              disabled={submitting || !selectedProductId}
              className="flex items-center gap-2 rounded-xl bg-[#3E2B22] px-6 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#2A1D17] transition disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Submitting to Hyperledger Fabric...</span>
                </>
              ) : (
                <>
                  <PackagePlus size={16} />
                  <span>Confirm Custody Transfer &amp; Receive Stock</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
