import React, { useEffect, useState } from 'react';
import type { PortalProduct } from '../types';
import {
  buildBatchRedirectUrl,
  downloadDataUrlAsPng,
  generateQrDataUrl,
} from '../utils/qr';
import { shortUuid } from '../utils/formatters';
import { X, Download, Printer, ScanLine, CheckCircle2, Copy, Check } from 'lucide-react';

interface QRCodeModalProps {
  product: PortalProduct;
  onClose: () => void;
  onSelectProduct?: (productId: string) => void;
}

export const QRCodeModal: React.FC<QRCodeModalProps> = ({ product, onClose }) => {
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState<'qr' | 'verify'>('qr');
  const [qrUrl, setQrUrl] = useState<string>(product.qrCodeDataUrl || '');

  const redirectUrl = product.redirectUrl || buildBatchRedirectUrl(product.productId);

  useEffect(() => {
    let active = true;
    if (!product.qrCodeDataUrl) {
      generateQrDataUrl(redirectUrl).then((dataUrl) => {
        if (active) setQrUrl(dataUrl);
      });
    } else {
      setQrUrl(product.qrCodeDataUrl);
    }
    return () => {
      active = false;
    };
  }, [product.qrCodeDataUrl, redirectUrl]);

  const handleCopyId = () => {
    navigator.clipboard.writeText(product.productId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    if (!qrUrl) return;
    downloadDataUrlAsPng(qrUrl, `${shortUuid(product.productId)}-tracechain-qr.png`);
  };

  const handlePrint = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>TraceChain QR Label - ${shortUuid(product.productId)}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 24px; text-align: center; background-color: #F6F2EA; }
            .label-card { border: 2px dashed #3E2B22; background: #FFFFFF; padding: 20px; display: inline-block; border-radius: 8px; max-width: 320px; }
            h2 { margin: 8px 0 4px; font-size: 18px; color: #1B1713; }
            .id { font-family: monospace; font-size: 14px; font-weight: bold; color: #747E67; }
            .meta { font-size: 11px; color: #837A72; margin-top: 6px; }
            img { width: 220px; height: 220px; margin: 12px 0; }
          </style>
        </head>
        <body>
          <div class="label-card">
            <div style="font-size: 10px; letter-spacing: 1px; color: #837A72;">TRACECHAIN VERIFIED BATCH</div>
            <h2>${product.name}</h2>
            <div class="id">ID: ${shortUuid(product.productId)}</div>
            <img src="${qrUrl}" alt="${product.productId}" />
            <div class="meta">Expiry: ${product.expiryDate} · Mfg: ${product.manufacturingDate}</div>
            <div class="meta">Facility: ${product.manufacturingDetails?.facilityName || product.currentHolderOrg}</div>
          </div>
          <script>
            window.onload = function() { window.print(); window.close(); }
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1713]/60 backdrop-blur-xs p-4">
      <div className="bg-[#FFFFFF] rounded-xl shadow-2xl border border-[#DDD4C8] max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EADDD0] bg-[#F6F2EA]">
          <div>
            <h3 className="text-base font-semibold text-[#1B1713]">Product QR Code & Identifier</h3>
            <p className="text-xs text-[#837A72] font-mono mt-0.5">
              ID: {shortUuid(product.productId)} · Exp: {product.expiryDate}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[#837A72] hover:text-[#1B1713] hover:bg-[#EADDD0] rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-[#EADDD0] px-6 pt-3 gap-4 bg-[#FFFFFF]">
          <button
            onClick={() => setTab('qr')}
            className={`pb-2 text-xs font-semibold border-b-2 transition-colors ${
              tab === 'qr'
                ? 'border-[#747E67] text-[#1B1713]'
                : 'border-transparent text-[#837A72] hover:text-[#1B1713]'
            }`}
          >
            Digital QR Code
          </button>
          <button
            onClick={() => setTab('verify')}
            className={`pb-2 text-xs font-semibold border-b-2 transition-colors ${
              tab === 'verify'
                ? 'border-[#747E67] text-[#1B1713]'
                : 'border-transparent text-[#837A72] hover:text-[#1B1713]'
            }`}
          >
            Security & Resolution Specs
          </button>
        </div>

        <div className="p-6 bg-[#FFFFFF]">
          {tab === 'qr' ? (
            <div className="flex flex-col items-center text-center">
              <div className="p-3 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg">
                {qrUrl ? (
                  <img
                    src={qrUrl}
                    alt={product.productId}
                    className="w-56 h-56 object-contain"
                  />
                ) : (
                  <div className="w-56 h-56 flex items-center justify-center text-[#837A72] text-xs">
                    Generating QR Code...
                  </div>
                )}
              </div>

              <div className="mt-4 flex items-center gap-2">
                <span
                  className="text-xs font-mono font-semibold text-[#1B1713] px-2.5 py-1 bg-[#EADDD0] rounded-md"
                  title={product.productId}
                >
                  {shortUuid(product.productId)}
                </span>
                <span className="text-[11px] font-mono px-2 py-1 rounded-md bg-[#A9D1AB] text-[#1B1713] font-semibold">
                  {product.txStatus || 'CONFIRMED'}
                </span>
                <button
                  onClick={handleCopyId}
                  className="p-1.5 text-[#837A72] hover:text-[#1B1713] hover:bg-[#EADDD0] rounded-md transition-colors"
                  title="Copy Full Batch UUID"
                >
                  {copied ? (
                    <Check className="w-4 h-4 text-[#747E67]" />
                  ) : (
                    <Copy className="w-4 h-4 text-[#837A72]" />
                  )}
                </button>
              </div>

              <div className="mt-2.5 text-[11px] text-[#3E2B22] font-mono">
                Expiry: {product.expiryDate}
              </div>

              <p className="text-xs text-[#837A72] mt-2 max-w-xs leading-relaxed">
                QR encodes only the TraceChain verification URL containing the batch identifier.
              </p>

              <div className="grid grid-cols-2 gap-3 w-full mt-5">
                <button
                  onClick={handleDownload}
                  className="flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium text-[#1B1713] bg-[#EADDD0] hover:bg-[#DDD4C8] rounded-lg transition-colors"
                >
                  <Download className="w-4 h-4" />
                  Download QR
                </button>
                <button
                  onClick={handlePrint}
                  className="flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium text-[#FFFFFF] bg-[#747E67] hover:bg-[#5E6752] rounded-lg transition-colors"
                >
                  <Printer className="w-4 h-4" />
                  Print Tag Sheet
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3.5 text-xs">
              <div className="p-3 bg-[#EADDD0]/50 border border-[#EADDD0] rounded-lg">
                <div className="flex items-center gap-1.5 font-semibold text-[#1B1713] mb-1">
                  <CheckCircle2 className="w-4 h-4 text-[#747E67] shrink-0" />
                  Zero Sensitive Leakage Standard (FR-06)
                </div>
                <p className="text-[#3E2B22] leading-relaxed text-[11px]">
                  The QR matrix stores only the redirect URL with the batch UUID rather than bundling
                  operational secrets into the printed label.
                </p>
              </div>

              <div className="space-y-2 border border-[#DDD4C8] rounded-lg p-3 bg-[#FFFFFF]">
                <div className="flex justify-between py-1 border-b border-[#EADDD0]">
                  <span className="text-[#837A72]">Payload Encoding</span>
                  <span className="font-mono text-[#1B1713]">Redirect URL Only</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#EADDD0]">
                  <span className="text-[#837A72]">Product UUID</span>
                  <span className="font-mono text-[#1B1713] text-[10px]">{product.productId}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#EADDD0]">
                  <span className="text-[#837A72]">Ledger Status</span>
                  <span className="font-mono text-[#1B1713]">{product.txStatus || 'CONFIRMED'}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-[#837A72]">Origin Organization</span>
                  <span className="font-medium text-[#1B1713] truncate max-w-[180px]">
                    {product.currentHolderOrg}
                  </span>
                </div>
              </div>

              <div className="p-3 bg-[#F6F2EA] border border-[#DDD4C8] rounded-lg">
                <div className="text-[#1B1713] font-semibold mb-1 flex items-center gap-1">
                  <ScanLine className="w-3.5 h-3.5 text-[#747E67]" />
                  Encoded Redirect URL
                </div>
                <p className="text-[#837A72] text-[11px]">
                  <span className="font-mono text-[#3E2B22] break-all">{redirectUrl}</span>
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
