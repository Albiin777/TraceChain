import React, { useState } from 'react';
import type { PortalProduct, PortalUser } from '../types';
import { RoleGuard } from '../components/RoleGuard';
import { formatProductStatus, formatRoleLabel, shortUuid } from '../utils/formatters';
import {
  Boxes,
  Search,
  Filter,
  QrCode,
  ArrowRight,
} from 'lucide-react';

interface ProductsViewProps {
  products: PortalProduct[];
  currentUser: PortalUser;
  onOpenQR: (product: PortalProduct) => void;
  onOpenProductDetails: (product: PortalProduct) => void;
  onNavigateToRegister?: () => void;
  onNavigateHome?: () => void;
}

export const ProductsView: React.FC<ProductsViewProps> = ({
  products,
  currentUser,
  onOpenQR,
  onOpenProductDetails,
  onNavigateToRegister,
  onNavigateHome,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const categories = ['all', 'Pharmaceuticals', 'Food & Beverage', 'Electronics & Materials', 'Chemicals'];

  const filteredProducts = products.filter((p) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      p.name.toLowerCase().includes(q) ||
      p.productId.toLowerCase().includes(q) ||
      (p.sku || '').toLowerCase().includes(q);
    const matchesCategory = categoryFilter === 'all' || p.category === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  return (
    <RoleGuard
      allowedRoles={['MANUFACTURER', 'SUPPLIER', 'CARRIER', 'RETAILER', 'ADMIN']}
      sectionName="Product Catalog"
      onNavigateHome={onNavigateHome}
    >
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#DDD4C8]">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#1B1713] flex items-center gap-2">
              <Boxes className="w-5 h-5 text-[#747E67]" />
              Product Catalog & Digital Identifiers (FR-16)
            </h1>
            <p className="text-xs text-[#837A72] mt-0.5">
              Registered products with scannable QR matrix codes and immutable origin manufacturing profiles
            </p>
          </div>

          {currentUser.role === 'MANUFACTURER' && onNavigateToRegister && (
            <button
              onClick={onNavigateToRegister}
              className="py-2 px-4 text-xs font-semibold text-[#FFFFFF] bg-[#747E67] hover:bg-[#5E6752] rounded-md transition-colors"
            >
              Register New Product
            </button>
          )}
        </div>

        {/* Filter Bar */}
        <div className="bg-[#FFFFFF] px-4 py-3 rounded-lg border border-[#DDD4C8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-[#837A72] absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search by product name, SKU, or Product ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-[#DDD4C8] rounded-md bg-[#F6F2EA]/40 text-[#1B1713] focus:outline-hidden focus:ring-1 focus:ring-[#747E67]"
            />
          </div>

          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-[#837A72]" />
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="text-xs border border-[#DDD4C8] rounded-md px-2.5 py-1.5 bg-[#FFFFFF] text-[#1B1713] focus:outline-hidden"
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c === 'all' ? 'All Categories' : c}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredProducts.length === 0 ? (
          <div className="bg-[#FFFFFF] p-16 text-center rounded-lg border border-[#DDD4C8]">
            <Boxes className="w-8 h-8 text-[#837A72] mx-auto mb-2" />
            <h3 className="text-sm font-semibold text-[#1B1713]">No products match criteria</h3>
            <p className="text-xs text-[#837A72] max-w-sm mx-auto mt-1">
              Try adjusting search terms or register new products through the Manufacturer portal.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {filteredProducts.map((product) => (
              <div
                key={product.productId}
                className="bg-[#FFFFFF] rounded-lg border border-[#DDD4C8] hover:border-[#837A72] transition-colors flex flex-col justify-between divide-y divide-[#EADDD0]"
              >
                <div className="p-5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <span className="text-[11px] font-semibold text-[#747E67] uppercase tracking-wider block">
                        {product.category || 'General'}
                      </span>
                      <h3 className="text-sm font-semibold text-[#1B1713] leading-snug">
                        {product.name}
                      </h3>
                    </div>
                    <button
                      onClick={() => onOpenQR(product)}
                      className="p-1.5 text-[#3E2B22] hover:text-[#1B1713] hover:bg-[#F6F2EA] rounded-md border border-[#DDD4C8] transition-colors shrink-0"
                      title="View QR Code"
                    >
                      <QrCode className="w-4 h-4 text-[#747E67]" />
                    </button>
                  </div>

                  <div className="font-mono text-[11px] text-[#837A72]">
                    {shortUuid(product.productId)} · SKU: {product.sku || '—'}
                  </div>

                  <p className="text-xs text-[#3E2B22] line-clamp-2 leading-relaxed">
                    {product.description || 'Verified on TraceChain ledger.'}
                  </p>
                </div>

                <div className="px-5 py-3 text-[11px] text-[#837A72] space-y-1.5 bg-[#F6F2EA]/35">
                  <div className="flex items-center justify-between gap-2">
                    <span>Batch / Mfg</span>
                    <span className="font-mono text-[#1B1713] tabular-nums">
                      #{product.manufacturingDetails.batchNumber} · {product.manufacturingDate}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>Current Custody</span>
                    <span className="text-[#3E2B22] font-medium text-right truncate max-w-[180px]">
                      {product.currentHolderOrg} ({formatRoleLabel(product.currentHolderRole)})
                    </span>
                  </div>
                </div>

                <div className="px-5 py-3 flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[#837A72] capitalize">
                    {formatProductStatus(product.status)}
                  </span>
                  <button
                    onClick={() => onOpenProductDetails(product)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#747E67] hover:text-[#3E2B22]"
                  >
                    Full Details
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </RoleGuard>
  );
};
