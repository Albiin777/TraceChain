import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { daysToExpiry, formatDate } from '../utils/dateUtils';
import { shortUuid } from '../utils/pricing';
import {
  Search,
  QrCode,
  ChevronDown,
  Menu,
  Package,
  Layers,
  Bell,
  ArrowRight,
} from 'lucide-react';

interface HeaderProps {
  onMenuClick: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onMenuClick }) => {
  const { inventoryRows, openQRScanner, alerts, retailer } = useApp();
  const { logout } = useAuth();
  const [query, setQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const userDropdownRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const qLower = query.trim().toLowerCase();
  const matchingRows = qLower
    ? inventoryRows.filter(
        (r) =>
          r.product.name.toLowerCase().includes(qLower) ||
          (r.product.sku ?? '').toLowerCase().includes(qLower) ||
          (r.product.category ?? '').toLowerCase().includes(qLower) ||
          r.productId.toLowerCase().includes(qLower)
      )
    : [];

  const unreadCount = alerts.filter((a) => !a.isRead).length;

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
      if (userDropdownRef.current && !userDropdownRef.current.contains(e.target as Node)) {
        setUserDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectProduct = (productId: string) => {
    setQuery('');
    setDropdownOpen(false);
    navigate(`/inventory/${productId}`);
  };

  const handleSelectBatch = (productId: string) => {
    setQuery('');
    setDropdownOpen(false);
    navigate(`/batches/${productId}`);
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between gap-3 sm:gap-4 border-b border-[#EADDD0] bg-[#F6F2EA]/95 px-4 sm:px-6 backdrop-blur-xs">
      <div className="flex items-center gap-2 shrink-0 lg:hidden">
        <button
          onClick={onMenuClick}
          className="rounded-lg p-1.5 -ml-1 text-[#3E2B22] hover:bg-[#EADDD0]/50"
          aria-label="Open navigation menu"
        >
          <Menu size={20} />
        </button>
        <div className="flex items-center gap-2 shrink-0">
          <img
            src="/assets/TraceChain_Figtree_logo_transparent_6df742da.png"
            alt="TraceChain logo"
            className="h-8 w-8 sm:h-9 sm:w-9 shrink-0 object-contain"
          />
          <img
            src="/assets/TraceChain_Figtree_wordmark_transparent_a24241d2.png"
            alt="TraceChain"
            className="hidden sm:block h-7 sm:h-8 w-auto shrink-0 object-contain"
          />
        </div>
      </div>

      {/* Global Search with instant autocomplete */}
      <div ref={searchRef} className="relative min-w-0 flex-1 max-w-lg lg:max-w-xl">
        <div className="relative flex items-center">
          <Search
            size={16}
            className="pointer-events-none absolute left-3.5 text-[#7E7469]"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setDropdownOpen(true);
            }}
            onFocus={() => {
              if (query.trim()) setDropdownOpen(true);
            }}
            placeholder="Search products, batches or scan a QR code..."
            className="h-10 w-full rounded-xl sm:rounded-2xl border border-[#E4D8CA] bg-[#EFEAE0]/80 pl-10 pr-4 text-sm text-[#1B1713] placeholder-[#8A8177] transition-all focus:border-[#6B734A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#6B734A]/20"
          />
        </div>

        {/* Autocomplete Dropdown */}
        {dropdownOpen && query.trim() && (
          <div className="absolute left-0 right-0 top-full mt-2 max-h-96 overflow-y-auto rounded-2xl border border-[#EADDD0] bg-white p-3 shadow-xl">
            {matchingRows.length === 0 ? (
              <div className="p-4 text-center text-sm text-[#8A8177]">
                No matching products or batches found for &quot;{query}&quot;
              </div>
            ) : (
              <>
                <div className="mb-3">
                  <p className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#8A8177]">
                    Catalog Items ({matchingRows.length})
                  </p>
                  {matchingRows.slice(0, 3).map((row) => (
                    <button
                      key={`prod-${row.productId}`}
                      onClick={() => handleSelectProduct(row.productId)}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left hover:bg-[#F6F2EA]"
                    >
                      <div className="flex items-center gap-2.5">
                        <Package size={16} className="text-[#6B734A]" />
                        <div>
                          <p className="text-sm font-medium text-[#1B1713]">{row.product.name}</p>
                          <p className="text-xs text-[#8A8177]">
                            {row.product.sku || shortUuid(row.productId)} • {row.product.category} • ₹
                            {row.currentPrice.toFixed(2)}
                          </p>
                        </div>
                      </div>
                      <ArrowRight size={14} className="text-[#8A8177]" />
                    </button>
                  ))}
                </div>

                <div>
                  <p className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#8A8177]">
                    Batches ({matchingRows.length})
                  </p>
                  {matchingRows.slice(0, 4).map((row) => {
                    const daysLeft = daysToExpiry(row.product.expiryDate);
                    return (
                      <button
                        key={`batch-${row.productId}`}
                        onClick={() => handleSelectBatch(row.productId)}
                        className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left hover:bg-[#F6F2EA]"
                      >
                        <div className="flex items-center gap-2.5">
                          <Layers size={16} className="text-[#3E2B22]" />
                          <div>
                            <p className="text-sm font-medium text-[#1B1713] flex items-center gap-2">
                              <span className="font-mono">{shortUuid(row.productId)}</span>
                              <span className="text-xs font-normal text-[#6B734A]">
                                ({row.product.name})
                              </span>
                            </p>
                            <p className="text-xs text-[#8A8177]">
                              Expires: {formatDate(row.product.expiryDate)} ({daysLeft} days left) •
                              Qty: {row.quantity}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                            row.pricingStatus === 'EXPIRED'
                              ? 'bg-red-100 text-red-700'
                              : row.pricingStatus === 'Critical' ||
                                row.pricingStatus === 'Near expiry'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-green-100 text-green-800'
                          }`}
                        >
                          {row.pricingStatus}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Header Right Actions */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Quick QR Scan Action Button */}
        <button
          onClick={() => openQRScanner()}
          className="flex h-10 shrink-0 items-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-xl border border-[#D5C6B5] bg-[#EFEAE0] px-3 sm:px-3.5 text-xs font-medium text-[#1B1713] shadow-2xs hover:bg-[#E5DDCF] transition-colors"
          title="Scan Product or Batch QR"
        >
          <QrCode size={16} className="text-[#3E2B22] shrink-0" />
          <span className="hidden sm:inline">Scan QR</span>
          <ChevronDown size={14} className="text-[#7E7469] shrink-0" />
        </button>

        {/* Notifications Shortcut */}
        <button
          onClick={() => navigate('/notifications')}
          className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#3E2B22] hover:bg-[#EADDD0]/50 transition-colors"
          aria-label="View notifications"
        >
          <Bell size={18} />
          {unreadCount > 0 && (
            <span className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#D32F2F] text-[10px] font-bold text-white">
              {unreadCount}
            </span>
          )}
        </button>

        {/* Retailer Profile Pill */}
        <div ref={userDropdownRef} className="relative shrink-0">
          <button
            onClick={() => setUserDropdownOpen(!userDropdownOpen)}
            className="flex shrink-0 items-center gap-2 rounded-full p-1 md:pr-2 hover:bg-[#EADDD0]/50 transition-colors"
            aria-label="Retailer Account Menu"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#3E2B22] text-xs font-semibold text-white">
              R
            </div>
            <span className="hidden text-sm font-medium text-[#1B1713] md:inline">Retailer</span>
            <ChevronDown size={14} className="text-[#7E7469]" />
          </button>

          {userDropdownOpen && (
            <div className="absolute right-0 top-full mt-2 w-56 rounded-2xl border border-[#EADDD0] bg-white p-2 shadow-xl z-50">
              <div className="border-b border-[#F0E6D8] px-3 py-2">
                <p className="text-xs font-semibold text-[#1B1713]">{retailer.name}</p>
                <p className="text-[11px] text-[#8A8177]">Hyperledger Fabric Node Online</p>
              </div>
              <div className="py-1">
                <button
                  onClick={() => {
                    setUserDropdownOpen(false);
                    navigate('/settings');
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-xs text-[#3E2B22] hover:bg-[#F6F2EA]"
                >
                  Store Settings
                </button>
                <button
                  onClick={() => {
                    setUserDropdownOpen(false);
                    navigate('/reports');
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-xs text-[#3E2B22] hover:bg-[#F6F2EA]"
                >
                  Export Reports
                </button>
                <button
                  onClick={async () => {
                    setUserDropdownOpen(false);
                    await logout();
                    navigate('/login');
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-xs text-[#D32F2F] hover:bg-red-50"
                >
                  Switch User / Sign out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
