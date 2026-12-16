import React, { useState, useRef, useEffect, useCallback } from 'react';
import jsQR from 'jsqr';
import type { PortalProduct } from '../types';
import { batchService } from '../services/batchService';
import { portalService } from '../services/portalService';
import { formatProductStatus, shortUuid } from '../utils/formatters';
import {
  X,
  ScanLine,
  Upload,
  Camera,
  Search,
  CheckCircle2,
  AlertCircle,
  QrCode,
  ArrowRight,
  Package,
  Thermometer,
} from 'lucide-react';

interface QRScannerModalProps {
  products: PortalProduct[];
  onClose: () => void;
  onInspectProduct: (product: PortalProduct) => void;
  onOpenQR: (product: PortalProduct) => void;
  onSelectProductId?: (product: PortalProduct) => void;
}

export const QRScannerModal: React.FC<QRScannerModalProps> = ({
  products,
  onClose,
  onInspectProduct,
  onOpenQR,
  onSelectProductId,
}) => {
  const [scanMode, setScanMode] = useState<'upload' | 'camera' | 'manual'>('upload');
  const [manualInput, setManualInput] = useState('');
  const [rawDecoded, setRawDecoded] = useState<string | null>(null);
  const [matchedProduct, setMatchedProduct] = useState<PortalProduct | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const resolveProductFromPayload = useCallback(
    async (payloadText: string) => {
      const cleaned = payloadText.trim();
      setRawDecoded(cleaned);
      setScanError(null);

      try {
        const resolvedProductId = await batchService.resolveQr(cleaned);
        const batchData = await batchService.getBatch(resolvedProductId);
        const portalProduct =
          portalService.getProductById(resolvedProductId) ||
          products.find((p) => p.productId === resolvedProductId) ||
          (batchData.product as PortalProduct);

        setMatchedProduct(portalProduct);
      } catch (err) {
        setMatchedProduct(null);
        setScanError(
          err instanceof Error
            ? err.message
            : `QR payload decoded (${cleaned}), but no matching batch was found.`
        );
      }
    },
    [products]
  );

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const startCamera = async () => {
    setScanError(null);
    setMatchedProduct(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setScanError(
        'Camera access is not supported in this browser context. Use QR Image Upload or Manual ID lookup.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);

      const tick = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(imgData.data, imgData.width, imgData.height);
            if (code && code.data) {
              stopCamera();
              void resolveProductFromPayload(code.data);
              return;
            }
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      setScanError(
        'Camera permission denied or unavailable in embedded preview. Upload a downloaded QR PNG image or paste the ID below.'
      );
      stopCamera();
    }
  };

  const handleModeChange = (mode: 'upload' | 'camera' | 'manual') => {
    setScanError(null);
    if (mode !== 'camera') {
      stopCamera();
    }
    setScanMode(mode);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanError(null);
    setMatchedProduct(null);

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setScanError('Unable to initialize image decoder.');
          return;
        }
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (decoded && decoded.data) {
          void resolveProductFromPayload(decoded.data);
        } else {
          setScanError(
            'No valid QR code matrix detected in that image. Download a TraceChain QR PNG and try again.'
          );
        }
      };
      img.onerror = () => setScanError('Failed to load selected image file.');
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleManualLookup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    void resolveProductFromPayload(manualInput);
  };

  const latestTempLog = matchedProduct?.telemetryLogs?.find(
    (t) => typeof t.temperatureCelsius === 'number'
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1713]/60 backdrop-blur-xs p-4">
      <div className="bg-[#FFFFFF] rounded-xl shadow-2xl border border-[#DDD4C8] max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EADDD0] bg-[#F6F2EA]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-[#3E2B22] text-[#F6F2EA]">
              <ScanLine className="w-4 h-4 text-[#A9D1AB]" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#1B1713]">
                Batch QR Scanner & Verification (FR3)
              </h3>
              <p className="text-xs text-[#837A72]">
                Decode TraceChain QR matrix images, scan via camera, or look up batch identifiers
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="p-1.5 text-[#837A72] hover:text-[#1B1713] hover:bg-[#EADDD0] rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="flex border-b border-[#EADDD0] px-6 pt-3 gap-4 bg-[#FFFFFF] text-xs font-medium">
          <button
            onClick={() => handleModeChange('upload')}
            className={`pb-2.5 border-b-2 transition-colors flex items-center gap-1.5 ${
              scanMode === 'upload'
                ? 'border-[#747E67] text-[#1B1713] font-semibold'
                : 'border-transparent text-[#837A72] hover:text-[#1B1713]'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            Upload QR Image
          </button>
          <button
            onClick={() => handleModeChange('camera')}
            className={`pb-2.5 border-b-2 transition-colors flex items-center gap-1.5 ${
              scanMode === 'camera'
                ? 'border-[#747E67] text-[#1B1713] font-semibold'
                : 'border-transparent text-[#837A72] hover:text-[#1B1713]'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            Live Camera
          </button>
          <button
            onClick={() => handleModeChange('manual')}
            className={`pb-2.5 border-b-2 transition-colors flex items-center gap-1.5 ${
              scanMode === 'manual'
                ? 'border-[#747E67] text-[#1B1713] font-semibold'
                : 'border-transparent text-[#837A72] hover:text-[#1B1713]'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            ID / URL Lookup
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4 text-xs bg-[#FFFFFF]">
          {scanMode === 'upload' && (
            <div className="space-y-3">
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-[#DDD4C8] hover:border-[#747E67] bg-[#F6F2EA]/60 rounded-xl p-8 text-center cursor-pointer transition-colors"
              >
                <QrCode className="w-8 h-8 text-[#747E67] mx-auto mb-2" />
                <p className="font-semibold text-[#1B1713]">
                  Select a QR Code PNG / Image File to Decode
                </p>
                <p className="text-[#837A72] text-[11px] mt-1">
                  Compatible with PNG labels downloaded from any TraceChain product QR modal
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <span className="inline-block mt-3 px-3.5 py-1.5 rounded-lg bg-[#747E67] text-[#FFFFFF] font-semibold text-xs">
                  Choose QR Image
                </span>
              </div>
            </div>
          )}

          {scanMode === 'camera' && (
            <div className="space-y-3">
              <div className="relative bg-[#1B1713] rounded-xl overflow-hidden aspect-video flex items-center justify-center border border-[#DDD4C8]">
                <video ref={videoRef} className="w-full h-full object-cover" muted playsInline />
                <canvas ref={canvasRef} className="hidden" />
                {!cameraActive && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-[#F6F2EA] p-4 text-center">
                    <Camera className="w-8 h-8 text-[#A9D1AB] mb-2" />
                    <p className="text-xs font-medium mb-3">
                      Point device camera at a printed TraceChain QR code label
                    </p>
                    <button
                      onClick={startCamera}
                      className="px-4 py-2 rounded-lg bg-[#747E67] hover:bg-[#5E6752] text-[#FFFFFF] font-semibold text-xs"
                    >
                      Activate Camera Scanner
                    </button>
                  </div>
                )}
                {cameraActive && (
                  <button
                    onClick={stopCamera}
                    className="absolute bottom-3 right-3 px-3 py-1.5 rounded-lg bg-[#3E2B22] text-[#F6F2EA] text-[11px] font-semibold"
                  >
                    Stop Camera
                  </button>
                )}
              </div>
            </div>
          )}

          {scanMode === 'manual' && (
            <div className="space-y-3">
              <form onSubmit={handleManualLookup} className="space-y-2">
                <label className="block font-medium text-[#1B1713]">
                  Enter Product UUID, 8-Char Short ID, Batch Number, SKU, or QR Redirect URL
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={manualInput}
                    onChange={(e) => setManualInput(e.target.value)}
                    placeholder="e.g. https://tracechain.app/batch/... or 22222222"
                    className="flex-1 px-3 py-2 border border-[#DDD4C8] rounded-lg bg-[#F6F2EA]/40 font-mono text-[#1B1713]"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 bg-[#747E67] hover:bg-[#5E6752] text-[#FFFFFF] font-semibold rounded-lg"
                  >
                    Identify
                  </button>
                </div>
              </form>

              {products.length > 0 && (
                <div className="pt-2">
                  <p className="text-[11px] text-[#837A72] mb-2">Quick-select registered batches:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {products.slice(0, 6).map((p) => (
                      <button
                        key={p.productId}
                        type="button"
                        onClick={() => {
                          const targetUrl = p.redirectUrl || p.productId;
                          setManualInput(targetUrl);
                          void resolveProductFromPayload(targetUrl);
                        }}
                        className="px-2.5 py-1 rounded-md bg-[#F6F2EA] hover:bg-[#EADDD0] border border-[#DDD4C8] font-mono text-[11px] text-[#3E2B22]"
                      >
                        {shortUuid(p.productId)} · {p.manufacturingDetails.batchNumber}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Error Notice */}
          {scanError && (
            <div className="p-3 bg-[#EADDD0] border border-[#837A72] rounded-lg flex items-start gap-2 text-[#3E2B22]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{scanError}</span>
            </div>
          )}

          {/* Matched Batch Result */}
          {matchedProduct && (
            <div className="p-4 bg-[#F6F2EA] border border-[#747E67] rounded-xl space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1.5 text-[#747E67] font-semibold text-[11px]">
                    <CheckCircle2 className="w-4 h-4" />
                    Cryptographic Batch Identity Confirmed
                  </div>
                  <h4 className="text-sm font-bold text-[#1B1713] mt-1">{matchedProduct.name}</h4>
                  <p className="text-[11px] text-[#837A72] font-mono">
                    {shortUuid(matchedProduct.productId)} · Batch #
                    {matchedProduct.manufacturingDetails?.batchNumber || 'N/A'}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-md bg-[#A9D1AB] text-[#1B1713] font-semibold text-[11px] capitalize shrink-0">
                  {formatProductStatus(matchedProduct.status)}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#FFFFFF] p-3 rounded-lg border border-[#DDD4C8]">
                <div>
                  <span className="text-[10px] text-[#837A72] block">Available Stock</span>
                  <span className="font-mono font-bold text-[#1B1713] tabular-nums">
                    {matchedProduct.currentQuantity}/{matchedProduct.quantityOriginal}{' '}
                    {matchedProduct.unit}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-[#837A72] block">Current Holder</span>
                  <span className="font-medium text-[#1B1713] truncate block">
                    {matchedProduct.currentHolderOrg || 'Certified Organization'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-[#837A72] block">Expiry Date</span>
                  <span className="font-mono text-[#1B1713]">
                    {matchedProduct.expiryDate || 'N/A'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-[#837A72] block">Latest Temp</span>
                  <span className="font-mono text-[#747E67] flex items-center gap-1">
                    <Thermometer className="w-3 h-3" />
                    {latestTempLog
                      ? `${latestTempLog.temperatureCelsius}°C`
                      : matchedProduct.manufacturingDetails?.ambientTemperature || 'N/A'}
                  </span>
                </div>
              </div>

              {rawDecoded && (
                <div className="text-[10px] text-[#837A72] font-mono bg-[#FFFFFF] px-2.5 py-1.5 rounded border border-[#EADDD0] truncate">
                  Decoded: {rawDecoded}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  onClick={() => onOpenQR(matchedProduct)}
                  className="px-3 py-1.5 rounded-lg bg-[#EADDD0] hover:bg-[#DDD4C8] text-[#1B1713] font-medium flex items-center gap-1.5"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  View QR Label
                </button>
                {onSelectProductId && (
                  <button
                    onClick={() => {
                      stopCamera();
                      onSelectProductId(matchedProduct);
                      onClose();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#3E2B22] hover:bg-[#1B1713] text-[#F6F2EA] font-semibold flex items-center gap-1.5"
                  >
                    <Package className="w-3.5 h-3.5 text-[#A9D1AB]" />
                    Use in POS Checkout
                  </button>
                )}
                <button
                  onClick={() => {
                    stopCamera();
                    onInspectProduct(matchedProduct);
                    onClose();
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-[#747E67] hover:bg-[#5E6752] text-[#FFFFFF] font-semibold flex items-center gap-1.5"
                >
                  <span>Full Lifecycle & Telemetry</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
