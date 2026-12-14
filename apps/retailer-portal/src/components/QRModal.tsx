import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import QRCode from 'qrcode';
import { Html5Qrcode } from 'html5-qrcode';
import { useApp } from '../context/AppContext';
import * as batchService from '../services/batchService';
import { BatchDetails } from '../types';
import { daysToExpiry, formatDate, isExpired } from '../utils/dateUtils';
import { formatINR, shortUuid } from '../utils/pricing';
import {
  X,
  Camera,
  CheckCircle2,
  AlertTriangle,
  Layers,
  ArrowRight,
  Printer,
  Search,
  Loader2,
} from 'lucide-react';

const QR_READER_ELEMENT_ID = 'tracechain-qr-reader';

export const QRModal: React.FC = () => {
  const { isQRScannerOpen, closeQRScanner, inventoryRows, qrScanCallback } = useApp();
  const [activeTab, setActiveTab] = useState<'scan' | 'generate'>('scan');
  const [manualCode, setManualCode] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [batchDetails, setBatchDetails] = useState<BatchDetails | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const navigate = useNavigate();

  const stopCamera = useCallback(async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
        instance.clear();
      } catch {
        // Ignore cleanup errors if stream was not started
      }
    }
    setCameraActive(false);
  }, []);

  const lookupByCodeData = useCallback(
    async (rawCodeData: string, triggerCallback: boolean) => {
      const cleanCode = rawCodeData.trim();
      if (!cleanCode) return;

      setVerifying(true);
      setVerifyError(null);
      try {
        const resolvedProductId = await batchService.resolveQr(cleanCode);
        setSelectedProductId(resolvedProductId);
        const details = await batchService.getBatch(resolvedProductId);
        setBatchDetails(details);
        if (triggerCallback && qrScanCallback) {
          qrScanCallback(resolvedProductId);
        }
      } catch (err) {
        setBatchDetails(null);
        setVerifyError(
          err instanceof Error
            ? err.message
            : `QR "${cleanCode}" could not be resolved on Hyperledger Fabric.`
        );
      } finally {
        setVerifying(false);
      }
    },
    [qrScanCallback]
  );

  // Hydrate default batch when modal opens
  useEffect(() => {
    if (isQRScannerOpen) {
      const targetId = selectedProductId || inventoryRows[0]?.productId;
      if (targetId) {
        lookupByCodeData(targetId, false);
      }
    }
  }, [isQRScannerOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeProduct = batchDetails?.product || null;
  const activeQr = batchDetails?.qrCode || null;
  const activeRow = activeProduct
    ? inventoryRows.find((r) => r.productId === activeProduct.productId) || null
    : null;
  const latestTx =
    batchDetails && batchDetails.transactions.length > 0
      ? batchDetails.transactions[batchDetails.transactions.length - 1]
      : null;

  // Generate QR code encoding ONLY codeData (which identifies only productId)
  useEffect(() => {
    const payload = activeQr?.codeData || activeProduct?.productId;
    if (payload) {
      QRCode.toDataURL(payload, {
        width: 260,
        margin: 2,
        color: {
          dark: '#1B1713',
          light: '#FFFFFF',
        },
      })
        .then((url) => setQrDataUrl(url))
        .catch(console.error);
    }
  }, [activeQr?.codeData, activeProduct?.productId]);

  // Start html5-qrcode camera scanner when activated
  useEffect(() => {
    if (!cameraActive || activeTab !== 'scan' || !isQRScannerOpen) {
      return;
    }

    let cancelled = false;
    setCameraError(null);

    const startScanner = async () => {
      try {
        const scanner = new Html5Qrcode(QR_READER_ELEMENT_ID);
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText) => {
            if (cancelled) return;
            const scannedCodeData = decodedText.trim();
            if (scannedCodeData) {
              lookupByCodeData(scannedCodeData, true);
              stopCamera();
            }
          },
          () => {
            // Ignore per-frame decode misses
          }
        );
      } catch {
        if (!cancelled) {
          setCameraError(
            'Camera access unavailable or denied in browser preview. Use instant batch lookup below.'
          );
          setCameraActive(false);
        }
      }
    };

    startScanner();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [cameraActive, activeTab, isQRScannerOpen, lookupByCodeData, stopCamera]);

  const handleManualSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (manualCode.trim()) {
      lookupByCodeData(manualCode.trim(), true);
    }
  };

  const handleClose = async () => {
    await stopCamera();
    closeQRScanner();
  };

  if (!isQRScannerOpen) return null;

  const activeDaysRemaining = activeProduct ? daysToExpiry(activeProduct.expiryDate) : 0;
  const activeExpired = activeProduct
    ? isExpired(activeProduct.expiryDate) || activeProduct.status === 'EXPIRED'
    : false;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#EADDD0] bg-[#F6F2EA] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#EADDD0] bg-white px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#3E2B22] text-white">
              <Camera size={18} />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#1B1713]">TraceChain QR Hub</h2>
              <p className="text-xs text-[#7E7469]">
                Scan codeData QR tags or generate verifiable Hyperledger Fabric product labels
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="rounded-full p-2 text-[#7E7469] hover:bg-[#F6F2EA] hover:text-[#1B1713]"
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Tab Selector */}
        <div className="flex border-b border-[#EADDD0] bg-[#ECE5DA]/50 px-6 pt-2">
          <button
            onClick={() => setActiveTab('scan')}
            className={`pb-2.5 px-4 text-xs font-semibold uppercase tracking-wider transition-colors border-b-2 ${
              activeTab === 'scan'
                ? 'border-[#6B734A] text-[#1B1713]'
                : 'border-transparent text-[#7E7469] hover:text-[#1B1713]'
            }`}
          >
            1. Scan Batch QR
          </button>
          <button
            onClick={() => {
              stopCamera();
              setActiveTab('generate');
            }}
            className={`pb-2.5 px-4 text-xs font-semibold uppercase tracking-wider transition-colors border-b-2 ${
              activeTab === 'generate'
                ? 'border-[#6B734A] text-[#1B1713]'
                : 'border-transparent text-[#7E7469] hover:text-[#1B1713]'
            }`}
          >
            2. Generate &amp; Print Label
          </button>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === 'scan' ? (
            <div className="space-y-6">
              {/* Camera Scanner Viewfinder */}
              <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-[#D2C5B4] bg-[#221C17] p-6 text-white min-h-[220px]">
                {cameraActive ? (
                  <div className="w-full space-y-3">
                    <div
                      id={QR_READER_ELEMENT_ID}
                      className="mx-auto w-full max-w-sm overflow-hidden rounded-xl bg-black"
                    />
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="rounded-xl bg-white/10 px-4 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
                      >
                        Stop Camera
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-4">
                    <div className="relative mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/20 bg-white/10">
                      <Camera size={28} className="text-[#A7B27C]" />
                      <div className="absolute inset-0 rounded-2xl border border-dashed border-[#A7B27C] animate-pulse" />
                    </div>
                    <p className="text-sm font-medium text-[#F6F2EA]">
                      Point device camera at any TraceChain batch QR code
                    </p>
                    <p className="mt-1 text-xs text-[#A39E98]">
                      Or choose a test batch below for instant QR resolution
                    </p>
                    {cameraError && (
                      <p className="mt-2 text-xs text-amber-300">{cameraError}</p>
                    )}
                    <button
                      type="button"
                      onClick={() => setCameraActive(true)}
                      className="mt-4 rounded-xl bg-[#6B734A] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#585F3B] transition-colors"
                    >
                      Activate Camera Lens
                    </button>
                  </div>
                )}
              </div>

              {/* Quick interactive test chips */}
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#7E7469]">
                  Instant Test Batches (Click to resolve QR):
                </p>
                <div className="flex flex-wrap gap-2">
                  {inventoryRows.slice(0, 5).map((row) => (
                    <button
                      key={row.productId}
                      onClick={() => lookupByCodeData(row.productId, true)}
                      className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                        selectedProductId === row.productId
                          ? 'border-[#6B734A] bg-[#6B734A] text-white shadow-xs'
                          : 'border-[#D5C6B5] bg-white text-[#1B1713] hover:bg-[#ECE5DA]'
                      }`}
                    >
                      <Layers size={13} />
                      <span className="font-mono">{shortUuid(row.productId)}</span>
                      <span className="opacity-75">({row.product.name.split(' ')[0]})</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Manual Entry */}
              <form onSubmit={handleManualSearch} className="flex gap-2">
                <div className="relative flex-1">
                  <Search size={16} className="absolute left-3.5 top-3 text-[#7E7469]" />
                  <input
                    type="text"
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                    placeholder="Or paste QR codeData / productId UUID (or first 8 chars)..."
                    className="w-full rounded-xl border border-[#D5C6B5] bg-white py-2 pl-9 pr-3 text-xs text-[#1B1713] focus:border-[#6B734A] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-[#3E2B22] px-4 py-2 text-xs font-medium text-white hover:bg-[#2A1D17]"
                >
                  Resolve QR
                </button>
              </form>

              {verifying && (
                <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#D5C6B5] bg-white p-4 text-xs text-[#7E7469]">
                  <Loader2 size={16} className="animate-spin text-[#6B734A]" />
                  <span>Resolving QR codeData on Hyperledger Fabric...</span>
                </div>
              )}

              {!verifying && verifyError && (
                <div className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-700">
                  <AlertTriangle size={16} />
                  <span>{verifyError}</span>
                </div>
              )}

              {/* Scanned Result Card */}
              {!verifying && activeProduct && (
                <div className="rounded-2xl border border-[#D5C6B5] bg-white p-4 shadow-sm">
                  <div className="flex items-start justify-between border-b border-[#F0E6D8] pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-base font-bold text-[#1B1713]">
                          {activeProduct.name}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            activeExpired
                              ? 'bg-red-100 text-red-700'
                              : activeRow?.pricingStatus === 'Critical' ||
                                activeRow?.pricingStatus === 'Near expiry'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-green-100 text-green-800'
                          }`}
                        >
                          {activeRow ? activeRow.pricingStatus : activeProduct.status}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#7E7469] font-mono">
                        ID: {shortUuid(activeProduct.productId)} • Status: {activeProduct.status}
                        {activeQr ? ` • Scans: ${activeQr.scanCount}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 rounded-lg bg-[#EBF3EA] px-2 py-1 text-xs font-semibold text-[#4F7A38]">
                      <CheckCircle2 size={14} />
                      <span>
                        {latestTx?.status || 'CONFIRMED'}
                        {batchDetails?.events.length ? ` (${batchDetails.events.length})` : ''}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 py-3 text-xs sm:grid-cols-4">
                    <div>
                      <span className="text-[#8A8177]">Expiry Date</span>
                      <p className="font-semibold text-[#1B1713]">
                        {formatDate(activeProduct.expiryDate)}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#8A8177]">Days Remaining</span>
                      <p
                        className={`font-semibold ${
                          activeDaysRemaining <= 3 ? 'text-red-600' : 'text-[#1B1713]'
                        }`}
                      >
                        {activeDaysRemaining} days left
                      </p>
                    </div>
                    <div>
                      <span className="text-[#8A8177]">Available Stock</span>
                      <p className="font-semibold text-[#1B1713]">
                        {activeRow?.quantity ?? 0} {activeProduct.unit}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#8A8177]">Current Price</span>
                      <p className="font-semibold text-[#1B1713]">
                        {formatINR(activeRow?.currentPrice ?? activeProduct.basePrice)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2 border-t border-[#F0E6D8]">
                    <button
                      onClick={() => {
                        handleClose();
                        navigate(`/batches/${activeProduct.productId}`);
                      }}
                      className="flex items-center gap-1.5 rounded-xl bg-[#3E2B22] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2A1D17]"
                    >
                      <span>View Batch Details</span>
                      <ArrowRight size={13} />
                    </button>
                    <button
                      onClick={() => {
                        handleClose();
                        navigate(`/product-history/${activeProduct.productId}`);
                      }}
                      className="flex items-center gap-1.5 rounded-xl border border-[#D5C6B5] bg-[#F6F2EA] px-3.5 py-1.5 text-xs font-medium text-[#1B1713] hover:bg-[#EADDD0]"
                    >
                      <span>Supply Chain Timeline</span>
                    </button>
                    <button
                      onClick={() => {
                        handleClose();
                        navigate(`/sales/new?productId=${activeProduct.productId}`);
                      }}
                      disabled={activeExpired || (activeRow?.quantity ?? 0) <= 0}
                      className="flex items-center gap-1.5 rounded-xl border border-[#6B734A] bg-[#6B734A]/10 px-3.5 py-1.5 text-xs font-semibold text-[#6B734A] hover:bg-[#6B734A]/20 disabled:opacity-40"
                    >
                      <span>Bill in POS</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Generate QR Tab */
            <div className="flex flex-col items-center justify-center space-y-4 text-center">
              <div className="w-full max-w-sm rounded-2xl border border-[#D5C6B5] bg-white p-6 shadow-sm">
                <div className="flex justify-between items-center mb-4">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#7E7469]">
                    Verifiable Retail Tag ({activeQr?.qrType || 'STATIC'})
                  </span>
                  <span className="rounded bg-[#EBF3EA] px-2 py-0.5 text-[10px] font-bold text-[#4F7A38]">
                    Hyperledger Fabric
                  </span>
                </div>

                {qrDataUrl ? (
                  <div className="mx-auto flex justify-center p-3 bg-white border border-[#EADDD0] rounded-xl shadow-xs">
                    <img src={qrDataUrl} alt="Product QR Code" className="h-44 w-44" />
                  </div>
                ) : (
                  <div className="h-44 w-44 bg-gray-100 flex items-center justify-center mx-auto rounded-xl">
                    Generating...
                  </div>
                )}

                <div className="mt-4 text-left space-y-0.5">
                  <p className="text-sm font-bold text-[#1B1713]">{activeProduct?.name}</p>
                  <p className="text-xs text-[#7E7469] font-mono">
                    productId: {shortUuid(activeProduct?.productId)}
                  </p>
                  <p className="text-xs text-[#7E7469]">
                    Mfg: {activeProduct ? formatDate(activeProduct.manufacturingDate) : '—'} • Exp:{' '}
                    {activeProduct ? formatDate(activeProduct.expiryDate) : '—'}
                  </p>
                  <p className="truncate font-mono text-[10px] text-[#8A8177]">
                    URL: {activeQr?.redirectUrl || `https://tracechain.app/batch/${activeProduct?.productId}`}
                  </p>
                  <p className="truncate font-mono text-[10px] text-[#8A8177]">
                    Tx: {latestTx?.txId || '—'}
                  </p>
                </div>

                <div className="mt-5 flex gap-2">
                  <button
                    onClick={() => window.print()}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#3E2B22] py-2 text-xs font-semibold text-white hover:bg-[#2A1D17]"
                  >
                    <Printer size={14} />
                    <span>Print Label</span>
                  </button>
                  <a
                    href={qrDataUrl}
                    download={`TraceChain-${shortUuid(activeProduct?.productId)}.png`}
                    className="flex items-center justify-center rounded-xl border border-[#D5C6B5] bg-[#F6F2EA] px-3 py-2 text-xs font-semibold text-[#1B1713] hover:bg-[#EADDD0]"
                  >
                    Download PNG
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
