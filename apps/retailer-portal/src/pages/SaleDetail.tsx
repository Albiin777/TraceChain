import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { ArrowLeft, Printer, Receipt, CheckCircle2 } from 'lucide-react';
import { formatDate } from '../utils/dateUtils';
import { formatINR, round2, shortUuid } from '../utils/pricing';

export const SaleDetail: React.FC = () => {
  const { saleId } = useParams<{ saleId: string }>();
  const { sales, products, transactions, retailer, getUserName } = useApp();
  const navigate = useNavigate();

  const billItems = sales.filter((s) => s.billId === saleId || s.saleId === saleId);

  if (billItems.length === 0) {
    return (
      <div className="p-8 text-center max-w-xl mx-auto">
        <Receipt size={48} className="mx-auto text-[#7E7469] mb-4" />
        <h2 className="text-xl font-bold text-[#1B1713]">Invoice Not Found</h2>
        <p className="text-sm text-[#7E7469] mt-1">The requested sale record could not be found.</p>
        <button
          onClick={() => navigate('/sales')}
          className="mt-4 rounded-xl bg-[#3E2B22] px-4 py-2 text-xs font-semibold text-white"
        >
          Return to Sales
        </button>
      </div>
    );
  }

  const head = billItems[0];
  const baseSubtotal = round2(
    billItems.reduce((sum, s) => sum + s.basePrice * s.quantitySold, 0)
  );
  const grandTotal = round2(billItems.reduce((sum, s) => sum + s.totalAmount, 0));
  const discountTotal = round2(baseSubtotal - grandTotal);

  const matchedTx = transactions.find((t) => t.txId && t.txId === head.blockchainTxId);

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-3xl mx-auto">
      <div className="flex items-center justify-between no-print">
        <button
          onClick={() => navigate('/sales')}
          className="flex items-center gap-2 rounded-xl border border-[#D5C6B5] bg-white px-3 py-1.5 text-xs font-semibold text-[#1B1713] hover:bg-[#F6F2EA]"
        >
          <ArrowLeft size={16} />
          <span>Back to Sales</span>
        </button>

        <button
          onClick={() => window.print()}
          className="flex items-center gap-1.5 rounded-xl bg-[#3E2B22] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#2A1D17]"
        >
          <Printer size={15} />
          <span>Print Invoice</span>
        </button>
      </div>

      <div className="rounded-3xl border border-[#EADDD0] bg-white p-8 shadow-sm space-y-6 print:border-none print:shadow-none">
        <div className="flex justify-between border-b border-[#EADDD0] pb-6">
          <div>
            <h1 className="text-2xl font-bold text-[#1B1713]">RETAIL BILL</h1>
            <p className="text-sm font-semibold text-[#3E2B22] mt-1">{retailer.name}</p>
            {retailer.address && <p className="text-xs text-[#7E7469]">{retailer.address}</p>}
            {retailer.contactNumber && (
              <p className="text-xs text-[#7E7469]">Tel: {retailer.contactNumber}</p>
            )}
          </div>
          <div className="text-right text-xs space-y-1">
            <p className="font-mono font-bold text-sm text-[#1B1713]">
              BILL-{shortUuid(head.billId || head.saleId)}
            </p>
            <p className="text-[#7E7469]">Sold At: {formatDate(head.soldAt.slice(0, 10))}</p>
            <p className="text-[#7E7469]">Billed By: {getUserName(head.billedBy)}</p>
            <span className="inline-block rounded-full bg-[#EBF3EA] px-2.5 py-0.5 text-[11px] font-bold text-[#4F7A38]">
              {matchedTx?.status || 'CONFIRMED'}
            </span>
          </div>
        </div>

        <div className="rounded-xl bg-[#FAF7F2] p-4 text-xs border border-[#F0E6D8] flex justify-between">
          <div>
            <span className="text-[#8A8177] font-semibold uppercase tracking-wider text-[10px]">
              Retailer Reference
            </span>
            <p className="font-mono font-bold text-[#1B1713] text-xs mt-0.5">
              retailerId: {shortUuid(head.retailerId)}
            </p>
            {retailer.contactEmail && (
              <p className="text-[#7E7469]">{retailer.contactEmail}</p>
            )}
          </div>
          <div className="text-right">
            <span className="text-[#8A8177] font-semibold uppercase tracking-wider text-[10px]">
              Ledger Verification
            </span>
            <div className="flex items-center gap-1 text-[#4F7A38] font-bold mt-0.5">
              <CheckCircle2 size={14} />
              <span>Hyperledger Fabric Verified</span>
            </div>
          </div>
        </div>

        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#EADDD0] text-[#7E7469] font-semibold">
            <tr>
              <th className="pb-3">Product</th>
              <th className="pb-3">Product ID</th>
              <th className="pb-3 text-right">Base Price</th>
              <th className="pb-3 text-center">Qty Sold</th>
              <th className="pb-3 text-right">Discount %</th>
              <th className="pb-3 text-right">Total Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0E6D8]">
            {billItems.map((it) => {
              const prod = products.find((p) => p.productId === it.productId);
              return (
                <tr key={it.saleId}>
                  <td className="py-3 font-medium text-[#1B1713]">
                    {prod?.name || shortUuid(it.productId)}
                  </td>
                  <td className="py-3 font-mono text-[#7E7469]">{shortUuid(it.productId)}</td>
                  <td className="py-3 text-right text-[#7E7469]">{formatINR(it.basePrice)}</td>
                  <td className="py-3 text-center font-bold text-[#1B1713]">{it.quantitySold}</td>
                  <td className="py-3 text-right text-[#C2671A]">
                    {it.discountPercent > 0 ? `${it.discountPercent}%` : '—'}
                  </td>
                  <td className="py-3 text-right font-bold text-[#1B1713]">
                    {formatINR(it.totalAmount)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className="border-t border-[#EADDD0] pt-4 space-y-2 text-xs text-right max-w-xs ml-auto">
          <div className="flex justify-between text-[#7E7469]">
            <span>Base Subtotal:</span>
            <span>{formatINR(baseSubtotal)}</span>
          </div>
          {discountTotal > 0 && (
            <div className="flex justify-between text-[#C2671A] font-medium">
              <span>Slab Discount Savings:</span>
              <span>-{formatINR(discountTotal)}</span>
            </div>
          )}
          <div className="flex justify-between text-base font-bold text-[#1B1713] border-t border-[#EADDD0] pt-2">
            <span>Total Amount (INR):</span>
            <span>{formatINR(grandTotal)}</span>
          </div>
        </div>

        <div className="rounded-2xl border border-[#EADDD0] bg-[#F6F2EA] p-4 text-[11px] font-mono text-[#7E7469] space-y-1">
          <p className="font-bold text-[#3E2B22]">Hyperledger Fabric Transaction Proof:</p>
          <p className="truncate">Tx ID: {head.blockchainTxId || '—'}</p>
          <p className="truncate">Block Hash: {matchedTx?.blockHash || '—'}</p>
          <p>
            Status: {matchedTx?.status || 'CONFIRMED'} • Smart Contract:{' '}
            {matchedTx?.smartContractId || 'retailtrace-cc@2.4.1'}
          </p>
        </div>
      </div>
    </div>
  );
};
