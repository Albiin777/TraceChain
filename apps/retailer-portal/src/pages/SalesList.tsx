import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { Plus, Search, CheckCircle2 } from 'lucide-react';
import { formatDate } from '../utils/dateUtils';
import { formatINR, round2, shortUuid } from '../utils/pricing';
import { Sale } from '../types';

interface GroupedBill {
  billKey: string;
  soldAt: string;
  billedBy?: string;
  items: Sale[];
  totalAmount: number;
  totalDiscount: number;
  blockchainTxId?: string;
}

export const SalesList: React.FC = () => {
  const { sales, products, metrics, getUserName } = useApp();
  const [search, setSearch] = useState('');
  const navigate = useNavigate();

  const groupedBills = useMemo<GroupedBill[]>(() => {
    const map = new Map<string, Sale[]>();
    for (const sale of sales) {
      const key = sale.billId || sale.saleId;
      const list = map.get(key) ?? [];
      list.push(sale);
      map.set(key, list);
    }

    return Array.from(map.entries())
      .map(([billKey, items]) => {
        const totalAmount = round2(items.reduce((sum, s) => sum + s.totalAmount, 0));
        const totalDiscount = round2(
          items.reduce((sum, s) => sum + (s.basePrice - s.unitPrice) * s.quantitySold, 0)
        );
        return {
          billKey,
          soldAt: items[0].soldAt,
          billedBy: items[0].billedBy,
          items,
          totalAmount,
          totalDiscount,
          blockchainTxId: items.find((i) => i.blockchainTxId)?.blockchainTxId,
        };
      })
      .sort((a, b) => new Date(b.soldAt).getTime() - new Date(a.soldAt).getTime());
  }, [sales]);

  const filteredBills = groupedBills.filter((bill) => {
    const q = search.toLowerCase();
    if (!q) return true;
    const productNames = bill.items
      .map((i) => products.find((p) => p.productId === i.productId)?.name || '')
      .join(' ')
      .toLowerCase();
    return (
      bill.billKey.toLowerCase().includes(q) ||
      productNames.includes(q) ||
      getUserName(bill.billedBy).toLowerCase().includes(q)
    );
  });

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1B1713] tracking-tight">Sales &amp; Billing</h1>
          <p className="text-sm text-[#7E7469] mt-0.5">
            Point-of-sale bills grouped from Sale rows, FEFO slab discounts, and Fabric proofs.
          </p>
        </div>

        <button
          onClick={() => navigate('/sales/new')}
          className="flex items-center gap-2 rounded-xl bg-[#3E2B22] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#2A1D17] transition"
        >
          <Plus size={16} />
          <span>New Sale (POS Terminal)</span>
        </button>
      </div>

      {/* KPI mini-cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[#EADDD0] bg-white p-4 shadow-2xs">
          <span className="text-xs text-[#7E7469]">Total Recorded Bills</span>
          <p className="text-2xl font-bold text-[#1B1713] mt-1">{groupedBills.length}</p>
          <p className="text-[11px] text-[#4F7A38] mt-1">{sales.length} sale line items</p>
        </div>
        <div className="rounded-2xl border border-[#EADDD0] bg-white p-4 shadow-2xs">
          <span className="text-xs text-[#7E7469]">Today&apos;s Recorded Turnover</span>
          <p className="text-2xl font-bold text-[#1B1713] mt-1">
            {formatINR(metrics.todaysSales)}
          </p>
          <p className="text-[11px] text-[#4F7A38] mt-1">FEFO slab priced</p>
        </div>
        <div className="rounded-2xl border border-[#EADDD0] bg-white p-4 shadow-2xs">
          <span className="text-xs text-[#7E7469]">Ledger Transaction Settlement</span>
          <div className="flex items-center gap-1.5 mt-2 text-sm font-bold text-[#4F7A38]">
            <CheckCircle2 size={16} />
            <span>Hyperledger Fabric Confirmed</span>
          </div>
          <p className="text-[11px] text-[#7E7469] mt-1">Inventory auto-decremented</p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-2xl border border-[#EADDD0] bg-white p-4 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="relative w-full sm:w-80">
          <Search size={16} className="absolute left-3.5 top-3 text-[#7E7469]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search bill UUID, product or cashier..."
            className="w-full rounded-xl border border-[#E4D8CA] bg-[#F6F2EA] py-2 pl-9 pr-3 text-xs text-[#1B1713] focus:border-[#6B734A] focus:outline-none"
          />
        </div>
      </div>

      {/* Sales Table */}
      <div className="rounded-2xl border border-[#EADDD0] bg-white shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF7F2] border-b border-[#EADDD0] text-[#7E7469] font-semibold">
              <tr>
                <th className="py-3 px-4">Bill ID</th>
                <th className="py-3 px-4">Sold At</th>
                <th className="py-3 px-4">Billed By</th>
                <th className="py-3 px-4 text-center">Line Items</th>
                <th className="py-3 px-4">Ledger Tx</th>
                <th className="py-3 px-4 text-right">Discount Saved</th>
                <th className="py-3 px-4 text-right">Total Amount</th>
                <th className="py-3 px-4 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0E6D8]">
              {filteredBills.map((bill) => (
                <tr key={bill.billKey} className="hover:bg-[#F6F2EA]/60 transition">
                  <td className="py-3.5 px-4 font-mono font-bold text-[#1B1713]">
                    {shortUuid(bill.billKey)}
                  </td>
                  <td className="py-3.5 px-4 text-[#7E7469]">
                    {formatDate(bill.soldAt.slice(0, 10))}
                  </td>
                  <td className="py-3.5 px-4 font-medium text-[#1B1713]">
                    {getUserName(bill.billedBy)}
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    <span className="rounded-full bg-[#F6F2EA] px-2.5 py-0.5 text-xs font-semibold text-[#3E2B22]">
                      {bill.items.length} lines
                    </span>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-[11px] text-[#4F7A38]">
                    {bill.blockchainTxId ? `${bill.blockchainTxId.slice(0, 12)}...` : '—'}
                  </td>
                  <td className="py-3.5 px-4 text-right text-[#C2671A] font-medium">
                    {bill.totalDiscount > 0 ? `-${formatINR(bill.totalDiscount)}` : '—'}
                  </td>
                  <td className="py-3.5 px-4 text-right font-bold text-[#1B1713] text-sm">
                    {formatINR(bill.totalAmount)}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <button
                      onClick={() => navigate(`/sales/${bill.billKey}`)}
                      className="rounded-xl border border-[#D5C6B5] bg-white px-3 py-1 font-medium text-[#1B1713] hover:bg-[#F6F2EA]"
                    >
                      View Invoice
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
