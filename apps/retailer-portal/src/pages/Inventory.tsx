import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { addDaysISO, formatDate } from '../utils/dateUtils';
import { formatINR, shortUuid } from '../utils/pricing';
import {
  Plus,
  Download,
  Search,
  Eye,
  AlertTriangle,
  X,
} from 'lucide-react';

export const Inventory: React.FC = () => {
  const { inventoryRows, createProductBatch } = useApp();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'lowStock' | 'normal'>('All');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    sku: '',
    name: '',
    category: 'Dairy',
    unit: '1 Unit',
    basePrice: 50,
    quantityOriginal: 40,
    manufacturingDate: addDaysISO(0),
    expiryDate: addDaysISO(14),
    location: 'Main Chiller Bay',
    description: '',
  });

  const categories = [
    'All',
    ...Array.from(
      new Set(inventoryRows.map((r) => r.product.category || 'General'))
    ),
  ];

  const filteredRows = inventoryRows.filter((row) => {
    const q = search.toLowerCase();
    const matchesSearch =
      row.product.name.toLowerCase().includes(q) ||
      (row.product.sku ?? '').toLowerCase().includes(q) ||
      row.productId.toLowerCase().includes(q) ||
      (row.location ?? '').toLowerCase().includes(q);

    const cat = row.product.category || 'General';
    const matchesCategory = selectedCategory === 'All' || cat === selectedCategory;

    const matchesStatus =
      statusFilter === 'All'
        ? true
        : statusFilter === 'lowStock'
        ? row.quantity <= 15
        : row.quantity > 15;

    return matchesSearch && matchesCategory && matchesStatus;
  });

  const handleExportCSV = () => {
    const headers = [
      'Product ID',
      'SKU',
      'Name',
      'Category',
      'Unit',
      'Base Price',
      'Discount %',
      'Current Price',
      'Quantity',
      'Expiry Date',
      'Pricing Status',
    ];
    const rows = inventoryRows.map((r) => [
      r.productId,
      r.product.sku || '',
      `"${r.product.name}"`,
      r.product.category || '',
      r.product.unit,
      r.product.basePrice.toFixed(2),
      r.discountPercent,
      r.currentPrice.toFixed(2),
      r.quantity,
      r.product.expiryDate,
      r.pricingStatus,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `TraceChain_Inventory_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleSubmitNewProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name) return;

    await createProductBatch({
      name: formData.name,
      sku: formData.sku || undefined,
      category: formData.category,
      unit: formData.unit,
      basePrice: Number(formData.basePrice),
      quantityOriginal: Number(formData.quantityOriginal),
      manufacturingDate: formData.manufacturingDate,
      expiryDate: formData.expiryDate,
      location: formData.location,
      description: formData.description || undefined,
    });

    setIsAddModalOpen(false);
    setFormData({
      sku: '',
      name: '',
      category: 'Dairy',
      unit: '1 Unit',
      basePrice: 50,
      quantityOriginal: 40,
      manufacturingDate: addDaysISO(0),
      expiryDate: addDaysISO(14),
      location: 'Main Chiller Bay',
      description: '',
    });
  };

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1B1713] tracking-tight">
            Inventory Management
          </h1>
          <p className="text-sm text-[#7E7469] mt-0.5">
            Real-time stock levels, slab pricing, and Hyperledger Fabric-verified product batches.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleExportCSV}
            className="flex items-center gap-2 rounded-xl border border-[#D5C6B5] bg-white px-3.5 py-2 text-xs font-semibold text-[#1B1713] shadow-2xs hover:bg-[#F6F2EA] transition"
          >
            <Download size={15} />
            <span>Export CSV</span>
          </button>

          <button
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center gap-2 rounded-xl bg-[#3E2B22] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#2A1D17] transition"
          >
            <Plus size={16} />
            <span>Add New Product</span>
          </button>
        </div>
      </div>

      {/* Filters and Search Bar */}
      <div className="rounded-2xl border border-[#EADDD0] bg-white p-4 shadow-2xs flex flex-col md:flex-row gap-4 justify-between items-center">
        <div className="relative w-full md:w-80">
          <Search size={16} className="absolute left-3.5 top-3 text-[#7E7469]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, SKU, UUID or location..."
            className="w-full rounded-xl border border-[#E4D8CA] bg-[#F6F2EA] py-2 pl-9 pr-3 text-xs text-[#1B1713] focus:border-[#6B734A] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[#7E7469] font-medium">Category:</span>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="rounded-xl border border-[#E4D8CA] bg-[#F6F2EA] px-3 py-1.5 text-xs font-medium text-[#1B1713] focus:outline-none"
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-[#7E7469] font-medium">Stock:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'All' | 'lowStock' | 'normal')}
              className="rounded-xl border border-[#E4D8CA] bg-[#F6F2EA] px-3 py-1.5 text-xs font-medium text-[#1B1713] focus:outline-none"
            >
              <option value="All">All Levels</option>
              <option value="normal">Adequate Stock (&gt;15)</option>
              <option value="lowStock">Low Stock Alerts (&le;15)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Inventory Table */}
      <div className="rounded-2xl border border-[#EADDD0] bg-white shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF7F2] border-b border-[#EADDD0] text-[#7E7469] font-semibold">
              <tr>
                <th className="py-3 px-4">Product Name &amp; ID</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Location</th>
                <th className="py-3 px-4 text-right">Current Price</th>
                <th className="py-3 px-4 text-center">Quantity</th>
                <th className="py-3 px-4">Expiry Date</th>
                <th className="py-3 px-4">Pricing Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0E6D8]">
              {filteredRows.map((row) => {
                const isLow = row.quantity <= 15;
                const isExp = row.pricingStatus === 'EXPIRED';
                const isCritOrNear =
                  row.pricingStatus === 'Critical' || row.pricingStatus === 'Near expiry';

                return (
                  <tr key={row.inventoryId} className="hover:bg-[#F6F2EA]/60 transition-colors">
                    <td className="py-3.5 px-4">
                      <div>
                        <span className="font-bold text-[#1B1713] text-sm block">
                          {row.product.name}
                        </span>
                        <span className="font-mono text-[11px] text-[#7E7469]">
                          {shortUuid(row.productId)} {row.product.sku ? `• ${row.product.sku}` : ''}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-[#1B1713] font-medium">
                      {row.product.category || 'General'}
                    </td>
                    <td className="py-3.5 px-4 text-[#7E7469]">{row.location || 'Main Bay'}</td>
                    <td className="py-3.5 px-4 text-right">
                      <span className="font-semibold text-[#1B1713] block">
                        {formatINR(row.currentPrice)}
                      </span>
                      {row.discountPercent > 0 && (
                        <span className="text-[10px] text-[#C2671A] font-semibold">
                          -{row.discountPercent}% from {formatINR(row.product.basePrice)}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <span className="text-sm font-bold text-[#1B1713]">{row.quantity}</span>
                      <span className="text-[11px] text-[#8A8177] ml-1">{row.product.unit}</span>
                      {isLow && (
                        <span className="mt-0.5 inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#C2671A] block">
                          <AlertTriangle size={10} /> Low
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-[#7E7469]">
                      {formatDate(row.product.expiryDate)}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          isExp
                            ? 'bg-[#FDE8E8] border-[#F8B4B4] text-[#D32F2F]'
                            : isCritOrNear
                            ? 'bg-[#FFF3E8] border-[#FFD9B3] text-[#C2671A]'
                            : 'bg-[#EBF3EA] border-[#CCE0C7] text-[#4F7A38]'
                        }`}
                      >
                        {row.pricingStatus}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => navigate(`/inventory/${row.productId}`)}
                          className="flex items-center gap-1 rounded-xl border border-[#D5C6B5] bg-white px-3 py-1.5 font-medium text-[#1B1713] hover:bg-[#F6F2EA] transition"
                        >
                          <Eye size={13} />
                          <span>Details</span>
                        </button>
                        <button
                          onClick={() => navigate(`/receive-stock?productId=${row.productId}`)}
                          className="rounded-xl bg-[#3E2B22] px-2.5 py-1.5 font-semibold text-white hover:bg-[#2A1D17] transition"
                          title="Receive Stock"
                        >
                          + Receive
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal for adding product batch */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl border border-[#EADDD0] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#F0E6D8] pb-3">
              <h2 className="text-lg font-bold text-[#1B1713]">Register New Product Batch</h2>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="rounded-full p-1 text-[#8A8177] hover:bg-[#F6F2EA]"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitNewProduct} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#7E7469] mb-1">
                    Product Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. Buffalo Mozzarella"
                    className="w-full rounded-xl border border-[#D5C6B5] px-3 py-2 text-xs focus:border-[#6B734A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#7E7469] mb-1">SKU</label>
                  <input
                    type="text"
                    value={formData.sku}
                    onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
                    placeholder="e.g. SKU-DRY-010"
                    className="w-full rounded-xl border border-[#D5C6B5] px-3 py-2 text-xs focus:border-[#6B734A] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#7E7469] mb-1">
                    Category
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full rounded-xl border border-[#D5C6B5] px-3 py-2 text-xs focus:outline-none"
                  >
                    <option value="Dairy">Dairy</option>
                    <option value="Beverages">Beverages</option>
                    <option value="Bakery">Bakery</option>
                    <option value="Snacks">Snacks</option>
                    <option value="Produce">Produce</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#7E7469] mb-1">Unit *</label>
                  <input
                    type="text"
                    required
                    value={formData.unit}
                    onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                    placeholder="e.g. 200g Block"
                    className="w-full rounded-xl border border-[#D5C6B5] px-3 py-2 text-xs focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#7E7469] mb-1">
                    Base Price (₹) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={formData.basePrice}
                    onChange={(e) =>
                      setFormData({ ...formData, basePrice: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-[#D5C6B5] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#7E7469] mb-1">
                    Quantity Original *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={formData.quantityOriginal}
                    onChange={(e) =>
                      setFormData({ ...formData, quantityOriginal: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-[#D5C6B5] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#7E7469] mb-1">
                    Location
                  </label>
                  <input
                    type="text"
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    className="w-full rounded-xl border border-[#D5C6B5] px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#7E7469] mb-1">
                    Manufacturing Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={formData.manufacturingDate}
                    onChange={(e) =>
                      setFormData({ ...formData, manufacturingDate: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#D5C6B5] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#7E7469] mb-1">
                    Expiry Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={formData.expiryDate}
                    onChange={(e) => setFormData({ ...formData, expiryDate: e.target.value })}
                    className="w-full rounded-xl border border-[#D5C6B5] px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-[#F0E6D8]">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="rounded-xl border border-[#D5C6B5] px-4 py-2 text-xs font-medium text-[#1B1713] hover:bg-[#F6F2EA]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#3E2B22] px-5 py-2 text-xs font-semibold text-white hover:bg-[#2A1D17]"
                >
                  Register Product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
