import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { PricingSlab, Retailer } from '../types';
import { generateUuid } from '../services/mockStore';
import { shortUuid } from '../utils/pricing';
import {
  Store,
  Tag,
  Users,
  CheckCircle2,
  Trash2,
  Save,
  Server,
} from 'lucide-react';

export const Settings: React.FC = () => {
  const {
    user,
    users,
    retailer,
    updateRetailerProfile,
    pricingSlabs,
    updatePricingSlabs,
    fabricInfo,
    transactions,
  } = useApp();
  const [activeTab, setActiveTab] = useState<'store' | 'pricing' | 'users' | 'blockchain'>(
    'pricing'
  );

  const [storeForm, setStoreForm] = useState<Retailer>(retailer);
  const [slabs, setSlabs] = useState<PricingSlab[]>(pricingSlabs);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const [newSlab, setNewSlab] = useState({
    statusLabel: '',
    category: '',
    minRemainingLife: 0.05,
    maxRemainingLife: 0.15,
    discountPercent: 25,
  });

  useEffect(() => {
    setSlabs(pricingSlabs);
  }, [pricingSlabs]);

  useEffect(() => {
    setStoreForm(retailer);
  }, [retailer]);

  const handleToggleSlab = async (slabId: string) => {
    const updated = slabs.map((s) => (s.slabId === slabId ? { ...s, isActive: !s.isActive } : s));
    setSlabs(updated);
    await updatePricingSlabs(updated);
  };

  const handleAddSlab = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSlab.statusLabel.trim()) return;
    const slab: PricingSlab = {
      slabId: generateUuid(),
      statusLabel: newSlab.statusLabel.trim(),
      category: newSlab.category.trim() || undefined,
      minRemainingLife: Number(newSlab.minRemainingLife),
      maxRemainingLife: Number(newSlab.maxRemainingLife),
      discountPercent: Number(newSlab.discountPercent),
      isActive: true,
    };
    const updated = [...slabs, slab];
    setSlabs(updated);
    await updatePricingSlabs(updated);
    setNewSlab({
      statusLabel: '',
      category: '',
      minRemainingLife: 0.05,
      maxRemainingLife: 0.15,
      discountPercent: 25,
    });
  };

  const handleDeleteSlab = async (slabId: string) => {
    const updated = slabs.filter((s) => s.slabId !== slabId);
    setSlabs(updated);
    await updatePricingSlabs(updated);
  };

  const handleSaveStore = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateRetailerProfile(storeForm);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-5xl mx-auto">
      {/* Title */}
      <div>
        <h1 className="text-2xl font-bold text-[#1B1713] tracking-tight">System Settings</h1>
        <p className="text-sm text-[#7E7469] mt-0.5">
          Store entity configuration, dynamic shelf-life pricing slabs, and Hyperledger Fabric
          network parameters.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap border-b border-[#EADDD0] space-x-6 text-xs font-semibold">
        <button
          onClick={() => setActiveTab('pricing')}
          className={`pb-3 flex items-center gap-1.5 border-b-2 transition ${
            activeTab === 'pricing'
              ? 'border-[#6B734A] text-[#1B1713]'
              : 'border-transparent text-[#7E7469] hover:text-[#1B1713]'
          }`}
        >
          <Tag size={15} />
          <span>Dynamic Expiry Pricing Slabs</span>
        </button>

        <button
          onClick={() => setActiveTab('store')}
          className={`pb-3 flex items-center gap-1.5 border-b-2 transition ${
            activeTab === 'store'
              ? 'border-[#6B734A] text-[#1B1713]'
              : 'border-transparent text-[#7E7469] hover:text-[#1B1713]'
          }`}
        >
          <Store size={15} />
          <span>Retailer Profile</span>
        </button>

        <button
          onClick={() => setActiveTab('users')}
          className={`pb-3 flex items-center gap-1.5 border-b-2 transition ${
            activeTab === 'users'
              ? 'border-[#6B734A] text-[#1B1713]'
              : 'border-transparent text-[#7E7469] hover:text-[#1B1713]'
          }`}
        >
          <Users size={15} />
          <span>Users &amp; Roles</span>
        </button>

        <button
          onClick={() => setActiveTab('blockchain')}
          className={`pb-3 flex items-center gap-1.5 border-b-2 transition ${
            activeTab === 'blockchain'
              ? 'border-[#6B734A] text-[#1B1713]'
              : 'border-transparent text-[#7E7469] hover:text-[#1B1713]'
          }`}
        >
          <Server size={15} />
          <span>Fabric Node Status</span>
        </button>
      </div>

      {/* Tab: Dynamic Pricing Slabs */}
      {activeTab === 'pricing' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#EADDD0] bg-white p-6 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#F0E6D8] pb-4">
              <div>
                <h2 className="text-base font-bold text-[#1B1713]">
                  Shelf-Life Automated Discounting Engine
                </h2>
                <p className="text-xs text-[#7E7469]">
                  Applies dynamic price markdowns based on remaining shelf-life ratio (0.00 to
                  1.00) to prevent wastage.
                </p>
              </div>
              <span className="rounded-full bg-[#EBF3EA] px-3 py-1 text-xs font-bold text-[#4F7A38]">
                FEFO Policy Active
              </span>
            </div>

            <div className="space-y-3">
              {slabs.map((s) => (
                <div
                  key={s.slabId}
                  className={`rounded-2xl border p-4 text-xs transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    s.isActive
                      ? 'border-[#CCE0C7] bg-[#FAF7F2]'
                      : 'border-[#EADDD0] bg-gray-50 opacity-60'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#1B1713] text-sm">{s.statusLabel}</span>
                      <span className="rounded bg-[#3E2B22] px-2 py-0.5 text-[10px] font-bold text-white">
                        {s.discountPercent}% OFF
                      </span>
                      {s.category && (
                        <span className="rounded bg-[#F6F2EA] border border-[#D5C6B5] px-2 py-0.5 text-[10px] font-semibold text-[#7E7469]">
                          {s.category}
                        </span>
                      )}
                    </div>
                    <p className="text-[#7E7469]">
                      Triggered when remaining life ratio is between{' '}
                      <span className="font-mono font-semibold">
                        {Math.round(s.minRemainingLife * 100)}%
                      </span>{' '}
                      and{' '}
                      <span className="font-mono font-semibold">
                        {Math.round(s.maxRemainingLife * 100)}%
                      </span>
                      .
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleToggleSlab(s.slabId)}
                      className={`rounded-xl px-3 py-1.5 font-semibold text-xs transition ${
                        s.isActive
                          ? 'bg-[#4F7A38] text-white shadow-xs'
                          : 'bg-[#D5C6B5] text-[#1B1713]'
                      }`}
                    >
                      {s.isActive ? 'Slab Active' : 'Disabled'}
                    </button>
                    <button
                      onClick={() => handleDeleteSlab(s.slabId)}
                      className="rounded-lg p-1.5 text-[#8A8177] hover:text-red-600 transition"
                      title="Delete Slab"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleAddSlab}
              className="rounded-2xl border border-dashed border-[#D5C6B5] p-4 bg-[#F6F2EA]/50 space-y-3"
            >
              <p className="text-xs font-bold uppercase tracking-wider text-[#7E7469]">
                Add Configurable Pricing Slab
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Status label (e.g. Flash 40%)"
                  value={newSlab.statusLabel}
                  onChange={(e) => setNewSlab({ ...newSlab, statusLabel: e.target.value })}
                  className="rounded-xl border border-[#D5C6B5] bg-white px-3 py-2 text-xs text-[#1B1713] sm:col-span-2"
                />
                <input
                  type="text"
                  placeholder="Category (optional)"
                  value={newSlab.category}
                  onChange={(e) => setNewSlab({ ...newSlab, category: e.target.value })}
                  className="rounded-xl border border-[#D5C6B5] bg-white px-3 py-2 text-xs text-[#1B1713]"
                />
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    max="1"
                    placeholder="Min"
                    value={newSlab.minRemainingLife}
                    onChange={(e) =>
                      setNewSlab({ ...newSlab, minRemainingLife: Number(e.target.value) })
                    }
                    className="w-1/2 rounded-xl border border-[#D5C6B5] bg-white px-2 py-2 text-xs text-[#1B1713]"
                  />
                  <span className="text-xs text-[#7E7469]">-</span>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    max="1"
                    placeholder="Max"
                    value={newSlab.maxRemainingLife}
                    onChange={(e) =>
                      setNewSlab({ ...newSlab, maxRemainingLife: Number(e.target.value) })
                    }
                    className="w-1/2 rounded-xl border border-[#D5C6B5] bg-white px-2 py-2 text-xs text-[#1B1713]"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min="0"
                    max="90"
                    placeholder="%"
                    value={newSlab.discountPercent}
                    onChange={(e) =>
                      setNewSlab({ ...newSlab, discountPercent: Number(e.target.value) })
                    }
                    className="w-1/2 rounded-xl border border-[#D5C6B5] bg-white px-2 py-2 text-xs text-[#1B1713]"
                  />
                  <button
                    type="submit"
                    className="w-1/2 rounded-xl bg-[#3E2B22] text-xs font-semibold text-white hover:bg-[#2A1D17]"
                  >
                    + Add
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Tab: Retailer Profile */}
      {activeTab === 'store' && (
        <form
          onSubmit={handleSaveStore}
          className="rounded-2xl border border-[#EADDD0] bg-white p-6 shadow-2xs space-y-4"
        >
          <div className="border-b border-[#F0E6D8] pb-3">
            <h2 className="text-base font-bold text-[#1B1713]">Retailer Profile</h2>
            <p className="text-xs text-[#7E7469]">
              Official retailer entity fields synced with Hyperledger Fabric MSP records.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-[#7E7469] mb-1">Retailer Name</label>
              <input
                type="text"
                required
                value={storeForm.name}
                onChange={(e) => setStoreForm({ ...storeForm, name: e.target.value })}
                className="w-full rounded-xl border border-[#D5C6B5] p-2.5 text-xs text-[#1B1713]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#7E7469] mb-1">Retailer UUID</label>
              <input
                type="text"
                readOnly
                value={storeForm.retailerId}
                className="w-full rounded-xl border border-[#E4D8CA] bg-[#FAF7F2] p-2.5 text-xs font-mono text-[#7E7469]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#7E7469] mb-1">Contact Email</label>
              <input
                type="email"
                value={storeForm.contactEmail || ''}
                onChange={(e) => setStoreForm({ ...storeForm, contactEmail: e.target.value })}
                className="w-full rounded-xl border border-[#D5C6B5] p-2.5 text-xs text-[#1B1713]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#7E7469] mb-1">Contact Number</label>
              <input
                type="text"
                value={storeForm.contactNumber || ''}
                onChange={(e) => setStoreForm({ ...storeForm, contactNumber: e.target.value })}
                className="w-full rounded-xl border border-[#D5C6B5] p-2.5 text-xs font-mono text-[#1B1713]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-[#7E7469] mb-1">Store Address</label>
              <input
                type="text"
                value={storeForm.address || ''}
                onChange={(e) => setStoreForm({ ...storeForm, address: e.target.value })}
                className="w-full rounded-xl border border-[#D5C6B5] p-2.5 text-xs text-[#1B1713]"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-[#F0E6D8]">
            {savedSuccess ? (
              <span className="text-xs font-bold text-[#4F7A38]">
                Retailer profile updated successfully.
              </span>
            ) : (
              <span />
            )}
            <button
              type="submit"
              className="flex items-center gap-2 rounded-xl bg-[#3E2B22] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#2A1D17]"
            >
              <Save size={14} />
              <span>Save Changes</span>
            </button>
          </div>
        </form>
      )}

      {/* Tab: Users & Roles */}
      {activeTab === 'users' && (
        <div className="rounded-2xl border border-[#EADDD0] bg-white p-6 shadow-2xs space-y-4">
          <div className="border-b border-[#F0E6D8] pb-3">
            <h2 className="text-base font-bold text-[#1B1713]">Registered Consortium Users</h2>
            <p className="text-xs text-[#7E7469]">
              Verified participants across Manufacturer, Supplier, Carrier, and Retailer roles.
            </p>
          </div>

          <div className="space-y-3">
            {users.map((u) => {
              const isCurrent = u.userId === user.userId;

              return (
                <div
                  key={u.userId}
                  className={`rounded-2xl border p-4 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    isCurrent
                      ? 'border-[#6B734A] bg-[#FAF7F2]'
                      : 'border-[#EADDD0] bg-white'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#1B1713] text-sm">{u.name}</span>
                      <span className="rounded-full bg-[#F6F2EA] border border-[#D5C6B5] px-2 py-0.2 text-[10px] font-bold text-[#3E2B22]">
                        {u.role}
                      </span>
                      {isCurrent && (
                        <span className="rounded-full bg-[#EBF3EA] px-2 py-0.2 text-[10px] font-bold text-[#4F7A38]">
                          ACTIVE SESSION
                        </span>
                      )}
                    </div>
                    <p className="text-[#7E7469] mt-0.5">
                      {u.email} • {u.organization || 'TraceChain Participant'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-[#8A8177]">
                      {shortUuid(u.userId)}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        u.status === 'ACTIVE'
                          ? 'bg-[#EBF3EA] text-[#4F7A38]'
                          : 'bg-stone-100 text-stone-700'
                      }`}
                    >
                      {u.status}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab: Blockchain Fabric Node */}
      {activeTab === 'blockchain' && (
        <div className="rounded-2xl border border-[#EADDD0] bg-white p-6 shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-[#F0E6D8] pb-3">
            <div>
              <h2 className="text-base font-bold text-[#1B1713]">
                Hyperledger Fabric Gateway Status
              </h2>
              <p className="text-xs text-[#7E7469]">
                Federated supply chain consortium network connection.
              </p>
            </div>
            <div className="flex items-center gap-1.5 rounded-full bg-[#EBF3EA] px-3 py-1 text-xs font-bold text-[#4F7A38]">
              <CheckCircle2 size={15} />
              <span>{fabricInfo?.connected ? 'Gateway Online' : 'Connecting...'}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
            <div className="rounded-xl bg-[#FAF7F2] p-3 border border-[#EADDD0] space-y-1">
              <span className="font-sans text-[#7E7469] font-semibold text-[11px] block">
                Channel Name:
              </span>
              <span className="font-bold text-[#1B1713]">{fabricInfo?.channel || '—'}</span>
            </div>
            <div className="rounded-xl bg-[#FAF7F2] p-3 border border-[#EADDD0] space-y-1">
              <span className="font-sans text-[#7E7469] font-semibold text-[11px] block">
                Smart Contract (Chaincode):
              </span>
              <span className="font-bold text-[#1B1713]">
                {fabricInfo ? `${fabricInfo.chaincode} v${fabricInfo.chaincodeVersion}` : '—'}
              </span>
            </div>
            <div className="rounded-xl bg-[#FAF7F2] p-3 border border-[#EADDD0] space-y-1">
              <span className="font-sans text-[#7E7469] font-semibold text-[11px] block">
                Organization MSP ID:
              </span>
              <span className="font-bold text-[#1B1713]">{fabricInfo?.mspId || '—'}</span>
            </div>
            <div className="rounded-xl bg-[#FAF7F2] p-3 border border-[#EADDD0] space-y-1">
              <span className="font-sans text-[#7E7469] font-semibold text-[11px] block">
                Peer Node Endpoint:
              </span>
              <span className="font-bold text-[#1B1713]">{fabricInfo?.peerEndpoint || '—'}</span>
            </div>
            <div className="rounded-xl bg-[#FAF7F2] p-3 border border-[#EADDD0] space-y-1">
              <span className="font-sans text-[#7E7469] font-semibold text-[11px] block">
                Confirmed Ledger Transactions:
              </span>
              <span className="font-bold text-[#4F7A38]">
                {fabricInfo ? fabricInfo.totalConfirmedTransactions : transactions.length}
              </span>
            </div>
            <div className="rounded-xl bg-[#FAF7F2] p-3 border border-[#EADDD0] space-y-1">
              <span className="font-sans text-[#7E7469] font-semibold text-[11px] block">
                Gateway Mode:
              </span>
              <span className="font-bold text-[#3E2B22]">{fabricInfo?.mode || '—'}</span>
            </div>
          </div>

          <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 leading-relaxed">
            <span className="font-bold block mb-1">Data Separation &amp; Security Boundary:</span>
            Operational records are persisted in PostgreSQL, while cryptographic transaction IDs,
            block hashes, and smart-contract commit statuses are anchored on the immutable
            Hyperledger Fabric ledger.
          </div>
        </div>
      )}
    </div>
  );
};
