import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Receipt,
  QrCode,
} from 'lucide-react';
import { formatINR, round2, shortUuid } from '../utils/pricing';
import { daysToExpiry, isExpired } from '../utils/dateUtils';
import { InventoryRow, Sale } from '../types';

interface CartLine {
  productId: string;
  productName: string;
  unit: string;
  basePrice: number;
  discountPercent: number;
  unitPrice: number;
  quantity: number;
  maxQuantity: number;
  daysLeft: number;
}

export const NewSale: React.FC = () => {
  const { inventoryRows, products, checkoutBill, openQRScanner, user, retailer } = useApp();
  const [searchParams] = useSearchParams();

  const [productSearch, setProductSearch] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [saleError, setSaleError] = useState<string | null>(null);
  const [completedSales, setCompletedSales] = useState<Sale[] | null>(null);

  const addBatchToCart = useCallback(
    (productId: string) => {
      setSaleError(null);
      const row = inventoryRows.find((r) => r.productId === productId);
      if (!row) {
        setSaleError(`Batch ${shortUuid(productId)} was not found in inventory.`);
        return;
      }

      if (isExpired(row.product.expiryDate) || row.product.status === 'EXPIRED') {
        setSaleError(
          `Batch ${shortUuid(row.productId)} (${row.product.name}) is expired and blocked from sale.`
        );
        return;
      }

      if (row.quantity <= 0) {
        setSaleError(`Batch ${shortUuid(row.productId)} has 0 units available.`);
        return;
      }

      const daysLeft = daysToExpiry(row.product.expiryDate);

      setCart((prev) => {
        const existingIndex = prev.findIndex((item) => item.productId === row.productId);
        if (existingIndex >= 0) {
          const current = prev[existingIndex];
          if (current.quantity + 1 > row.quantity) {
            setSaleError(
              `Cannot exceed available batch stock (${row.quantity} units).`
            );
            return prev;
          }
          const copy = [...prev];
          copy[existingIndex] = { ...current, quantity: current.quantity + 1 };
          return copy;
        }

        const newItem: CartLine = {
          productId: row.productId,
          productName: row.product.name,
          unit: row.product.unit,
          basePrice: row.product.basePrice,
          discountPercent: row.discountPercent,
          unitPrice: row.currentPrice,
          quantity: 1,
          maxQuantity: row.quantity,
          daysLeft,
        };
        return [...prev, newItem];
      });
    },
    [inventoryRows]
  );

  // Handle ?productId= query preselection
  useEffect(() => {
    const queryProductId = searchParams.get('productId');
    if (queryProductId && inventoryRows.length > 0) {
      addBatchToCart(queryProductId);
    }
  }, [searchParams, inventoryRows.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateQuantity = (index: number, newQty: number) => {
    if (newQty <= 0) {
      removeItem(index);
      return;
    }

    const item = cart[index];
    if (newQty > item.maxQuantity) {
      setSaleError(
        `Cannot exceed available stock of ${item.maxQuantity} units for ${shortUuid(item.productId)}.`
      );
      return;
    }

    setSaleError(null);
    setCart((prev) => {
      const copy = [...prev];
      copy[index] = { ...item, quantity: newQty };
      return copy;
    });
  };

  const removeItem = (index: number) => {
    setCart((prev) => prev.filter((_, i) => i !== index));
  };

  const subtotal = round2(cart.reduce((sum, item) => sum + item.basePrice * item.quantity, 0));
  const totalAmount = round2(cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0));
  const discountTotal = round2(subtotal - totalAmount);

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setIsCheckingOut(true);
    setSaleError(null);

    try {
      const created = await checkoutBill(
        cart.map((it) => ({
          productId: it.productId,
          quantity: it.quantity,
        }))
      );
      setCompletedSales(created);
      setCart([]);
    } catch (err) {
      setSaleError(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setIsCheckingOut(false);
    }
  };

  // Eligible FEFO-sorted rows
  const fefoRows: InventoryRow[] = [...inventoryRows]
    .filter(
      (r) =>
        r.product.name.toLowerCase().includes(productSearch.toLowerCase()) ||
        (r.product.sku ?? '').toLowerCase().includes(productSearch.toLowerCase()) ||
        r.productId.toLowerCase().includes(productSearch.toLowerCase())
    )
    .sort((a, b) => {
      const expA = a.product.expiryDate || '9999-12-31';
      const expB = b.product.expiryDate || '9999-12-31';
      if (expA !== expB) return expA.localeCompare(expB);
      return a.product.createdAt.localeCompare(b.product.createdAt);
    });

  const receiptSubtotal = completedSales
    ? round2(completedSales.reduce((sum, s) => sum + s.basePrice * s.quantitySold, 0))
    : 0;
  const receiptTotal = completedSales
    ? round2(completedSales.reduce((sum, s) => sum + s.totalAmount, 0))
    : 0;
  const receiptDiscount = round2(receiptSubtotal - receiptTotal);

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1B1713] tracking-tight">
            Point of Sale Terminal
          </h1>
          <p className="text-sm text-[#7E7469] mt-0.5">
            FEFO stock allocation, remaining-life pricing slabs, and Hyperledger Fabric sale logging.
          </p>
        </div>

        <button
          onClick={() => openQRScanner(addBatchToCart)}
          className="flex items-center gap-2 rounded-xl border border-[#D5C6B5] bg-white px-3.5 py-2 text-xs font-semibold text-[#1B1713] shadow-2xs hover:bg-[#F6F2EA]"
        >
          <QrCode size={16} className="text-[#3E2B22]" />
          <span>Scan Product QR</span>
        </button>
      </div>

      {saleError && (
        <div className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          <AlertTriangle size={16} />
          <span>{saleError}</span>
        </div>
      )}

      {completedSales ? (
        /* Invoice Receipt Dialog */
        <div className="rounded-3xl border border-[#CCE0C7] bg-white p-8 max-w-2xl mx-auto shadow-xl space-y-6">
          <div className="text-center pb-4 border-b border-[#F0E6D8]">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#EBF3EA] text-[#4F7A38] mb-3">
              <CheckCircle2 size={30} />
            </div>
            <h2 className="text-xl font-bold text-[#1B1713]">Sale Successfully Completed</h2>
            <p className="text-xs text-[#7E7469] mt-1 font-mono">
              Bill #{shortUuid(completedSales[0]?.billId || completedSales[0]?.saleId)} •{' '}
              {completedSales.length} line item(s)
            </p>
          </div>

          <div className="border border-[#EADDD0] rounded-2xl p-5 bg-[#FAF7F2] font-mono text-xs space-y-3">
            <div className="flex justify-between border-b border-[#EADDD0] pb-2 text-xs font-sans font-bold">
              <span>{retailer.name}</span>
              <span>{retailer.contactEmail || 'contact@greenmart.in'}</span>
            </div>

            <div className="space-y-1.5 pt-1">
              {completedSales.map((s) => {
                const prod = products.find((p) => p.productId === s.productId);
                return (
                  <div key={s.saleId} className="flex justify-between text-xs">
                    <div>
                      <span className="font-sans font-semibold text-[#1B1713]">
                        {prod?.name || shortUuid(s.productId)}
                      </span>
                      <span className="text-[10px] text-[#7E7469] ml-2 font-mono">
                        [{shortUuid(s.productId)} • {s.discountPercent}% off]
                      </span>
                    </div>
                    <span>
                      {s.quantitySold} x {formatINR(s.unitPrice)} = {formatINR(s.totalAmount)}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="border-t border-[#EADDD0] pt-2 space-y-1 text-right">
              <div className="flex justify-between text-[#7E7469]">
                <span>Base Subtotal:</span>
                <span>{formatINR(receiptSubtotal)}</span>
              </div>
              {receiptDiscount > 0 && (
                <div className="flex justify-between text-[#C2671A]">
                  <span>Slab Discount Savings:</span>
                  <span>-{formatINR(receiptDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-sm text-[#1B1713] pt-1 border-t border-[#EADDD0]">
                <span>Total Amount:</span>
                <span>{formatINR(receiptTotal)}</span>
              </div>
            </div>

            <div className="border-t border-dashed border-[#D5C6B5] pt-2 text-[10px] text-[#7E7469] space-y-0.5">
              <p>Hyperledger Fabric Tx: {completedSales[0]?.blockchainTxId || '—'}</p>
              <p>
                Billed By: {user.name} • Date: {completedSales[0]?.soldAt}
              </p>
            </div>
          </div>

          <div className="flex gap-3 justify-center">
            <button
              onClick={() => window.print()}
              className="rounded-xl border border-[#D5C6B5] bg-white px-4 py-2 text-xs font-semibold text-[#1B1713] hover:bg-[#F6F2EA]"
            >
              Print Receipt
            </button>
            <button
              onClick={() => setCompletedSales(null)}
              className="rounded-xl bg-[#3E2B22] px-6 py-2 text-xs font-semibold text-white hover:bg-[#2A1D17]"
            >
              Start Next Sale
            </button>
          </div>
        </div>
      ) : (
        /* Main POS Grid */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: FEFO Batch Picker */}
          <div className="lg:col-span-7 space-y-4">
            <div className="relative">
              <Search size={16} className="absolute left-3.5 top-3 text-[#7E7469]" />
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Search product batch to bill..."
                className="w-full rounded-2xl border border-[#E4D8CA] bg-white py-2.5 pl-9 pr-4 text-xs text-[#1B1713] focus:border-[#6B734A] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {fefoRows.map((row) => {
                const daysLeft = daysToExpiry(row.product.expiryDate);
                const expired =
                  isExpired(row.product.expiryDate) ||
                  row.product.status === 'EXPIRED' ||
                  row.pricingStatus === 'EXPIRED';

                return (
                  <div
                    key={row.inventoryId}
                    className="rounded-2xl border border-[#EADDD0] bg-white p-4 shadow-2xs hover:border-[#6B734A] transition flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between">
                        <div>
                          <h3 className="font-bold text-[#1B1713] text-sm">{row.product.name}</h3>
                          <p className="text-[11px] text-[#7E7469] font-mono">
                            {shortUuid(row.productId)} • {row.product.unit}
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="font-bold text-[#1B1713] text-sm block">
                            {formatINR(row.currentPrice)}
                          </span>
                          {row.discountPercent > 0 && (
                            <span className="text-[10px] line-through text-[#8A8177]">
                              {formatINR(row.product.basePrice)}
                            </span>
                          )}
                        </div>
                      </div>

                      {!expired && row.quantity > 0 ? (
                        <div className="mt-3 rounded-xl bg-[#FAF7F2] p-2 text-[11px] space-y-0.5 border border-[#F0E6D8]">
                          <div className="flex justify-between items-center">
                            <span className="font-semibold text-[#4F7A38]">
                              {row.pricingStatus} ({Math.round(row.remainingLife * 100)}% life)
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.2 font-bold ${
                                row.remainingLife < 0.1
                                  ? 'bg-red-100 text-red-700'
                                  : row.remainingLife < 0.3
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-green-100 text-green-800'
                              }`}
                            >
                              {daysLeft}d left
                            </span>
                          </div>
                          <div className="flex justify-between text-[#7E7469]">
                            <span>Stock: {row.quantity} units</span>
                            {row.discountPercent > 0 && (
                              <span className="font-bold text-[#C2671A]">
                                {row.discountPercent}% Slab Discount
                              </span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="mt-3 rounded-xl bg-red-50 p-2 text-[11px] text-red-700 font-semibold text-center">
                          {expired ? 'Expired (Blocked)' : 'Out of Stock'}
                        </div>
                      )}
                    </div>

                    <button
                      onClick={() => addBatchToCart(row.productId)}
                      disabled={expired || row.quantity <= 0}
                      className="mt-3 w-full rounded-xl bg-[#3E2B22] py-2 text-xs font-semibold text-white hover:bg-[#2A1D17] transition disabled:opacity-40"
                    >
                      + Add to Sale Cart
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Checkout Cart */}
          <div className="lg:col-span-5 rounded-2xl border border-[#EADDD0] bg-white p-5 shadow-2xs space-y-5">
            <div className="flex items-center justify-between border-b border-[#F0E6D8] pb-3">
              <div className="flex items-center gap-2">
                <Receipt size={18} className="text-[#3E2B22]" />
                <h2 className="text-base font-bold text-[#1B1713]">Current Sale Cart</h2>
              </div>
              <span className="text-xs font-semibold text-[#6B734A]">
                {cart.length} {cart.length === 1 ? 'item' : 'items'}
              </span>
            </div>

            {cart.length === 0 ? (
              <div className="py-12 text-center text-xs text-[#8A8177]">
                Cart is empty. Select non-expired batches from the left or scan a QR code.
              </div>
            ) : (
              <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                {cart.map((item, idx) => (
                  <div
                    key={item.productId}
                    className="rounded-xl border border-[#EADDD0] bg-[#FAF7F2] p-3 space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-bold text-[#1B1713]">{item.productName}</p>
                        <p className="text-[11px] font-mono text-[#7E7469]">
                          ID {shortUuid(item.productId)} ({item.daysLeft}d left)
                        </p>
                      </div>
                      <button
                        onClick={() => removeItem(idx)}
                        className="text-[#8A8177] hover:text-red-600 transition"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => updateQuantity(idx, item.quantity - 1)}
                          className="h-6 w-6 rounded-lg bg-white border border-[#D5C6B5] flex items-center justify-center text-[#1B1713]"
                        >
                          <Minus size={12} />
                        </button>
                        <span className="w-6 text-center font-bold text-xs">{item.quantity}</span>
                        <button
                          onClick={() => updateQuantity(idx, item.quantity + 1)}
                          className="h-6 w-6 rounded-lg bg-white border border-[#D5C6B5] flex items-center justify-center text-[#1B1713]"
                        >
                          <Plus size={12} />
                        </button>
                      </div>

                      <div className="text-right">
                        {item.discountPercent > 0 && (
                          <span className="text-[10px] text-[#C2671A] font-semibold block">
                            {item.discountPercent}% Slab Discount
                          </span>
                        )}
                        <span className="font-bold text-sm text-[#1B1713]">
                          {formatINR(round2(item.unitPrice * item.quantity))}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="border-t border-[#F0E6D8] pt-3 space-y-1.5 text-xs">
              <div className="flex justify-between text-[#7E7469]">
                <span>Base Subtotal</span>
                <span>{formatINR(subtotal)}</span>
              </div>
              {discountTotal > 0 && (
                <div className="flex justify-between text-[#C2671A] font-semibold">
                  <span>Remaining-Life Slab Discount</span>
                  <span>-{formatINR(discountTotal)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold text-[#1B1713] border-t border-[#EADDD0] pt-2">
                <span>Total Amount</span>
                <span>{formatINR(totalAmount)}</span>
              </div>
            </div>

            <button
              onClick={handleCheckout}
              disabled={cart.length === 0 || isCheckingOut}
              className="w-full rounded-xl bg-[#3E2B22] py-3 text-xs font-bold text-white shadow-sm hover:bg-[#2A1D17] transition disabled:opacity-40"
            >
              {isCheckingOut
                ? 'Committing Sale to Hyperledger Fabric...'
                : `Complete Sale & Print Receipt (${formatINR(totalAmount)})`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
