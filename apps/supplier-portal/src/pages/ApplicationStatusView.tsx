import React, { useState } from 'react';
import type { OrgDocument, PortalUser } from '../types';
import { portalService } from '../services/portalService';
import { authService } from '../services/authService';
import { useAuth } from '../context/AuthContext';
import { formatRoleLabel } from '../utils/formatters';
import {
  Clock,
  ShieldCheck,
  AlertCircle,
  FileText,
  Building2,
  CheckCircle2,
  Send,
  ArrowRight,
  ShieldAlert,
  Lock,
  Eye,
  FileCheck2,
} from 'lucide-react';

interface ApplicationStatusViewProps {
  currentUser: PortalUser;
  onRefreshUser: () => void;
  onOpenAdminPortal?: () => void;
}

export const ApplicationStatusView: React.FC<ApplicationStatusViewProps> = ({
  currentUser,
  onRefreshUser,
  onOpenAdminPortal,
}) => {
  const { switchUser } = useAuth();
  const org = portalService.getOrganizationById(currentUser.organizationId);

  // Correction response state
  const [responseNotes, setResponseNotes] = useState('');
  const [updatedFacility, setUpdatedFacility] = useState(org?.facilityLocation || '');
  const [newDocumentTitle, setNewDocumentTitle] = useState('');
  const [submittingCorrection, setSubmittingCorrection] = useState(false);
  const [correctionSuccess, setCorrectionSuccess] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<OrgDocument | null>(null);

  if (!org) {
    return (
      <div className="max-w-3xl mx-auto py-12 px-4 text-center">
        <AlertCircle className="w-12 h-12 text-[#837A72] mx-auto mb-4" />
        <h2 className="text-xl font-bold text-[#1B1713]">Organization Record Not Found</h2>
        <p className="text-xs text-[#837A72] mt-2">
          Unable to locate registration dossier for ID: {currentUser.organizationId}
        </p>
      </div>
    );
  }

  const handleCorrectionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!responseNotes.trim()) return;

    setSubmittingCorrection(true);
    setTimeout(() => {
      const updatedDocs = [...org.documents];
      if (newDocumentTitle.trim()) {
        updatedDocs.push({
          id: `DOC-UPD-${Date.now()}`,
          title: newDocumentTitle.trim(),
          docType: 'other',
          fileName: `${newDocumentTitle.replace(/\s+/g, '_')}_Updated_2026.pdf`,
          fileSize: '1.4 MB',
          uploadedAt: new Date().toISOString(),
          verificationStatus: 'pending',
          simulatedCheckNotes: 'Newly uploaded by applicant in response to compliance review.',
        });
      }

      portalService.submitApplicantResponse(
        org.id,
        {
          facilityLocation: updatedFacility,
          documents: updatedDocs,
        },
        responseNotes.trim(),
        currentUser.name
      );

      setSubmittingCorrection(false);
      setCorrectionSuccess(true);
      onRefreshUser();
    }, 300);
  };

  const getStatusBadge = () => {
    switch (org.status) {
      case 'pending_review':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-semibold bg-[#EADDD0] text-[#3E2B22] border border-[#DDD4C8]">
            <Clock className="w-3.5 h-3.5 text-[#3E2B22]" />
            Pending Admin Review
          </span>
        );
      case 'more_info_required':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-semibold bg-[#EADDD0] text-[#3E2B22] border border-[#837A72]">
            <AlertCircle className="w-3.5 h-3.5 text-[#3E2B22]" />
            Action Required: Corrections Requested
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-semibold bg-[#3E2B22] text-[#F6F2EA]">
            <ShieldAlert className="w-3.5 h-3.5 text-[#F6F2EA]" />
            Application Rejected
          </span>
        );
      case 'suspended':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-semibold bg-[#3E2B22] text-[#F6F2EA]">
            <Lock className="w-3.5 h-3.5 text-[#F6F2EA]" />
            Operational Access Suspended
          </span>
        );
      case 'approved':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-semibold bg-[#A9D1AB] text-[#1B1713]">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#1B1713]" />
            Approved & Certified
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Demo helper banner to allow instant admin switch */}
      <div className="bg-[#3E2B22] text-[#F6F2EA] p-4 rounded-lg border border-[#1B1713] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-[#A9D1AB] shrink-0" />
          <div>
            <div className="text-xs font-semibold flex items-center gap-2">
              <span>Interactive Verification Demonstration</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#A9D1AB] text-[#1B1713]">
                Demo Mode
              </span>
            </div>
            <p className="text-[11px] text-[#EADDD0] mt-0.5">
              This organization is locked from operational supply-chain actions until reviewed. You can review and approve it directly via the Admin Verification Portal.
            </p>
          </div>
        </div>
        <button
          onClick={() => {
            const adminUser = authService.getRegisteredUsers().find((u) => u.role === 'ADMIN');
            if (adminUser) {
              switchUser(adminUser);
              if (onOpenAdminPortal) onOpenAdminPortal();
              else onRefreshUser();
            }
          }}
          className="shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#747E67] hover:bg-[#5E6752] text-xs font-semibold text-[#FFFFFF] transition-colors cursor-pointer"
        >
          <span>Open in Admin Portal</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Main Status Header Card */}
      <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#EADDD0] pb-5">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-xl font-bold text-[#1B1713]">{org.name}</h1>
              {getStatusBadge()}
            </div>
            <p className="text-xs text-[#837A72] mt-1">
              TraceChain Organization ID: <span className="font-mono font-bold text-[#3E2B22]">{org.id}</span> · Requested Role:{' '}
              <span className="font-semibold text-[#1B1713]">{formatRoleLabel(org.role)}</span>
            </p>
          </div>
          <div className="sm:text-right sm:border-l sm:border-[#EADDD0] sm:pl-6 text-xs text-[#837A72]">
            <div>
              Submitted On:{' '}
              <span className="font-mono font-medium text-[#1B1713]">
                {new Date(org.submittedAt).toLocaleDateString()}
              </span>
            </div>
            <div className="mt-0.5">
              Applicant: <span className="font-medium text-[#1B1713]">{org.applicantName}</span>
            </div>
          </div>
        </div>

        {/* 5-Step Verification Progress Strip */}
        <div className="py-5 border-b border-[#EADDD0]">
          <h2 className="text-xs font-semibold text-[#837A72] uppercase tracking-wider mb-3">
            Onboarding & Certification Progress
          </h2>
          <div className="border border-[#DDD4C8] rounded-lg grid grid-cols-1 md:grid-cols-5 divide-y md:divide-y-0 md:divide-x divide-[#DDD4C8] overflow-hidden">
            {/* Step 1 */}
            <div className="p-3.5 bg-[#A9D1AB]/15">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#747E67]" />
                <span className="text-xs font-bold text-[#1B1713]">1. Account Setup</span>
              </div>
              <p className="text-[11px] text-[#837A72] mt-1">Identity profile & organization registered</p>
            </div>

            {/* Step 2 */}
            <div className="p-3.5 bg-[#A9D1AB]/15">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#747E67]" />
                <span className="text-xs font-bold text-[#1B1713]">2. OTP Verified</span>
              </div>
              <p className="text-[11px] text-[#837A72] mt-1">Work email & phone verified</p>
            </div>

            {/* Step 3 */}
            <div className="p-3.5 bg-[#A9D1AB]/15">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#747E67]" />
                <span className="text-xs font-bold text-[#1B1713]">3. Credentials</span>
              </div>
              <p className="text-[11px] text-[#837A72] mt-1">{org.documents.length} statutory files uploaded</p>
            </div>

            {/* Step 4 */}
            <div
              className={`p-3.5 ${
                org.status === 'approved'
                  ? 'bg-[#A9D1AB]/15'
                  : org.status === 'more_info_required'
                  ? 'bg-[#EADDD0]'
                  : 'bg-[#F6F2EA]'
              }`}
            >
              <div className="flex items-center gap-1.5">
                {org.status === 'approved' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#747E67]" />
                ) : (
                  <Clock className="w-3.5 h-3.5 text-[#3E2B22]" />
                )}
                <span className="text-xs font-bold text-[#1B1713]">4. Admin Audit</span>
              </div>
              <p className="text-[11px] text-[#837A72] mt-1">
                {org.status === 'approved'
                  ? 'Compliance verified'
                  : org.status === 'more_info_required'
                  ? 'Corrections requested'
                  : 'In verification queue'}
              </p>
            </div>

            {/* Step 5 */}
            <div
              className={`p-3.5 ${
                org.status === 'approved'
                  ? 'bg-[#A9D1AB]/15'
                  : 'bg-[#F6F2EA]/40 opacity-75'
              }`}
            >
              <div className="flex items-center gap-1.5">
                {org.status === 'approved' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#747E67]" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-[#837A72]" />
                )}
                <span className="text-xs font-bold text-[#1B1713]">5. Portal Access</span>
              </div>
              <p className="text-[11px] text-[#837A72] mt-1">
                {org.status === 'approved' ? 'Supply chain unlocked' : 'Locked until approved'}
              </p>
            </div>
          </div>
        </div>

        {/* Detailed Status Explanation Box */}
        <div className="mt-5">
          {org.status === 'pending_review' && (
            <div className="p-4 rounded-lg bg-[#F6F2EA] border border-[#DDD4C8] flex items-start gap-3">
              <Clock className="w-5 h-5 text-[#3E2B22] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-xs font-bold text-[#1B1713]">Application Under Compliance Review</h3>
                <p className="text-xs text-[#837A72] mt-1 leading-relaxed">
                  Your organization&apos;s submitted business credentials, GSTIN records, and supporting documents are currently being reviewed by an administrator. Operational features unlock once your organization is approved.
                </p>
                <div className="mt-3 flex items-center gap-4 text-[11px] text-[#3E2B22]">
                  <span>Estimated Review Turnaround: <strong>24–48 hours</strong></span>
                  <span>Queue Position: <strong>#2 in line</strong></span>
                </div>
              </div>
            </div>
          )}

          {org.status === 'more_info_required' && (
            <div className="p-4 rounded-lg bg-[#EADDD0] border border-[#837A72] space-y-3">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-[#3E2B22] shrink-0 mt-0.5" />
                <div className="flex-1">
                  <h3 className="text-xs font-bold text-[#3E2B22]">
                    Admin Requested Additional Information / Corrections
                  </h3>
                  <div className="mt-2 p-3 bg-[#FFFFFF] rounded-lg border border-[#DDD4C8] text-xs text-[#1B1713] leading-relaxed font-mono">
                    &quot;{org.correctionNotes}&quot;
                  </div>
                  <p className="text-[11px] text-[#837A72] mt-2">
                    Reviewed by: <strong>{org.reviewedBy || 'TraceChain Compliance Officer'}</strong>
                  </p>
                </div>
              </div>

              {/* Correction Form */}
              <form onSubmit={handleCorrectionSubmit} className="mt-4 pt-4 border-t border-[#DDD4C8] space-y-3">
                <h4 className="text-xs font-bold text-[#1B1713]">
                  Submit Applicant Response & Updated Documents
                </h4>
                <div>
                  <label className="block text-[11px] font-medium text-[#1B1713] mb-1">
                    Response / Clarification Note for Admin *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={responseNotes}
                    onChange={(e) => setResponseNotes(e.target.value)}
                    placeholder="Describe the amendments made and clarify any requirements requested by the compliance officer..."
                    className="w-full text-xs p-2.5 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg text-[#1B1713] focus:outline-hidden focus:ring-1 focus:ring-[#747E67]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[#1B1713] mb-1">
                      Update Facility / Hub Address (if applicable)
                    </label>
                    <input
                      type="text"
                      value={updatedFacility}
                      onChange={(e) => setUpdatedFacility(e.target.value)}
                      className="w-full text-xs px-3 py-2 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg text-[#1B1713]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#1B1713] mb-1">
                      Upload Supplementary Certificate / License File
                    </label>
                    <input
                      type="text"
                      value={newDocumentTitle}
                      onChange={(e) => setNewDocumentTitle(e.target.value)}
                      placeholder="e.g. Renewed_Shop_Act_2026.pdf"
                      className="w-full text-xs px-3 py-2 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg text-[#1B1713]"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={submittingCorrection}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#747E67] hover:bg-[#5E6752] text-xs font-semibold text-[#FFFFFF] shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{submittingCorrection ? 'Submitting...' : 'Submit Response for Re-review'}</span>
                  </button>
                </div>

                {correctionSuccess && (
                  <div className="p-2.5 rounded-lg bg-[#A9D1AB] text-[#1B1713] text-xs font-medium flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#1B1713]" />
                    <span>
                      Your response has been submitted and your application has returned to the review queue.
                    </span>
                  </div>
                )}
              </form>
            </div>
          )}

          {org.status === 'rejected' && (
            <div className="p-4 rounded-lg bg-[#F6F2EA] border border-[#3E2B22] space-y-2">
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-[#3E2B22] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-xs font-bold text-[#1B1713]">
                    Application Rejected by Compliance Officer
                  </h3>
                  <div className="mt-2 p-3 bg-[#FFFFFF] rounded-lg border border-[#DDD4C8] text-xs font-mono text-[#3E2B22]">
                    &quot;{org.rejectionReason}&quot;
                  </div>
                  <p className="text-[11px] text-[#837A72] mt-2">
                    If you believe this decision was made in error or wish to submit fresh business incorporation certificates, please contact <strong>compliance@tracechain.io</strong> or submit a new application.
                  </p>
                </div>
              </div>
            </div>
          )}

          {org.status === 'suspended' && (
            <div className="p-4 rounded-lg bg-[#F6F2EA] border border-[#3E2B22] space-y-2">
              <div className="flex items-start gap-3">
                <Lock className="w-5 h-5 text-[#3E2B22] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-xs font-bold text-[#1B1713]">Operational Access Suspended</h3>
                  <p className="text-xs text-[#837A72] mt-1 leading-relaxed">
                    This organization&apos;s cryptographic signing keys and operational dispatch privileges have been temporarily halted. Cause: <strong>{org.suspensionReason}</strong>.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Submitted Dossier & Simulated Registry Findings */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#EADDD0] pb-3">
            <h3 className="text-xs font-bold text-[#1B1713] uppercase tracking-wider flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#747E67]" />
              Submitted Organization Details
            </h3>
            <span className="text-[10px] font-mono text-[#3E2B22]">#{org.id}</span>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex justify-between py-1 border-b border-[#EADDD0]/50">
              <span className="text-[#837A72]">Legal Business Name:</span>
              <span className="font-semibold text-[#1B1713] text-right">{org.name}</span>
            </div>
            {org.tradeName && (
              <div className="flex justify-between py-1 border-b border-[#EADDD0]/50">
                <span className="text-[#837A72]">Trade / Brand Name:</span>
                <span className="font-semibold text-[#1B1713]">{org.tradeName}</span>
              </div>
            )}
            <div className="flex justify-between py-1 border-b border-[#EADDD0]/50">
              <span className="text-[#837A72]">Assigned Role:</span>
              <span className="font-semibold text-[#747E67]">{formatRoleLabel(org.role)}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#EADDD0]/50">
              <span className="text-[#837A72]">Industry Domain:</span>
              <span className="font-medium text-[#1B1713]">{org.industrySector}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#EADDD0]/50">
              <span className="text-[#837A72]">Operating Facility Location:</span>
              <span className="font-medium text-[#1B1713] text-right max-w-[240px]">
                {org.facilityLocation}
              </span>
            </div>
            {org.gstNumber && (
              <div className="flex justify-between py-1 border-b border-[#EADDD0]/50">
                <span className="text-[#837A72]">GSTIN Identifier:</span>
                <span className="font-mono font-bold text-[#3E2B22]">{org.gstNumber}</span>
              </div>
            )}
            {org.cinNumber && (
              <div className="flex justify-between py-1 border-b border-[#EADDD0]/50">
                <span className="text-[#837A72]">Company Reg / CIN:</span>
                <span className="font-mono font-bold text-[#3E2B22]">{org.cinNumber}</span>
              </div>
            )}
            {org.tradeLicense && (
              <div className="flex justify-between py-1 border-b border-[#EADDD0]/50">
                <span className="text-[#837A72]">Trade / Industry License:</span>
                <span className="font-mono font-bold text-[#3E2B22]">{org.tradeLicense}</span>
              </div>
            )}
            {org.transportPermit && (
              <div className="flex justify-between py-1 border-b border-[#EADDD0]/50">
                <span className="text-[#837A72]">Carriage Permit No:</span>
                <span className="font-mono font-bold text-[#3E2B22]">{org.transportPermit}</span>
              </div>
            )}
            {org.shopRegistration && (
              <div className="flex justify-between py-1 border-b border-[#EADDD0]/50">
                <span className="text-[#837A72]">Shop & Est. Act Reg:</span>
                <span className="font-mono font-bold text-[#3E2B22]">{org.shopRegistration}</span>
              </div>
            )}
          </div>
        </div>

        {/* Uploaded Documents & Simulated Checks */}
        <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#EADDD0] pb-3">
            <h3 className="text-xs font-bold text-[#1B1713] uppercase tracking-wider flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-[#747E67]" />
              Uploaded Supporting Documents ({org.documents.length})
            </h3>
          </div>

          <div className="border border-[#DDD4C8] rounded-lg divide-y divide-[#EADDD0]">
            {org.documents.length === 0 ? (
              <p className="text-xs text-[#837A72] py-4 text-center">No uploaded documents attached.</p>
            ) : (
              org.documents.map((doc) => (
                <div
                  key={doc.id}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="w-4 h-4 text-[#747E67] shrink-0" />
                    <div className="truncate">
                      <div className="font-semibold text-[#1B1713] truncate">{doc.title}</div>
                      <div className="text-[10px] font-mono text-[#837A72] flex items-center gap-2 mt-0.5">
                        <span>{doc.fileName}</span>
                        <span>·</span>
                        <span>{doc.fileSize}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {doc.verificationStatus === 'verified_simulated' ? (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-[#A9D1AB] text-[#1B1713] font-medium">
                        Verified
                      </span>
                    ) : doc.verificationStatus === 'flagged' ? (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-[#EADDD0] text-[#3E2B22] font-medium">
                        Flagged
                      </span>
                    ) : (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-[#DDD4C8] text-[#837A72] font-medium">
                        Pending
                      </span>
                    )}

                    <button
                      onClick={() => setPreviewDoc(doc)}
                      className="p-1.5 rounded hover:bg-[#EADDD0] text-[#837A72] hover:text-[#1B1713]"
                      title="Preview Document"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="p-3.5 bg-[#F6F2EA] rounded-lg border border-[#DDD4C8] text-[11px] text-[#837A72] space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-[#1B1713]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#747E67]" />
              <span>Demo Verification Notice</span>
            </div>
            <p className="leading-relaxed">
              Tax ID (GSTIN), corporate registration, and transport permit checks in this environment use simulated verification data for demonstration purposes.
            </p>
          </div>
        </div>
      </div>

      {/* Document Preview Modal */}
      {previewDoc && (
        <div className="fixed inset-0 bg-[#1B1713]/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#EADDD0] pb-3">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-[#747E67]" />
                <h3 className="text-sm font-bold text-[#1B1713]">{previewDoc.title}</h3>
              </div>
              <button
                onClick={() => setPreviewDoc(null)}
                className="text-xs text-[#837A72] hover:text-[#1B1713] px-2 py-1"
              >
                Close
              </button>
            </div>

            <div className="p-4 rounded-lg bg-[#F6F2EA] border border-[#DDD4C8] font-mono text-xs space-y-2 text-[#3E2B22]">
              <div className="text-[10px] text-[#837A72] uppercase tracking-wider font-sans font-bold">
                TraceChain Document Metadata Preview
              </div>
              <div>File: <strong>{previewDoc.fileName}</strong></div>
              <div>Size: <strong>{previewDoc.fileSize}</strong></div>
              <div>Uploaded: <strong>{new Date(previewDoc.uploadedAt).toLocaleString()}</strong></div>
              <div>Status: <strong>{previewDoc.verificationStatus.toUpperCase()}</strong></div>
              {previewDoc.simulatedCheckNotes && (
                <div className="mt-2 pt-2 border-t border-[#DDD4C8] text-[11px] text-[#837A72] font-sans">
                  <strong>Verification Audit Note:</strong> {previewDoc.simulatedCheckNotes}
                </div>
              )}
            </div>

            <div className="text-center pt-2">
              <button
                onClick={() => setPreviewDoc(null)}
                className="px-4 py-2 bg-[#747E67] text-[#FFFFFF] text-xs font-semibold rounded-lg hover:bg-[#5E6752]"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
