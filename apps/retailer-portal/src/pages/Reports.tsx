import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { daysToExpiry, formatDate } from '../utils/dateUtils';
import { formatINR, shortUuid } from '../utils/pricing';
import {
  FileText,
  Download,
  Layers,
  Receipt,
  Trash2,
  ShieldCheck,
  Package,
} from 'lucide-react';

type ReportType =
  | 'inventory'
  | 'expiry'
  | 'sales'
  | 'movement'
  | 'wastage'
  | 'blockchain';

export const Reports: React.FC = () => {
  const {
    inventoryRows,
    products,
    sales,
    events,
    transactions,
    wastageRecords,
    getUserName,
  } = useApp();
  const [selectedReport, setSelectedReport] = useState<ReportType>('inventory');

  const productNameById = (productId: string) =>
    products.find((p) => p.productId === productId)?.name ?? shortUuid(productId);

  const reportOptions: {
    id: ReportType;
    label: string;
    desc: string;
    icon: React.ComponentType<{ size?: number; className?: string }>;
  }[] = [
    {
      id: 'inventory',
      label: '1. Inventory Report',
      desc: 'Current SKU stock levels, dynamic prices & storage locations',
      icon: Package,
    },
    {
      id: 'expiry',
      label: '2. Batch Expiry Report',
      desc: 'Remaining shelf-life ratio and dynamic markdown tiers',
      icon: Layers,
    },
    {
      id: 'sales',
      label: '3. Sales & Billing Report',
      desc: 'Itemized POS sales, FEFO discounts & Fabric tx references',
      icon: Receipt,
    },
    {
      id: 'movement',
      label: '4. Supply Chain Events',
      desc: 'Immutable trail of receipts, cold-chain telemetry & sales',
      icon: FileText,
    },
    {
      id: 'wastage',
      label: '5. Wastage & Disposal Report',
      desc: 'Expired/damaged stock write-offs and disposal logs',
      icon: Trash2,
    },
    {
      id: 'blockchain',
      label: '6. Hyperledger Fabric Transactions',
      desc: 'Committed block hashes, smart contracts & tx identifiers',
      icon: ShieldCheck,
    },
  ];

  const handleDownloadCSV = () => {
    let headers: string[] = [];
    let rows: (string | number)[][] = [];
    const filename = `TraceChain_${selectedReport}_Report_${new Date().toISOString().slice(0, 10)}.csv`;

    if (selectedReport === 'inventory') {
      headers = [
        'Product UUID',
        'SKU',
        'Product Name',
        'Category',
        'Base Price',
        'Current Price',
        'Discount %',
        'Quantity',
        'Location',
      ];
      rows = inventoryRows.map((r) => [
        r.productId,
        r.product.sku ?? '',
        `"${r.product.name}"`,
        r.product.category ?? '',
        r.product.basePrice,
        r.currentPrice,
        r.discountPercent,
        r.quantity,
        `"${r.location ?? ''}"`,
      ]);
    } else if (selectedReport === 'expiry') {
      headers = [
        'Product UUID',
        'Product',
        'Mfg Date',
        'Expiry Date',
        'Days Remaining',
        'Remaining Life',
        'Quantity',
        'Pricing Status',
      ];
      rows = inventoryRows.map((r) => [
        r.productId,
        `"${r.product.name}"`,
        r.product.manufacturingDate || '',
        r.product.expiryDate || 'N/A',
        daysToExpiry(r.product.expiryDate),
        `${Math.round(r.remainingLife * 100)}%`,
        r.quantity,
        r.pricingStatus,
      ]);
    } else if (selectedReport === 'sales') {
      headers = [
        'Sale ID',
        'Bill ID',
        'Product',
        'Sold At',
        'Quantity',
        'Base Price',
        'Unit Price',
        'Discount %',
        'Total Amount',
        'Billed By',
        'Tx ID',
      ];
      rows = sales.map((s) => [
        s.saleId,
        s.billId ?? s.saleId,
        `"${productNameById(s.productId)}"`,
        s.soldAt,
        s.quantitySold,
        s.basePrice,
        s.unitPrice,
        s.discountPercent,
        s.totalAmount,
        `"${getUserName(s.billedBy)}"`,
        s.blockchainTxId ?? '',
      ]);
    } else if (selectedReport === 'movement') {
      headers = [
        'Event ID',
        'Event Type',
        'Product UUID',
        'Timestamp',
        'Actor',
        'Location',
        'Temperature C',
        'Quantity',
        'Description',
      ];
      rows = events.map((e) => [
        e.eventId,
        e.eventType,
        e.productId,
        e.eventTimestamp,
        `"${getUserName(e.userId)}"`,
        `"${e.location ?? ''}"`,
        e.temperature ?? '',
        e.quantity ?? '',
        `"${e.description ?? ''}"`,
      ]);
    } else if (selectedReport === 'wastage') {
      headers = ['Wastage ID', 'Product', 'Recorded At', 'Quantity', 'Reason', 'Recorded By', 'Tx ID'];
      rows = wastageRecords.map((w) => [
        w.wastageId,
        `"${productNameById(w.productId)}"`,
        w.recordedAt,
        w.quantity,
        `"${w.reason}"`,
        `"${getUserName(w.recordedBy)}"`,
        w.blockchainTxId ?? '',
      ]);
    } else {
      headers = [
        'Transaction ID',
        'Product UUID',
        'Event ID',
        'Status',
        'Smart Contract',
        'Block Hash',
        'Tx ID',
        'Recorded At',
      ];
      rows = transactions.map((t) => [
        t.transactionId,
        t.productId,
        t.eventId ?? '',
        t.status,
        t.smartContractId ?? '',
        t.blockHash ?? '',
        t.txId ?? '',
        t.recordedAt,
      ]);
    }

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1B1713] tracking-tight">
            Compliance &amp; Operational Reports
          </h1>
          <p className="text-sm text-[#7E7469] mt-0.5">
            Audit-ready reporting for inventory balances, dynamic shelf-life compliance, and
            Hyperledger Fabric commits.
          </p>
        </div>

        <button
          onClick={handleDownloadCSV}
          className="flex items-center gap-2 rounded-xl bg-[#3E2B22] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#2A1D17]"
        >
          <Download size={15} />
          <span>Export Selected Report (CSV)</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 rounded-2xl border border-[#EADDD0] bg-white p-3 shadow-2xs space-y-1.5">
          <p className="px-3 py-2 text-xs font-bold uppercase tracking-wider text-[#7E7469]">
            Available Report Types
          </p>
          {reportOptions.map((opt) => {
            const Icon = opt.icon;
            const isSelected = selectedReport === opt.id;

            return (
              <button
                key={opt.id}
                onClick={() => setSelectedReport(opt.id)}
                className={`flex w-full items-start gap-3 rounded-xl p-3 text-left transition ${
                  isSelected
                    ? 'bg-[#3E4528] text-white shadow-xs'
                    : 'text-[#1B1713] hover:bg-[#F6F2EA]'
                }`}
              >
                <Icon size={18} className={isSelected ? 'text-[#A7B27C]' : 'text-[#6B734A]'} />
                <div>
                  <p className="text-xs font-bold">{opt.label}</p>
                  <p
                    className={`text-[11px] mt-0.5 ${
                      isSelected ? 'text-[#D8E0B8]' : 'text-[#7E7469]'
                    }`}
                  >
                    {opt.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-8 rounded-2xl border border-[#EADDD0] bg-white p-5 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#F0E6D8] pb-3 gap-2">
            <div>
              <h2 className="text-base font-bold text-[#1B1713]">
                {reportOptions.find((r) => r.id === selectedReport)?.label}
              </h2>
              <p className="text-xs text-[#7E7469]">Live dataset synchronized with store ledger</p>
            </div>
            <button
              onClick={() => window.print()}
              className="rounded-xl border border-[#D5C6B5] bg-white px-3 py-1.5 text-xs font-medium text-[#1B1713] hover:bg-[#F6F2EA]"
            >
              Print Report
            </button>
          </div>

          <div className="overflow-x-auto max-h-[480px]">
            {selectedReport === 'inventory' && (
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF7F2] text-[#7E7469] font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Batch UUID</th>
                    <th className="py-2.5 px-3">SKU</th>
                    <th className="py-2.5 px-3">Product Name</th>
                    <th className="py-2.5 px-3 text-right">Current Price</th>
                    <th className="py-2.5 px-3 text-center">Available Qty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0E6D8]">
                  {inventoryRows.map((r) => (
                    <tr key={r.inventoryId}>
                      <td className="py-2.5 px-3 font-mono">{shortUuid(r.productId)}</td>
                      <td className="py-2.5 px-3 font-mono text-[#7E7469]">{r.product.sku}</td>
                      <td className="py-2.5 px-3 font-medium text-[#1B1713]">{r.product.name}</td>
                      <td className="py-2.5 px-3 text-right font-bold">
                        {formatINR(r.currentPrice)}
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold">{r.quantity}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {selectedReport === 'expiry' && (
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF7F2] text-[#7E7469] font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Batch ID</th>
                    <th className="py-2.5 px-3">Product</th>
                    <th className="py-2.5 px-3">Expiry Date</th>
                    <th className="py-2.5 px-3 text-center">Days Left</th>
                    <th className="py-2.5 px-3 text-center">Stock</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0E6D8]">
                  {inventoryRows.map((r) => (
                    <tr key={r.productId}>
                      <td className="py-2.5 px-3 font-mono font-bold text-[#1B1713]">
                        {shortUuid(r.productId)}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-[#1B1713]">{r.product.name}</td>
                      <td className="py-2.5 px-3 text-[#7E7469]">
                        {formatDate(r.product.expiryDate)}
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold">
                        {daysToExpiry(r.product.expiryDate)}
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold">{r.quantity}</td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            r.pricingStatus === 'EXPIRED'
                              ? 'bg-red-100 text-red-700'
                              : r.pricingStatus === 'Critical' || r.pricingStatus === 'Near expiry'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-green-100 text-green-800'
                          }`}
                        >
                          {r.pricingStatus.toUpperCase()}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {selectedReport === 'sales' && (
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF7F2] text-[#7E7469] font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Bill Ref</th>
                    <th className="py-2.5 px-3">Product</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3 text-center">Qty</th>
                    <th className="py-2.5 px-3 text-right">Discount</th>
                    <th className="py-2.5 px-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0E6D8]">
                  {sales.map((s) => (
                    <tr key={s.saleId}>
                      <td className="py-2.5 px-3 font-mono font-bold text-[#1B1713]">
                        {shortUuid(s.billId || s.saleId)}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-[#1B1713]">
                        {productNameById(s.productId)}
                      </td>
                      <td className="py-2.5 px-3 text-[#7E7469]">
                        {new Date(s.soldAt).toLocaleDateString()}
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold">{s.quantitySold}</td>
                      <td className="py-2.5 px-3 text-right text-[#C2671A]">
                        {s.discountPercent}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-[#1B1713]">
                        {formatINR(s.totalAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {selectedReport === 'movement' && (
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF7F2] text-[#7E7469] font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Event Type</th>
                    <th className="py-2.5 px-3">Batch ID</th>
                    <th className="py-2.5 px-3">Actor</th>
                    <th className="py-2.5 px-3">Location</th>
                    <th className="py-2.5 px-3">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0E6D8]">
                  {events.map((e) => (
                    <tr key={e.eventId}>
                      <td className="py-2.5 px-3 font-semibold text-[#1B1713]">{e.eventType}</td>
                      <td className="py-2.5 px-3 font-mono">{shortUuid(e.productId)}</td>
                      <td className="py-2.5 px-3 text-[#7E7469]">{getUserName(e.userId)}</td>
                      <td className="py-2.5 px-3 text-[#7E7469]">{e.location || '—'}</td>
                      <td className="py-2.5 px-3 text-[#7E7469]">
                        {new Date(e.eventTimestamp).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {selectedReport === 'wastage' && (
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF7F2] text-[#7E7469] font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Wastage ID</th>
                    <th className="py-2.5 px-3">Product</th>
                    <th className="py-2.5 px-3 text-center">Qty</th>
                    <th className="py-2.5 px-3">Reason</th>
                    <th className="py-2.5 px-3">Recorded At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0E6D8]">
                  {wastageRecords.map((w) => (
                    <tr key={w.wastageId}>
                      <td className="py-2.5 px-3 font-mono">{shortUuid(w.wastageId)}</td>
                      <td className="py-2.5 px-3 font-medium text-[#1B1713]">
                        {productNameById(w.productId)}
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold">{w.quantity}</td>
                      <td className="py-2.5 px-3 text-[#7E7469]">{w.reason}</td>
                      <td className="py-2.5 px-3 text-[#7E7469]">
                        {new Date(w.recordedAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {selectedReport === 'blockchain' && (
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF7F2] text-[#7E7469] font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Tx ID</th>
                    <th className="py-2.5 px-3">Batch ID</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Smart Contract</th>
                    <th className="py-2.5 px-3">Block Hash</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0E6D8]">
                  {transactions.map((t) => (
                    <tr key={t.transactionId}>
                      <td className="py-2.5 px-3 font-mono font-semibold text-[#1B1713]">
                        {t.txId || shortUuid(t.transactionId)}
                      </td>
                      <td className="py-2.5 px-3 font-mono">{shortUuid(t.productId)}</td>
                      <td className="py-2.5 px-3 font-semibold text-[#4F7A38]">{t.status}</td>
                      <td className="py-2.5 px-3 font-mono text-[#7E7469]">
                        {t.smartContractId || 'tracechain-cc'}
                      </td>
                      <td className="py-2.5 px-3 font-mono truncate max-w-[160px] text-[#8A8177]">
                        {t.blockHash || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
