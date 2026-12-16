import React, { useState } from 'react';
import type {
  OrgApprovalStatus,
  OrgDocument,
  Organization,
  PortalUser,
} from '../types';
import { portalService } from '../services/portalService';
import { RoleGuard } from '../components/RoleGuard';
import { formatRoleLabel } from '../utils/formatters';
import {
  ShieldCheck,
  Building2,
  Clock,
  CheckCircle2,
  AlertCircle,
  XCircle,
  Lock,
  Search,
  FileText,
  Eye,
  Check,
  Send,
  Award,
  FileCheck2,
  History,
  RotateCcw,
} from 'lucide-react';

interface AdminPortalViewProps {
  currentUser: PortalUser;
  onRefreshData?: () => void;
  onNavigateHome?: () => void;
}

export const AdminPortalView: React.FC<AdminPortalViewProps> = ({
  currentUser,
  onRefreshData,
  onNavigateHome,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'queue' | 'registry' | 'audit'>('queue');
  const [organizations, setOrganizations] = useState<Organization[]>(() =>
    portalService.getOrganizations()
  );
  const [selectedOrgId, setSelectedOrgId] = useState<string>('TC-ORG-001');
  const [queueFilter, setQueueFilter] = useState<
    'all' | 'pending_review' | 'more_info_required' | 'approved' | 'rejected' | 'suspended'
  >('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals for actions
  const [actionModal, setActionModal] = useState<{
    type: 'approve' | 'reject' | 'correct' | 'suspend' | null;
    org: Organization | null;
  }>({ type: null, org: null });

  const [rejectReason, setRejectReason] = useState('');
  const [correctionNotes, setCorrectionNotes] = useState('');
  const [suspensionReason, setSuspensionReason] = useState('');
  const [validityMonths, setValidityMonths] = useState(12);
  const [actionNotes, setActionNotes] = useState('');
  const [previewDoc, setPreviewDoc] = useState<OrgDocument | null>(null);

  const refreshList = () => {
    const orgs = portalService.getOrganizations();
    setOrganizations(orgs);
    if (onRefreshData) onRefreshData();
  };

  const selectedOrg = organizations.find((o) => o.id === selectedOrgId) || organizations[0];

  // Metric counts
  const totalCount = organizations.length;
  const pendingCount = organizations.filter((o) => o.status === 'pending_review').length;
  const correctionsCount = organizations.filter((o) => o.status === 'more_info_required').length;
  const approvedCount = organizations.filter((o) => o.status === 'approved').length;
  const rejectedCount = organizations.filter((o) => o.status === 'rejected').length;
  const suspendedCount = organizations.filter((o) => o.status === 'suspended').length;

  // Filtered queue
  const filteredQueue = organizations.filter((org) => {
    if (queueFilter !== 'all' && org.status !== queueFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        org.name.toLowerCase().includes(q) ||
        org.id.toLowerCase().includes(q) ||
        org.applicantName.toLowerCase().includes(q) ||
        (org.gstNumber && org.gstNumber.toLowerCase().includes(q))
      );
    }
    return true;
  });

  // Action handlers
  const handleApprove = () => {
    if (!actionModal.org) return;
    portalService.approveOrganization(
      actionModal.org.id,
      currentUser.name,
      validityMonths,
      actionNotes
    );
    setActionModal({ type: null, org: null });
    setActionNotes('');
    refreshList();
  };

  const handleReject = () => {
    if (!actionModal.org || !rejectReason.trim()) return;
    portalService.rejectOrganization(actionModal.org.id, rejectReason.trim(), currentUser.name);
    setActionModal({ type: null, org: null });
    setRejectReason('');
    refreshList();
  };

  const handleRequestCorrections = () => {
    if (!actionModal.org || !correctionNotes.trim()) return;
    portalService.requestCorrections(actionModal.org.id, correctionNotes.trim(), currentUser.name);
    setActionModal({ type: null, org: null });
    setCorrectionNotes('');
    refreshList();
  };

  const handleSuspend = () => {
    if (!actionModal.org || !suspensionReason.trim()) return;
    portalService.suspendOrganization(actionModal.org.id, suspensionReason.trim(), currentUser.name);
    setActionModal({ type: null, org: null });
    setSuspensionReason('');
    refreshList();
  };

  const handleReinstate = (orgId: string) => {
    portalService.reinstateOrganization(orgId, currentUser.name);
    refreshList();
  };

  const getStatusBadge = (status: OrgApprovalStatus) => {
    switch (status) {
      case 'pending_review':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-[#EADDD0] text-[#3E2B22]">
            <Clock className="w-3 h-3 text-[#3E2B22]" />
            Pending Review
          </span>
        );
      case 'more_info_required':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-[#EADDD0] text-[#3E2B22] border border-[#837A72]">
            <AlertCircle className="w-3 h-3 text-[#3E2B22]" />
            Corrections Required
          </span>
        );
      case 'approved':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-[#A9D1AB] text-[#1B1713]">
            <CheckCircle2 className="w-3 h-3 text-[#1B1713]" />
            Certified & Approved
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-[#3E2B22] text-[#F6F2EA]">
            <XCircle className="w-3 h-3 text-[#F6F2EA]" />
            Rejected
          </span>
        );
      case 'suspended':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-[#3E2B22] text-[#F6F2EA]">
            <Lock className="w-3 h-3 text-[#F6F2EA]" />
            Suspended
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <RoleGuard
      allowedRoles={['ADMIN']}
      sectionName="Central Verification & Approval Portal"
      onNavigateHome={onNavigateHome}
    >
      <div className="space-y-6 pb-12">
        {/* Unboxed Admin Portal Header + Underline Navigation */}
        <div className="space-y-4 border-b border-[#DDD4C8]">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#1B1713]">
              Central Verification & Approval Portal
            </h1>
            <p className="text-xs text-[#837A72] mt-0.5">
              Organization KYC compliance review, statutory registry checks, and role certification
            </p>
          </div>

          <div className="flex items-center gap-6 overflow-x-auto text-xs font-medium -mb-px">
            <button
              onClick={() => setActiveTab('queue')}
              className={`pb-2.5 border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === 'queue'
                  ? 'border-[#3E2B22] text-[#1B1713] font-semibold'
                  : 'border-transparent text-[#837A72] hover:text-[#1B1713]'
              }`}
            >
              <span>Review Workspace</span>
              {pendingCount > 0 && (
                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[#3E2B22] text-[#F6F2EA]">
                  {pendingCount}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab('overview')}
              className={`pb-2.5 border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'overview'
                  ? 'border-[#3E2B22] text-[#1B1713] font-semibold'
                  : 'border-transparent text-[#837A72] hover:text-[#1B1713]'
              }`}
            >
              Overview Metrics
            </button>
            <button
              onClick={() => setActiveTab('registry')}
              className={`pb-2.5 border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'registry'
                  ? 'border-[#3E2B22] text-[#1B1713] font-semibold'
                  : 'border-transparent text-[#837A72] hover:text-[#1B1713]'
              }`}
            >
              Certified Registry ({approvedCount})
            </button>
            <button
              onClick={() => setActiveTab('audit')}
              className={`pb-2.5 border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'audit'
                  ? 'border-[#3E2B22] text-[#1B1713] font-semibold'
                  : 'border-transparent text-[#837A72] hover:text-[#1B1713]'
              }`}
            >
              Audit Trail
            </button>
          </div>
        </div>

        {/* ================= TAB 1: OVERVIEW METRICS ================= */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-[#EADDD0]">
              <div className="p-4">
                <span className="text-[11px] font-medium text-[#837A72]">Total Registered</span>
                <div className="text-2xl font-bold font-mono tabular-nums text-[#1B1713] mt-1">{totalCount}</div>
                <span className="text-[10px] text-[#837A72] mt-0.5 block">All organization dossiers</span>
              </div>
              <div className="p-4">
                <span className="text-[11px] font-medium text-[#3E2B22]">Pending Review</span>
                <div className="text-2xl font-bold font-mono tabular-nums text-[#3E2B22] mt-1">{pendingCount}</div>
                <span className="text-[10px] text-[#837A72] mt-0.5 block">Awaiting compliance audit</span>
              </div>
              <div className="p-4">
                <span className="text-[11px] font-medium text-[#837A72]">Corrections Needed</span>
                <div className="text-2xl font-bold font-mono tabular-nums text-[#3E2B22] mt-1">{correctionsCount}</div>
                <span className="text-[10px] text-[#837A72] mt-0.5 block">Applicant amendments</span>
              </div>
              <div className="p-4">
                <span className="text-[11px] font-medium text-[#747E67]">Certified Active</span>
                <div className="text-2xl font-bold font-mono tabular-nums text-[#747E67] mt-1">{approvedCount}</div>
                <span className="text-[10px] text-[#837A72] mt-0.5 block">Operating on ledger</span>
              </div>
              <div className="p-4">
                <span className="text-[11px] font-medium text-[#837A72]">Suspended Nodes</span>
                <div className="text-2xl font-bold font-mono tabular-nums text-[#3E2B22] mt-1">{suspendedCount}</div>
                <span className="text-[10px] text-[#837A72] mt-0.5 block">Revoked access</span>
              </div>
              <div className="p-4">
                <span className="text-[11px] font-medium text-[#837A72]">Rejected</span>
                <div className="text-2xl font-bold font-mono tabular-nums text-[#1B1713] mt-1">{rejectedCount}</div>
                <span className="text-[10px] text-[#837A72] mt-0.5 block">Failed compliance</span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg overflow-hidden">
                <div className="px-5 py-3.5 bg-[#F6F2EA] border-b border-[#EADDD0]">
                  <h3 className="text-xs font-bold text-[#1B1713] uppercase tracking-wider flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#747E67]" />
                    Organization Verification Policy
                  </h3>
                </div>
                <div className="p-5 space-y-3">
                  <p className="text-xs text-[#837A72] leading-relaxed">
                    TraceChain requires administrative verification before granting operational portal access. An applicant&apos;s selected role is treated as a request until business credentials (GSTIN, Corporate CIN, Trade/Industry Licenses, and Transport Permits) are reviewed and approved.
                  </p>
                  <div className="pt-3 border-t border-[#EADDD0] text-[11px] text-[#3E2B22] space-y-1.5">
                    <div>✓ <strong>Fabric Identity Separation:</strong> Private keys remain off-chain and secured.</div>
                    <div>✓ <strong>Revocation Enforced:</strong> Suspended organizations are blocked immediately.</div>
                    <div>✓ <strong>Non-Repudiation:</strong> All approvals recorded with reviewer signature.</div>
                  </div>
                </div>
              </div>

              <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg overflow-hidden">
                <div className="px-5 py-3.5 bg-[#F6F2EA] border-b border-[#EADDD0]">
                  <h3 className="text-xs font-bold text-[#1B1713] uppercase tracking-wider flex items-center gap-2">
                    <History className="w-4 h-4 text-[#747E67]" />
                    Recent Compliance Audit Activity
                  </h3>
                </div>
                <div className="divide-y divide-[#EADDD0] text-xs">
                  {organizations.slice(0, 4).map((org) => {
                    const latestAudit = org.auditTrail[0];
                    return (
                      <div key={org.id} className="px-5 py-3 flex items-center justify-between gap-3">
                        <div>
                          <div className="font-semibold text-[#1B1713]">{org.name}</div>
                          <div className="text-[10px] text-[#837A72] mt-0.5">
                            {latestAudit?.action || 'UPDATED'} · {latestAudit?.actor || 'Admin'}
                          </div>
                        </div>
                        <div className="shrink-0">{getStatusBadge(org.status)}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 2: APPLICATION REVIEW WORKSPACE ================= */}
        {activeTab === 'queue' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Applications Directory */}
            <div className="lg:col-span-5 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg overflow-hidden">
              <div className="p-3 bg-[#F6F2EA] border-b border-[#DDD4C8] space-y-2.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-[#837A72]" />
                  <input
                    type="text"
                    placeholder="Search by name, Org ID, or GST..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg text-[#1B1713] focus:outline-hidden focus:ring-1 focus:ring-[#747E67]"
                  />
                </div>

                <div className="flex items-center gap-1 overflow-x-auto text-xs pb-0.5">
                  {(['all', 'pending_review', 'more_info_required', 'approved', 'suspended'] as const).map((st) => (
                    <button
                      key={st}
                      onClick={() => setQueueFilter(st)}
                      className={`px-2 py-1 rounded text-[11px] whitespace-nowrap font-medium transition-colors ${
                        queueFilter === st
                          ? 'bg-[#3E2B22] text-[#F6F2EA]'
                          : 'bg-[#FFFFFF] text-[#837A72] hover:text-[#1B1713] border border-[#DDD4C8]'
                      }`}
                    >
                      {st === 'all'
                        ? 'All'
                        : st === 'pending_review'
                        ? 'Pending'
                        : st === 'more_info_required'
                        ? 'Corrections'
                        : st === 'approved'
                        ? 'Approved'
                        : 'Suspended'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-[#EADDD0] max-h-[700px] overflow-y-auto">
                {filteredQueue.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#837A72]">
                    No organization applications found matching criteria.
                  </div>
                ) : (
                  filteredQueue.map((org) => {
                    const isSelected = org.id === selectedOrg?.id;
                    return (
                      <div
                        key={org.id}
                        onClick={() => setSelectedOrgId(org.id)}
                        className={`p-3.5 cursor-pointer transition-colors border-l-2 ${
                          isSelected
                            ? 'border-l-[#747E67] bg-[#F6F2EA]'
                            : 'border-l-transparent hover:bg-[#F6F2EA]/50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-[10px]">
                              <span className="font-mono font-semibold text-[#3E2B22]">{org.id}</span>
                              <span className="text-[#837A72]">·</span>
                              <span className="font-semibold text-[#747E67] uppercase tracking-wide">
                                {formatRoleLabel(org.role)}
                              </span>
                            </div>
                            <h4 className="text-xs font-bold text-[#1B1713] truncate mt-0.5">
                              {org.name}
                            </h4>
                            <p className="text-[11px] text-[#837A72] truncate">
                              {org.applicantName} · {org.city}, {org.state}
                            </p>
                          </div>
                          <div className="shrink-0">{getStatusBadge(org.status)}</div>
                        </div>

                        <div className="mt-2 flex items-center justify-between text-[10px] text-[#837A72] font-mono tabular-nums">
                          <span>{org.documents.length} credentials attached</span>
                          <span>{new Date(org.submittedAt).toLocaleDateString()}</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Column: Detailed Review Workspace */}
            <div className="lg:col-span-7">
              {selectedOrg ? (
                <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg divide-y divide-[#EADDD0]">
                  <div className="px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-mono text-[#837A72]">
                        {selectedOrg.id} · Requested Role:{' '}
                        <strong className="text-[#1B1713] font-sans">
                          {formatRoleLabel(selectedOrg.role)}
                        </strong>{' '}
                        · {selectedOrg.industrySector}
                      </div>
                      <h2 className="text-base font-bold text-[#1B1713] mt-0.5">{selectedOrg.name}</h2>
                    </div>
                    <div className="shrink-0">{getStatusBadge(selectedOrg.status)}</div>
                  </div>

                  {/* Review Action Toolbar */}
                  <div className="px-6 py-3.5 bg-[#F6F2EA] flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#3E2B22]">
                      Compliance Verification Actions
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {selectedOrg.status !== 'approved' && (
                        <button
                          onClick={() => setActionModal({ type: 'approve', org: selectedOrg })}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#747E67] hover:bg-[#5E6752] text-xs font-semibold text-[#FFFFFF] transition-colors cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve & Certify</span>
                        </button>
                      )}

                      {selectedOrg.status !== 'more_info_required' && selectedOrg.status !== 'approved' && (
                        <button
                          onClick={() => setActionModal({ type: 'correct', org: selectedOrg })}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#EADDD0] hover:bg-[#DDD4C8] text-xs font-semibold text-[#3E2B22] border border-[#837A72] transition-colors cursor-pointer"
                        >
                          <AlertCircle className="w-3.5 h-3.5" />
                          <span>Request Corrections</span>
                        </button>
                      )}

                      {selectedOrg.status !== 'rejected' && selectedOrg.status !== 'approved' && (
                        <button
                          onClick={() => setActionModal({ type: 'reject', org: selectedOrg })}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FFFFFF] hover:bg-[#EADDD0] text-xs font-semibold text-[#3E2B22] border border-[#DDD4C8] transition-colors cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      )}

                      {selectedOrg.status === 'approved' && (
                        <button
                          onClick={() => setActionModal({ type: 'suspend', org: selectedOrg })}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#3E2B22] hover:bg-[#1B1713] text-xs font-semibold text-[#F6F2EA] transition-colors cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>Suspend Organization</span>
                        </button>
                      )}

                      {selectedOrg.status === 'suspended' && (
                        <button
                          onClick={() => handleReinstate(selectedOrg.id)}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#747E67] text-xs font-semibold text-[#FFFFFF] transition-colors cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Lift Suspension</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Statutory Registration & Address Details */}
                  <div className="px-6 py-5 space-y-3">
                    <h3 className="text-xs font-bold text-[#1B1713] uppercase tracking-wider flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-[#747E67]" />
                      Enterprise Identification & Statutory Credentials
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-xs pt-1">
                      <div>
                        <span className="text-[#837A72] block text-[10px]">Legal Entity Name</span>
                        <strong className="text-[#1B1713]">{selectedOrg.name}</strong>
                      </div>
                      <div>
                        <span className="text-[#837A72] block text-[10px]">GSTIN Identifier</span>
                        <strong className="font-mono text-[#3E2B22]">{selectedOrg.gstNumber || 'N/A'}</strong>
                      </div>
                      <div>
                        <span className="text-[#837A72] block text-[10px]">Applicant & Contact</span>
                        <span className="text-[#1B1713]">
                          {selectedOrg.applicantName} ({selectedOrg.email})
                        </span>
                      </div>
                      <div>
                        <span className="text-[#837A72] block text-[10px]">Phone Contact</span>
                        <span className="text-[#1B1713] font-mono">{selectedOrg.phone}</span>
                      </div>
                      <div className="sm:col-span-2">
                        <span className="text-[#837A72] block text-[10px]">Operating Facility / Hub Address</span>
                        <span className="text-[#1B1713]">{selectedOrg.facilityLocation}</span>
                      </div>
                      {selectedOrg.tradeLicense && (
                        <div>
                          <span className="text-[#837A72] block text-[10px]">Trade / Industry License No</span>
                          <strong className="font-mono text-[#3E2B22]">{selectedOrg.tradeLicense}</strong>
                        </div>
                      )}
                      {selectedOrg.transportPermit && (
                        <div>
                          <span className="text-[#837A72] block text-[10px]">National Carriage Transport Permit</span>
                          <strong className="font-mono text-[#3E2B22]">{selectedOrg.transportPermit}</strong>
                        </div>
                      )}
                      {selectedOrg.shopRegistration && (
                        <div>
                          <span className="text-[#837A72] block text-[10px]">Shop & Establishment Act Reg</span>
                          <strong className="font-mono text-[#3E2B22]">{selectedOrg.shopRegistration}</strong>
                        </div>
                      )}
                      {selectedOrg.cinNumber && (
                        <div>
                          <span className="text-[#837A72] block text-[10px]">Corporate CIN / LLPIN</span>
                          <strong className="font-mono text-[#3E2B22]">{selectedOrg.cinNumber}</strong>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Simulated External Verification Lookups */}
                  <div className="px-6 py-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold text-[#1B1713] uppercase tracking-wider flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#747E67]" />
                        Simulated Official Registry Lookups
                      </h3>
                      <span className="text-[10px] font-mono text-[#837A72]">Demo Verification</span>
                    </div>

                    <div className="border border-[#DDD4C8] rounded-lg divide-y divide-[#EADDD0]">
                      {selectedOrg.simulatedRegistry.gstin && (
                        <div className="p-3.5 text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[#1B1713]">
                              GST Portal Taxpayer Search [Simulated]
                            </span>
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#A9D1AB] text-[#1B1713] font-bold">
                              ACTIVE
                            </span>
                          </div>
                          <p className="text-[11px] text-[#837A72]">
                            Taxpayer: <strong className="text-[#1B1713]">{selectedOrg.simulatedRegistry.gstin.legalName}</strong> ({selectedOrg.simulatedRegistry.gstin.taxpayerType})
                          </p>
                          <p className="text-[11px] text-[#837A72]">
                            Principal Place: {selectedOrg.simulatedRegistry.gstin.principalPlace}
                          </p>
                        </div>
                      )}

                      {selectedOrg.simulatedRegistry.mca && (
                        <div className="p-3.5 text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[#1B1713]">
                              Corporate Registration Check [Demo]
                            </span>
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#A9D1AB] text-[#1B1713] font-bold">
                              {selectedOrg.simulatedRegistry.mca.status.toUpperCase()}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#837A72]">
                            Entity: <strong className="text-[#1B1713]">{selectedOrg.simulatedRegistry.mca.companyName}</strong> ({selectedOrg.simulatedRegistry.mca.rocOffice})
                          </p>
                        </div>
                      )}

                      {selectedOrg.simulatedRegistry.transport && (
                        <div className="p-3.5 text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[#1B1713]">
                              Parivahan Commercial Transport Registry [Simulated]
                            </span>
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#A9D1AB] text-[#1B1713] font-bold">
                              FLEET: {selectedOrg.simulatedRegistry.transport.fleetCount}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#837A72]">
                            Permit: <strong className="text-[#1B1713]">{selectedOrg.simulatedRegistry.transport.permitNumber}</strong> ({selectedOrg.simulatedRegistry.transport.vehicleCategory})
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Attached Documents Table */}
                  <div className="px-6 py-5 space-y-3">
                    <h3 className="text-xs font-bold text-[#1B1713] uppercase tracking-wider flex items-center gap-1.5">
                      <FileCheck2 className="w-3.5 h-3.5 text-[#747E67]" />
                      Uploaded Business Credentials ({selectedOrg.documents.length})
                    </h3>

                    <div className="border border-[#DDD4C8] rounded-lg divide-y divide-[#EADDD0]">
                      {selectedOrg.documents.map((doc) => (
                        <div
                          key={doc.id}
                          className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <FileText className="w-4 h-4 text-[#747E67] shrink-0" />
                            <div className="truncate">
                              <div className="font-semibold text-[#1B1713] truncate">{doc.title}</div>
                              <div className="text-[10px] font-mono text-[#837A72]">
                                {doc.fileName} · {doc.fileSize} · {new Date(doc.uploadedAt).toLocaleDateString()}
                              </div>
                            </div>
                          </div>

                          <button
                            onClick={() => setPreviewDoc(doc)}
                            className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#EADDD0] hover:bg-[#DDD4C8] text-[11px] font-medium text-[#3E2B22] shrink-0"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Preview</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Audit Trail for Selected Org */}
                  <div className="px-6 py-5 space-y-3">
                    <h3 className="text-xs font-bold text-[#1B1713] uppercase tracking-wider flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-[#747E67]" />
                      Application Audit & Decision History
                    </h3>
                    <div className="divide-y divide-[#EADDD0] border-t border-[#EADDD0]">
                      {selectedOrg.auditTrail.map((entry) => (
                        <div key={entry.id} className="py-2.5 text-[11px]">
                          <div className="flex items-center justify-between text-[#837A72]">
                            <strong className="text-[#1B1713]">{entry.action}</strong>
                            <span className="font-mono">{new Date(entry.timestamp).toLocaleString()}</span>
                          </div>
                          <p className="text-[#3E2B22] mt-0.5">{entry.details}</p>
                          <div className="text-[10px] text-[#837A72] mt-0.5">Actor: {entry.actor}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-[#FFFFFF] p-12 text-center border border-[#DDD4C8] rounded-lg text-xs text-[#837A72]">
                  Select an organization application from the left to inspect credentials and make a review decision.
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= TAB 3: CERTIFIED REGISTRY ================= */}
        {activeTab === 'registry' && (
          <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg overflow-hidden">
            <div className="px-5 py-4 bg-[#F6F2EA] border-b border-[#EADDD0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#1B1713]">
                  Certified TraceChain Organization Registry
                </h2>
                <p className="text-xs text-[#837A72] mt-0.5">
                  Official directory of approved and cryptographically certified enterprise nodes
                </p>
              </div>
              <div className="text-xs text-[#837A72] font-mono tabular-nums">
                Active Nodes: <strong className="text-[#747E67]">{approvedCount}</strong>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F6F2EA]/60 text-[#3E2B22] uppercase text-[10px] tracking-wider border-b border-[#DDD4C8]">
                  <tr>
                    <th className="py-2.5 px-4">Org ID</th>
                    <th className="py-2.5 px-4">Organization Legal Name</th>
                    <th className="py-2.5 px-4">Certified Role</th>
                    <th className="py-2.5 px-4">GSTIN / Tax ID</th>
                    <th className="py-2.5 px-4">Facility Hub</th>
                    <th className="py-2.5 px-4">Certification Expiry</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EADDD0]">
                  {organizations
                    .filter((o) => o.status === 'approved' || o.status === 'suspended')
                    .map((org) => (
                      <tr key={org.id} className="hover:bg-[#F6F2EA]/40">
                        <td className="py-3 px-4 font-mono font-bold text-[#3E2B22]">{org.id}</td>
                        <td className="py-3 px-4 font-semibold text-[#1B1713]">{org.name}</td>
                        <td className="py-3 px-4 text-[#3E2B22] font-medium">
                          {formatRoleLabel(org.role)}
                        </td>
                        <td className="py-3 px-4 font-mono text-[#837A72]">{org.gstNumber || '—'}</td>
                        <td className="py-3 px-4 text-[#837A72] truncate max-w-[160px]">{org.facilityLocation}</td>
                        <td className="py-3 px-4 font-mono text-[#837A72]">
                          {org.validUntil ? new Date(org.validUntil).toLocaleDateString() : 'Continuous'}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {org.status === 'approved' ? (
                            <button
                              onClick={() => setActionModal({ type: 'suspend', org })}
                              className="px-2.5 py-1 text-[11px] font-medium text-[#3E2B22] hover:bg-[#EADDD0] rounded border border-[#DDD4C8]"
                            >
                              Suspend
                            </button>
                          ) : (
                            <button
                              onClick={() => handleReinstate(org.id)}
                              className="px-2.5 py-1 text-[11px] font-semibold text-[#FFFFFF] bg-[#747E67] rounded hover:bg-[#5E6752]"
                            >
                              Reinstate
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================= TAB 4: AUDIT TRAIL ================= */}
        {activeTab === 'audit' && (
          <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg overflow-hidden">
            <div className="px-5 py-4 bg-[#F6F2EA] border-b border-[#EADDD0]">
              <h2 className="text-sm font-bold text-[#1B1713]">
                Immutable Governance & Compliance Audit Ledger
              </h2>
              <p className="text-xs text-[#837A72] mt-0.5">
                Chronological log of administrative certifications, document audits, and status transitions
              </p>
            </div>

            <div className="divide-y divide-[#EADDD0]">
              {organizations.flatMap((o) => o.auditTrail).map((audit) => (
                <div
                  key={audit.id}
                  className="px-5 py-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[#F6F2EA]/40"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#1B1713]">{audit.action}</span>
                      <span className="text-[10px] text-[#837A72]">by {audit.actor}</span>
                    </div>
                    <p className="text-[#3E2B22] text-[11px] mt-0.5">{audit.details}</p>
                  </div>
                  <div className="text-[10px] font-mono text-[#837A72] shrink-0">
                    {new Date(audit.timestamp).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ================= ACTION MODALS ================= */}
        {actionModal.type === 'approve' && actionModal.org && (
          <div className="fixed inset-0 bg-[#1B1713]/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
            <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg max-w-md w-full p-6 shadow-xl space-y-4">
              <div className="flex items-center gap-2 border-b border-[#EADDD0] pb-3">
                <Award className="w-5 h-5 text-[#747E67]" />
                <h3 className="text-sm font-bold text-[#1B1713]">
                  Certify & Approve Organization
                </h3>
              </div>

              <p className="text-xs text-[#837A72] leading-relaxed">
                You are certifying <strong>{actionModal.org.name}</strong> as an authorized enterprise node with the operational role of{' '}
                <strong>{actionModal.org.role}</strong>.
              </p>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[#1B1713] mb-1">
                    Certification Validity Period
                  </label>
                  <select
                    value={validityMonths}
                    onChange={(e) => setValidityMonths(Number(e.target.value))}
                    className="w-full text-xs p-2 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg text-[#1B1713]"
                  >
                    <option value={12}>12 Months (1 Year Certificate)</option>
                    <option value={24}>24 Months (2 Year Certificate)</option>
                    <option value={36}>36 Months (3 Year Certificate)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#1B1713] mb-1">
                    Compliance Auditor Endorsement Note (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={actionNotes}
                    onChange={(e) => setActionNotes(e.target.value)}
                    placeholder="e.g. GSTIN, corporate registration, and facility details verified."
                    className="w-full text-xs p-2 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg text-[#1B1713]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EADDD0]">
                <button
                  onClick={() => setActionModal({ type: null, org: null })}
                  className="px-3.5 py-2 text-xs font-medium text-[#837A72] hover:text-[#1B1713]"
                >
                  Cancel
                </button>
                <button
                  onClick={handleApprove}
                  className="flex items-center gap-1.5 px-4 py-2 bg-[#747E67] hover:bg-[#5E6752] text-xs font-semibold text-[#FFFFFF] rounded-lg shadow-2xs"
                >
                  <Check className="w-4 h-4" />
                  <span>Confirm & Issue Certificate</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {actionModal.type === 'correct' && actionModal.org && (
          <div className="fixed inset-0 bg-[#1B1713]/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
            <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg max-w-md w-full p-6 shadow-xl space-y-4">
              <div className="flex items-center gap-2 border-b border-[#EADDD0] pb-3">
                <AlertCircle className="w-5 h-5 text-[#3E2B22]" />
                <h3 className="text-sm font-bold text-[#1B1713]">Request Document Corrections</h3>
              </div>

              <p className="text-xs text-[#837A72]">
                Specify the exact documentation or data amendments required from{' '}
                <strong>{actionModal.org.name}</strong>.
              </p>

              <div>
                <label className="block text-xs font-medium text-[#1B1713] mb-1">
                  Correction Instructions for Applicant *
                </label>
                <textarea
                  rows={3}
                  required
                  value={correctionNotes}
                  onChange={(e) => setCorrectionNotes(e.target.value)}
                  placeholder="e.g. Please re-upload your 2026 renewed Shop Act license with visible municipal stamp..."
                  className="w-full text-xs p-2.5 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg text-[#1B1713]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EADDD0]">
                <button
                  onClick={() => setActionModal({ type: null, org: null })}
                  className="px-3.5 py-2 text-xs font-medium text-[#837A72] hover:text-[#1B1713]"
                >
                  Cancel
                </button>
                <button
                  onClick={handleRequestCorrections}
                  disabled={!correctionNotes.trim()}
                  className="flex items-center gap-1.5 px-4 py-2 bg-[#3E2B22] hover:bg-[#1B1713] text-xs font-semibold text-[#F6F2EA] rounded-lg disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send Correction Request</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {actionModal.type === 'reject' && actionModal.org && (
          <div className="fixed inset-0 bg-[#1B1713]/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
            <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg max-w-md w-full p-6 shadow-xl space-y-4">
              <div className="flex items-center gap-2 border-b border-[#EADDD0] pb-3">
                <XCircle className="w-5 h-5 text-[#3E2B22]" />
                <h3 className="text-sm font-bold text-[#1B1713]">Reject Onboarding Application</h3>
              </div>

              <p className="text-xs text-[#837A72]">
                Provide a mandatory rejection reason for the permanent audit trail.
              </p>

              <div>
                <label className="block text-xs font-medium text-[#1B1713] mb-1">
                  Mandatory Rejection Reason *
                </label>
                <textarea
                  rows={3}
                  required
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="e.g. GSTIN invalid or cancelled according to taxpayer registry..."
                  className="w-full text-xs p-2.5 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg text-[#1B1713]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EADDD0]">
                <button
                  onClick={() => setActionModal({ type: null, org: null })}
                  className="px-3.5 py-2 text-xs font-medium text-[#837A72] hover:text-[#1B1713]"
                >
                  Cancel
                </button>
                <button
                  onClick={handleReject}
                  disabled={!rejectReason.trim()}
                  className="flex items-center gap-1.5 px-4 py-2 bg-[#3E2B22] hover:bg-[#1B1713] text-xs font-semibold text-[#F6F2EA] rounded-lg disabled:opacity-50"
                >
                  <span>Confirm Rejection</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {actionModal.type === 'suspend' && actionModal.org && (
          <div className="fixed inset-0 bg-[#1B1713]/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
            <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg max-w-md w-full p-6 shadow-xl space-y-4">
              <div className="flex items-center gap-2 border-b border-[#EADDD0] pb-3">
                <Lock className="w-5 h-5 text-[#3E2B22]" />
                <h3 className="text-sm font-bold text-[#1B1713]">
                  Suspend Organization Operational Access
                </h3>
              </div>

              <p className="text-xs text-[#837A72]">
                Suspending <strong>{actionModal.org.name}</strong> will immediately disable their ability to register new products, create dispatches, or sign handover transactions.
              </p>

              <div>
                <label className="block text-xs font-medium text-[#1B1713] mb-1">
                  Suspension Cause & Compliance Notes *
                </label>
                <textarea
                  rows={3}
                  required
                  value={suspensionReason}
                  onChange={(e) => setSuspensionReason(e.target.value)}
                  placeholder="e.g. Safety recall or statutory license revocation investigation..."
                  className="w-full text-xs p-2.5 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg text-[#1B1713]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EADDD0]">
                <button
                  onClick={() => setActionModal({ type: null, org: null })}
                  className="px-3.5 py-2 text-xs font-medium text-[#837A72] hover:text-[#1B1713]"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSuspend}
                  disabled={!suspensionReason.trim()}
                  className="flex items-center gap-1.5 px-4 py-2 bg-[#3E2B22] hover:bg-[#1B1713] text-xs font-semibold text-[#F6F2EA] rounded-lg disabled:opacity-50"
                >
                  <span>Halt Access & Suspend</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {previewDoc && (
          <div className="fixed inset-0 bg-[#1B1713]/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
            <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg max-w-md w-full p-6 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-[#EADDD0] pb-3">
                <h3 className="text-sm font-bold text-[#1B1713]">{previewDoc.title}</h3>
                <button
                  onClick={() => setPreviewDoc(null)}
                  className="text-xs text-[#837A72] hover:text-[#1B1713]"
                >
                  Close
                </button>
              </div>
              <div className="p-4 bg-[#F6F2EA] rounded-lg border border-[#DDD4C8] font-mono text-xs space-y-2 text-[#3E2B22]">
                <div>File: <strong>{previewDoc.fileName}</strong></div>
                <div>Size: <strong>{previewDoc.fileSize}</strong></div>
                <div>Uploaded: <strong>{new Date(previewDoc.uploadedAt).toLocaleString()}</strong></div>
                {previewDoc.simulatedCheckNotes && (
                  <div className="mt-2 pt-2 border-t border-[#DDD4C8] text-[11px] font-sans text-[#837A72]">
                    <strong>Audit Status:</strong> {previewDoc.simulatedCheckNotes}
                  </div>
                )}
              </div>
              <div className="text-center">
                <button
                  onClick={() => setPreviewDoc(null)}
                  className="px-4 py-1.5 bg-[#747E67] text-[#FFFFFF] text-xs font-semibold rounded-lg"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </RoleGuard>
  );
};
