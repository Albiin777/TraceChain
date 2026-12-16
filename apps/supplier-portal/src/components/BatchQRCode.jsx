
import { QRCodeSVG } from "qrcode.react";

export default function BatchQRCode({ batchId }) {
  if (!batchId) return null;

  const baseUrl = import.meta.env.VITE_PUBLIC_APP_URL;

  const verificationUrl =
    `${baseUrl}/verify/${encodeURIComponent(batchId)}`;

  return (
    <div className="batch-qr">
      <h3>Product QR Code</h3>

      <QRCodeSVG
        value={verificationUrl}
        size={250}
        level="H"
        marginSize={4}
        bgColor="#FFFFFF"
        fgColor="#173D32"
      />

      <p>Batch ID: {batchId}</p>
      <p>Scan to verify product</p>
    </div>
  );
}
