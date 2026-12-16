import QRCode from 'qrcode';

export function buildBatchRedirectUrl(productId: string): string {
  return `https://tracechain.app/batch/${productId}`;
}

export async function generateQrDataUrl(redirectUrl: string): Promise<string> {
  return QRCode.toDataURL(redirectUrl, {
    errorCorrectionLevel: 'H',
    margin: 2,
    width: 400,
    color: {
      dark: '#1B1713',
      light: '#FFFFFF',
    },
  });
}

export function downloadDataUrlAsPng(dataUrl: string, filename: string): void {
  if (!dataUrl) return;
  const anchor = document.createElement('a');
  anchor.href = dataUrl;
  anchor.download = filename.endsWith('.png') ? filename : `${filename}.png`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

const UUID_PATTERN = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/**
 * Extracts a canonical codeData / productId token from scanned QR URLs, JSON payloads, or plain IDs.
 */
export function extractQrCodeData(rawPayload: string): string {
  const cleaned = rawPayload.trim();
  if (!cleaned) return '';

  // Handle https://tracechain.app/batch/{productId} or /product/{productId}
  const batchUrlMatch = cleaned.match(/\/(?:batch|product)\/([^/?#\s]+)/i);
  if (batchUrlMatch?.[1]) {
    return batchUrlMatch[1];
  }

  // Handle JSON payloads if scanned from external QR tools
  try {
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;
    if (typeof parsed.redirectUrl === 'string') {
      const inner = parsed.redirectUrl.match(/\/(?:batch|product)\/([^/?#\s]+)/i);
      if (inner?.[1]) return inner[1];
    }
    if (typeof parsed.productId === 'string') return parsed.productId;
    if (typeof parsed.traceChainId === 'string') return parsed.traceChainId;
    if (typeof parsed.id === 'string') return parsed.id;
  } catch {
    // Plain string or URL
  }

  const uuidMatch = cleaned.match(UUID_PATTERN);
  if (uuidMatch) return uuidMatch[0];

  const legacyMatch = cleaned.match(/TC-PROD-\d+/i);
  if (legacyMatch) return legacyMatch[0].toUpperCase();

  return cleaned;
}
