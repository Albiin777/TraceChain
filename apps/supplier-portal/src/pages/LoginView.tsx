import React, { useRef, useState } from 'react';
import type {
  OrgDocument,
  OrganizationRole,
  PortalUser,
  SampleAccountOption,
} from '../types';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/authService';
import { formatFileSize, formatRoleLabel } from '../utils/formatters';
import {
  ShieldCheck,
  ArrowRight,
  AlertCircle,
  KeyRound,
  Mail,
  CheckCircle2,
  ArrowLeft,
  FileText,
  Upload,
  Search,
  Trash2,
  Users,
} from 'lucide-react';

interface LoginViewProps {
  onLoginSuccess: (user: PortalUser) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLoginSuccess }) => {
  const { login, setSession } = useAuth();

  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [registerStep, setRegisterStep] = useState<1 | 2 | 3>(1);

  // Sign In state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const industrySectors = authService.getIndustrySectors();
  const sampleAccounts = authService.getSampleAccounts();

  // Step 1: Account setup & Verification
  const [accountData, setAccountData] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    organizationName: '',
    tradeName: '',
    requestedRole: 'MANUFACTURER' as OrganizationRole,
  });

  // Email Verification state (demo OTP)
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailOtpInput, setEmailOtpInput] = useState('');
  const [emailOtpError, setEmailOtpError] = useState<string | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);

  // Step 2: Organization Credentials & Documents (multi-industry)
  const [credentialsData, setCredentialsData] = useState({
    facilityLocation: '',
    city: '',
    state: '',
    industrySector: industrySectors[0] || 'Electronics & Hardware',
    gstNumber: '',
    panNumber: '',
    cinNumber: '',
    transportPermit: '',
    fleetDetails: '',
    shopRegistration: '',
    tradeLicense: '',
  });

  // Supporting documents
  const [uploadedDocs, setUploadedDocs] = useState<OrgDocument[]>([]);
  const [newDocTitle, setNewDocTitle] = useState('');
  const [docTypeSelection, setDocTypeSelection] = useState<OrgDocument['docType']>('gst_certificate');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [simulatedCheckResult, setSimulatedCheckResult] = useState<string | null>(null);
  const [stepError, setStepError] = useState<string | null>(null);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoading(true);

    try {
      const authenticatedUser = await login(loginEmail, loginPassword);
      onLoginSuccess(authenticatedUser);
    } catch (err) {
      setLoginError(
        err instanceof Error
          ? err.message
          : 'Invalid email or password. Please check your credentials or apply for an organization account.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSelectSampleAccount = (acc: SampleAccountOption) => {
    setLoginEmail(acc.email);
    setLoginPassword(acc.pass);
    setLoginError(null);
  };

  const handleFillDummyApplication = () => {
    const role = accountData.requestedRole;
    const uniqueSuffix = Math.floor(100 + Math.random() * 900);
    const presets = authService.getOrgApplicationPresets(uniqueSuffix);
    const p = presets[role];

    setAccountData({
      ...accountData,
      organizationName: p.orgName,
      tradeName: p.tradeName,
      name: p.name,
      email: p.email,
      phone: p.phone,
      password: 'password123',
      confirmPassword: 'password123',
    });
    setEmailOtpSent(true);
    setEmailOtpInput('849201');
    setEmailOtpError(null);
    setEmailVerified(true);

    setCredentialsData({
      facilityLocation: p.facility,
      city: p.city,
      state: p.state,
      industrySector: p.sector,
      gstNumber: p.gst,
      panNumber: p.pan,
      cinNumber: p.cin,
      transportPermit: p.transportPermit,
      fleetDetails: p.fleetDetails,
      shopRegistration: p.shopReg,
      tradeLicense: p.tradeLicense,
    });
    setUploadedDocs(p.docs);
    setStepError(null);
    setSimulatedCheckResult(null);
  };

  const handleSendEmailCode = () => {
    if (!accountData.email.trim()) {
      setEmailOtpError('Enter your work email address first.');
      return;
    }
    setEmailOtpError(null);
    setEmailOtpSent(true);
  };

  const handleVerifyEmailCode = () => {
    setEmailOtpError(null);
    if (!emailOtpInput.trim()) {
      setEmailOtpError('Enter the 6-digit verification code (demo code: 849201).');
      return;
    }
    if (emailOtpInput.trim().length < 4) {
      setEmailOtpError('Please enter the full verification code.');
      return;
    }
    setEmailVerified(true);
  };

  // Step 1 Validation & Proceed
  const handleStep1Proceed = (e: React.FormEvent) => {
    e.preventDefault();
    setStepError(null);

    if (
      !accountData.name.trim() ||
      !accountData.email.trim() ||
      !accountData.phone.trim() ||
      !accountData.organizationName.trim()
    ) {
      setStepError('Please complete all required contact and organization fields.');
      return;
    }

    if (accountData.password.length < 6) {
      setStepError('Password must be at least 6 characters.');
      return;
    }

    if (accountData.password !== accountData.confirmPassword) {
      setStepError('Passwords do not match.');
      return;
    }

    if (!emailVerified) {
      setStepError('Please verify your work email address before continuing.');
      return;
    }

    setRegisterStep(2);
  };

  // Step 2 Validation & Proceed
  const handleStep2Proceed = (e: React.FormEvent) => {
    e.preventDefault();
    setStepError(null);

    if (
      !credentialsData.facilityLocation.trim() ||
      !credentialsData.city.trim() ||
      !credentialsData.state.trim()
    ) {
      setStepError('Facility address, city, and state are required.');
      return;
    }

    if (!credentialsData.gstNumber.trim()) {
      setStepError('GST Number / Tax ID is required.');
      return;
    }

    if (accountData.requestedRole === 'CARRIER' && !credentialsData.transportPermit.trim()) {
      setStepError('Transport or carriage permit number is required for carriers.');
      return;
    }

    if (accountData.requestedRole === 'RETAILER' && !credentialsData.shopRegistration.trim()) {
      setStepError('Shop or business registration number is required for retailers.');
      return;
    }

    setRegisterStep(3);
  };

  // Final Registration Submission
  const handleFinalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setStepError(null);

    try {
      const res = authService.registerOrganizationApplication({
        applicantName: accountData.name,
        email: accountData.email,
        phone: accountData.phone,
        password: accountData.password,
        organizationName: accountData.organizationName,
        tradeName: accountData.tradeName,
        requestedRole: accountData.requestedRole,
        facilityLocation: credentialsData.facilityLocation,
        city: credentialsData.city,
        state: credentialsData.state,
        industrySector: credentialsData.industrySector,
        gstNumber: credentialsData.gstNumber,
        panNumber: credentialsData.panNumber,
        cinNumber: credentialsData.cinNumber,
        transportPermit: credentialsData.transportPermit,
        fleetDetails: credentialsData.fleetDetails,
        shopRegistration: credentialsData.shopRegistration,
        tradeLicense: credentialsData.tradeLicense,
        documents: uploadedDocs,
      });

      setSession(res.token, res.user);
      onLoginSuccess(res.user);
    } catch (err) {
      setStepError(err instanceof Error ? err.message : 'Registration failed.');
      setLoading(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const added: OrgDocument[] = Array.from(files).map((file, idx) => {
      const baseTitle =
        newDocTitle.trim() ||
        file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
      return {
        id: `DOC-${Date.now()}-${idx}`,
        title: baseTitle,
        docType: docTypeSelection,
        fileName: file.name,
        fileSize: formatFileSize(file.size),
        uploadedAt: new Date().toISOString(),
        verificationStatus: 'pending',
        simulatedCheckNotes: 'Submitted by applicant for compliance review.',
      };
    });

    setUploadedDocs((prev) => [...prev, ...added]);
    setNewDocTitle('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleAddDocumentReference = () => {
    if (!newDocTitle.trim()) return;
    const newDoc: OrgDocument = {
      id: `DOC-${Date.now()}`,
      title: newDocTitle.trim(),
      docType: docTypeSelection,
      fileName: `${newDocTitle.trim().replace(/\s+/g, '_')}.pdf`,
      fileSize: '1.1 MB',
      uploadedAt: new Date().toISOString(),
      verificationStatus: 'pending',
      simulatedCheckNotes: 'Document reference attached for review.',
    };
    setUploadedDocs((prev) => [...prev, newDoc]);
    setNewDocTitle('');
  };

  const handleRemoveDocument = (docId: string) => {
    setUploadedDocs((prev) => prev.filter((d) => d.id !== docId));
  };

  const handleTestSimulatedLookup = () => {
    const gst = credentialsData.gstNumber.trim();
    if (!gst) {
      setSimulatedCheckResult('Enter a GSTIN / Tax ID above to run a demo registry check.');
      return;
    }

    if (accountData.requestedRole === 'CARRIER' && credentialsData.transportPermit.trim()) {
      setSimulatedCheckResult(
        `Demo Check Match: GSTIN ${gst} (Active) & Transport Permit ${credentialsData.transportPermit.trim()} verified for ${accountData.organizationName || 'applicant'}.`
      );
    } else if (credentialsData.cinNumber.trim()) {
      setSimulatedCheckResult(
        `Demo Check Match: GSTIN ${gst} and Corporate Reg. ${credentialsData.cinNumber.trim()} active for ${accountData.organizationName || 'applicant'} (${credentialsData.industrySector}).`
      );
    } else {
      setSimulatedCheckResult(
        `Demo Check Match: Active taxpayer record found for GSTIN ${gst}${credentialsData.city ? ` in ${credentialsData.city}` : ''}.`
      );
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F2EA] flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8 font-sans">
      {/* Brand Header */}
      <div className="sm:mx-auto sm:w-full sm:max-w-2xl">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#DDD4C8]">
          <div className="flex items-center gap-3">
            <div className="inline-flex items-center justify-center w-10 h-10 rounded-md bg-[#3E2B22] text-[#F6F2EA] font-bold text-base shrink-0">
              TC
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-[#1B1713]">
                TraceChain Supply-Chain Platform
              </h1>
              <p className="text-xs text-[#837A72]">
                Organization Onboarding, Verification & Product Traceability
              </p>
            </div>
          </div>
        </div>

        {/* Underline Mode Tabs */}
        <div className="flex items-center gap-6 border-b border-[#DDD4C8] mt-1">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setLoginError(null);
            }}
            className={`py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'signin'
                ? 'border-[#3E2B22] text-[#1B1713]'
                : 'border-transparent text-[#837A72] hover:text-[#1B1713]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setRegisterStep(1);
              setStepError(null);
            }}
            className={`py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'register'
                ? 'border-[#3E2B22] text-[#1B1713]'
                : 'border-transparent text-[#837A72] hover:text-[#1B1713]'
            }`}
          >
            Apply for Organization Account
          </button>
        </div>
      </div>

      <div className="mt-5 sm:mx-auto sm:w-full sm:max-w-2xl">
        <div className="bg-[#FFFFFF] py-7 px-6 border border-[#DDD4C8] rounded-lg sm:px-8">
          {/* ================= MODE: SIGN IN ================= */}
          {mode === 'signin' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-base font-bold text-[#1B1713]">
                  Sign In to Your Account
                </h2>
                <p className="text-xs text-[#837A72] mt-0.5">
                  Use your registered work email and password. Access depends on your organization&apos;s approval status.
                </p>
              </div>

              {loginError && (
                <div className="p-3 bg-[#EADDD0] border border-[#837A72] rounded-md flex items-center gap-2 text-xs text-[#3E2B22]">
                  <AlertCircle className="w-4 h-4 shrink-0 text-[#3E2B22]" />
                  <span>{loginError}</span>
                </div>
              )}

              <form className="space-y-4" onSubmit={handleSignIn}>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#1B1713] mb-1">
                      Work Email Address
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                        <Mail className="h-4 w-4 text-[#837A72]" />
                      </div>
                      <input
                        type="email"
                        required
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="name@company.com"
                        className="block w-full pl-9 pr-3 py-2 text-xs border border-[#DDD4C8] rounded-md text-[#1B1713] bg-[#F6F2EA]/40 focus:outline-hidden focus:ring-1 focus:ring-[#747E67]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#1B1713] mb-1">
                      Password
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                        <KeyRound className="h-4 w-4 text-[#837A72]" />
                      </div>
                      <input
                        type="password"
                        required
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="block w-full pl-9 pr-3 py-2 text-xs border border-[#DDD4C8] rounded-md text-[#1B1713] bg-[#F6F2EA]/40 focus:outline-hidden focus:ring-1 focus:ring-[#747E67]"
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex justify-center items-center gap-2 py-2.5 px-4 text-xs font-semibold rounded-md text-[#FFFFFF] bg-[#747E67] hover:bg-[#5E6752] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {loading ? 'Signing in...' : 'Sign In'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              {/* Sample Accounts Directory */}
              <div className="pt-5 border-t border-[#EADDD0] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#3E2B22] flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#747E67]" />
                    Sample Portal Accounts
                  </span>
                  <span className="text-[11px] text-[#837A72]">Select a row to fill credentials</span>
                </div>

                <div className="border border-[#DDD4C8] rounded-md divide-y divide-[#EADDD0] overflow-hidden">
                  {sampleAccounts.map((acc) => {
                    const isSelected = loginEmail === acc.email;
                    return (
                      <button
                        key={acc.email}
                        type="button"
                        onClick={() => handleSelectSampleAccount(acc)}
                        className={`w-full flex items-center justify-between px-3.5 py-2.5 text-left text-xs transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#F6F2EA] font-medium'
                            : 'bg-[#FFFFFF] hover:bg-[#F6F2EA]/50'
                        }`}
                      >
                        <div className="min-w-0 pr-3">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[#1B1713] truncate">{acc.label}</span>
                            <span className="text-[11px] font-mono text-[#837A72] hidden sm:inline">
                              {acc.email}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#837A72] truncate">{acc.desc}</div>
                        </div>
                        <span
                          className={`text-[10px] font-medium px-2 py-0.5 rounded shrink-0 ${
                            acc.badge === 'Approved'
                              ? 'bg-[#A9D1AB]/60 text-[#1B1713]'
                              : acc.badge === 'Admin'
                              ? 'bg-[#3E2B22] text-[#F6F2EA]'
                              : 'bg-[#EADDD0] text-[#3E2B22]'
                          }`}
                        >
                          {acc.badge}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-[#EADDD0] text-center">
                <p className="text-xs text-[#837A72]">
                  Need an account for your business?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setRegisterStep(1);
                      setStepError(null);
                    }}
                    className="font-semibold text-[#747E67] hover:underline"
                  >
                    Apply for organization access
                  </button>
                </p>
              </div>
            </div>
          )}

          {/* ================= MODE: ORGANIZATION APPLICATION ================= */}
          {mode === 'register' && (
            <div className="space-y-5">
              {/* Stepper Header */}
              <div className="border-b border-[#EADDD0] pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-[#1B1713]">
                    {registerStep === 1 && '1. Account & Contact Details'}
                    {registerStep === 2 && '2. Business Credentials & Documents'}
                    {registerStep === 3 && '3. Review & Submit Application'}
                  </h2>
                  <div className="flex items-center gap-3">
                    {registerStep < 3 && (
                      <button
                        type="button"
                        onClick={handleFillDummyApplication}
                        className="text-xs px-2.5 py-1 rounded-lg bg-[#EADDD0] hover:bg-[#DDD4C8] text-[#3E2B22] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Fill Dummy Example
                      </button>
                    )}
                    <span className="text-xs font-mono font-medium text-[#3E2B22] whitespace-nowrap">
                      Step {registerStep} of 3
                    </span>
                  </div>
                </div>
                <p className="text-xs text-[#837A72] mt-0.5">
                  Applications are reviewed by an administrator before operational portal features are enabled.
                </p>
              </div>

              {stepError && (
                <div className="p-3 bg-[#EADDD0] border border-[#837A72] rounded-lg flex items-center gap-2 text-xs text-[#3E2B22]">
                  <AlertCircle className="w-4 h-4 shrink-0 text-[#3E2B22]" />
                  <span>{stepError}</span>
                </div>
              )}

              {/* STEP 1: Account & Email Verification */}
              {registerStep === 1 && (
                <form onSubmit={handleStep1Proceed} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-[#1B1713] mb-1">
                        Legal Organization Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={accountData.organizationName}
                        onChange={(e) => setAccountData({ ...accountData, organizationName: e.target.value })}
                        placeholder="e.g. Horizon Electronics Pvt. Ltd."
                        className="w-full px-3 py-2 text-xs border border-[#DDD4C8] rounded-lg text-[#1B1713] bg-[#F6F2EA]/40 focus:outline-hidden focus:ring-1 focus:ring-[#747E67]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#1B1713] mb-1">
                        Trade / Brand Name
                      </label>
                      <input
                        type="text"
                        value={accountData.tradeName}
                        onChange={(e) => setAccountData({ ...accountData, tradeName: e.target.value })}
                        placeholder="e.g. Horizon Tech"
                        className="w-full px-3 py-2 text-xs border border-[#DDD4C8] rounded-lg text-[#1B1713] bg-[#F6F2EA]/40 focus:outline-hidden focus:ring-1 focus:ring-[#747E67]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#1B1713] mb-1">
                        Requested Role *
                      </label>
                      <select
                        value={accountData.requestedRole}
                        onChange={(e) =>
                          setAccountData({
                            ...accountData,
                            requestedRole: e.target.value as OrganizationRole,
                          })
                        }
                        className="w-full px-3 py-2 text-xs border border-[#DDD4C8] rounded-lg bg-[#FFFFFF] text-[#1B1713] focus:outline-hidden focus:ring-1 focus:ring-[#747E67]"
                      >
                        <option value="MANUFACTURER">Manufacturer (Production & Batch Registration)</option>
                        <option value="SUPPLIER">Supplier / Distributor (Warehousing & Dispatch)</option>
                        <option value="CARRIER">Carrier / Logistics (Freight & Transit Tracking)</option>
                        <option value="RETAILER">Retailer (Store Intake & Sales)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#1B1713] mb-1">
                        Applicant Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={accountData.name}
                        onChange={(e) => setAccountData({ ...accountData, name: e.target.value })}
                        placeholder="e.g. Rohan Mehta"
                        className="w-full px-3 py-2 text-xs border border-[#DDD4C8] rounded-lg text-[#1B1713] placeholder:text-[#837A72]/75 bg-[#F6F2EA]/40 focus:outline-hidden focus:ring-1 focus:ring-[#747E67]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#1B1713] mb-1">
                        Phone Number *
                      </label>
                      <input
                        type="tel"
                        required
                        value={accountData.phone}
                        onChange={(e) => setAccountData({ ...accountData, phone: e.target.value })}
                        placeholder="e.g. +91 98450 12345"
                        className="w-full px-3 py-2 text-xs border border-[#DDD4C8] rounded-lg text-[#1B1713] placeholder:text-[#837A72]/75 bg-[#F6F2EA]/40 focus:outline-hidden focus:ring-1 focus:ring-[#747E67]"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-[#1B1713] mb-1">
                        Work Email Address *
                      </label>
                      <input
                        type="email"
                        required
                        value={accountData.email}
                        onChange={(e) => {
                          setAccountData({ ...accountData, email: e.target.value });
                          if (emailVerified) {
                            setEmailVerified(false);
                            setEmailOtpSent(false);
                            setEmailOtpInput('');
                          }
                        }}
                        placeholder="e.g. rohan.mehta@horizontech.example"
                        className="w-full px-3 py-2 text-xs border border-[#DDD4C8] rounded-lg text-[#1B1713] placeholder:text-[#837A72]/75 bg-[#F6F2EA]/40 focus:outline-hidden focus:ring-1 focus:ring-[#747E67]"
                      />
                    </div>

                    {/* Email Verification Section */}
                    <div className="sm:col-span-2 pt-3 border-t border-[#EADDD0] space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#1B1713] flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-[#747E67]" />
                          Work Email Verification
                        </span>
                        {emailVerified ? (
                          <span className="text-xs font-semibold text-[#747E67] flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Verified
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={handleSendEmailCode}
                            className="text-xs font-semibold text-[#3E2B22] hover:underline"
                          >
                            {emailOtpSent ? 'Resend code' : 'Send verification code'}
                          </button>
                        )}
                      </div>

                      {!emailVerified && (
                        <div className="space-y-2">
                          {emailOtpSent && (
                            <p className="text-[11px] text-[#3E2B22]">
                              Demo verification code: <strong className="font-mono">849201</strong>
                            </p>
                          )}
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                            <input
                              type="text"
                              placeholder="Enter 6-digit verification code"
                              value={emailOtpInput}
                              onChange={(e) => {
                                setEmailOtpInput(e.target.value);
                                setEmailOtpError(null);
                              }}
                              className="flex-1 text-xs px-3 py-1.5 bg-[#F6F2EA]/40 border border-[#DDD4C8] rounded-md font-mono text-[#1B1713]"
                            />
                            <button
                              type="button"
                              onClick={handleVerifyEmailCode}
                              className="text-xs px-4 py-1.5 bg-[#747E67] hover:bg-[#5E6752] text-[#FFFFFF] font-semibold rounded-md whitespace-nowrap"
                            >
                              Verify Email
                            </button>
                          </div>
                          {emailOtpError && (
                            <p className="text-[11px] text-[#3E2B22]">{emailOtpError}</p>
                          )}
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#1B1713] mb-1">
                        Password *
                      </label>
                      <input
                        type="password"
                        required
                        value={accountData.password}
                        onChange={(e) => setAccountData({ ...accountData, password: e.target.value })}
                        placeholder="Minimum 6 characters"
                        className="w-full px-3 py-2 text-xs border border-[#DDD4C8] rounded-lg text-[#1B1713] bg-[#F6F2EA]/40 focus:outline-hidden focus:ring-1 focus:ring-[#747E67]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#1B1713] mb-1">
                        Confirm Password *
                      </label>
                      <input
                        type="password"
                        required
                        value={accountData.confirmPassword}
                        onChange={(e) => setAccountData({ ...accountData, confirmPassword: e.target.value })}
                        placeholder="Re-enter password"
                        className="w-full px-3 py-2 text-xs border border-[#DDD4C8] rounded-lg text-[#1B1713] bg-[#F6F2EA]/40 focus:outline-hidden focus:ring-1 focus:ring-[#747E67]"
                      />
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#EADDD0] flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setMode('signin')}
                      className="text-xs text-[#837A72] hover:text-[#1B1713]"
                    >
                      Already registered? Sign in
                    </button>
                    <button
                      type="submit"
                      className="flex items-center gap-1.5 py-2 px-5 text-xs font-semibold rounded-lg text-[#FFFFFF] bg-[#747E67] hover:bg-[#5E6752] cursor-pointer"
                    >
                      <span>Continue to Credentials</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 2: Role-tailored Credentials & Supporting Documents */}
              {registerStep === 2 && (
                <form onSubmit={handleStep2Proceed} className="space-y-4">
                  <div className="pb-3 border-b border-[#EADDD0] text-xs">
                    <span className="font-bold text-[#1B1713]">
                      {formatRoleLabel(accountData.requestedRole)} Requirements
                    </span>
                    <p className="text-[#837A72] text-[11px] mt-0.5">
                      {accountData.requestedRole === 'MANUFACTURER' &&
                        'Provide your manufacturing facility address, industry sector, GSTIN, and corporate or trade registration details.'}
                      {accountData.requestedRole === 'SUPPLIER' &&
                        'Provide your distribution warehouse address, product sector, GSTIN, and wholesale trade registration.'}
                      {accountData.requestedRole === 'CARRIER' &&
                        'Provide your logistics hub address, GSTIN, transport carriage permit number, and fleet details.'}
                      {accountData.requestedRole === 'RETAILER' &&
                        'Provide your store operating address, product category, GSTIN, and shop or business registration number.'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-[#1B1713] mb-1">
                        Industry / Product Category *
                      </label>
                      <select
                        value={credentialsData.industrySector}
                        onChange={(e) => setCredentialsData({ ...credentialsData, industrySector: e.target.value })}
                        className="w-full px-3 py-2 text-xs border border-[#DDD4C8] rounded-lg bg-[#FFFFFF] text-[#1B1713] focus:outline-hidden focus:ring-1 focus:ring-[#747E67]"
                      >
                        {industrySectors.map((sector) => (
                          <option key={sector} value={sector}>
                            {sector}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-[#1B1713] mb-1">
                        Operating Facility / Business Address *
                      </label>
                      <input
                        type="text"
                        required
                        value={credentialsData.facilityLocation}
                        onChange={(e) => setCredentialsData({ ...credentialsData, facilityLocation: e.target.value })}
                        placeholder="e.g. Plot 14, Electronic City Phase 2, Hosur Road"
                        className="w-full px-3 py-2 text-xs border border-[#DDD4C8] rounded-lg text-[#1B1713] placeholder:text-[#837A72]/75 bg-[#F6F2EA]/40 focus:outline-hidden focus:ring-1 focus:ring-[#747E67]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#1B1713] mb-1">
                        City *
                      </label>
                      <input
                        type="text"
                        required
                        value={credentialsData.city}
                        onChange={(e) => setCredentialsData({ ...credentialsData, city: e.target.value })}
                        placeholder="e.g. Bengaluru"
                        className="w-full px-3 py-2 text-xs border border-[#DDD4C8] rounded-lg text-[#1B1713] placeholder:text-[#837A72]/75 bg-[#F6F2EA]/40 focus:outline-hidden focus:ring-1 focus:ring-[#747E67]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#1B1713] mb-1">
                        State / Province *
                      </label>
                      <input
                        type="text"
                        required
                        value={credentialsData.state}
                        onChange={(e) => setCredentialsData({ ...credentialsData, state: e.target.value })}
                        placeholder="e.g. Karnataka"
                        className="w-full px-3 py-2 text-xs border border-[#DDD4C8] rounded-lg text-[#1B1713] placeholder:text-[#837A72]/75 bg-[#F6F2EA]/40 focus:outline-hidden focus:ring-1 focus:ring-[#747E67]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#1B1713] mb-1">
                        GST Number / Tax ID (GSTIN) *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={15}
                        value={credentialsData.gstNumber}
                        onChange={(e) => setCredentialsData({ ...credentialsData, gstNumber: e.target.value.toUpperCase() })}
                        placeholder="e.g. 29AABCH4412K1Z5"
                        className="w-full px-3 py-2 text-xs border border-[#DDD4C8] rounded-lg font-mono text-[#1B1713] placeholder:text-[#837A72]/75 bg-[#F6F2EA]/40 focus:outline-hidden focus:ring-1 focus:ring-[#747E67]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#1B1713] mb-1">
                        PAN / Tax Account No. (Optional)
                      </label>
                      <input
                        type="text"
                        maxLength={10}
                        value={credentialsData.panNumber}
                        onChange={(e) => setCredentialsData({ ...credentialsData, panNumber: e.target.value.toUpperCase() })}
                        placeholder="e.g. AABCH4412K"
                        className="w-full px-3 py-2 text-xs border border-[#DDD4C8] rounded-lg font-mono text-[#1B1713] placeholder:text-[#837A72]/75 bg-[#F6F2EA]/40 focus:outline-hidden focus:ring-1 focus:ring-[#747E67]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#1B1713] mb-1">
                        Company Registration / CIN (Optional)
                      </label>
                      <input
                        type="text"
                        value={credentialsData.cinNumber}
                        onChange={(e) => setCredentialsData({ ...credentialsData, cinNumber: e.target.value.toUpperCase() })}
                        placeholder="e.g. U31900KA2022PTC104512"
                        className="w-full px-3 py-2 text-xs border border-[#DDD4C8] rounded-lg font-mono text-[#1B1713] placeholder:text-[#837A72]/75 bg-[#F6F2EA]/40 focus:outline-hidden focus:ring-1 focus:ring-[#747E67]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#1B1713] mb-1">
                        Trade / Industry License No. (Optional)
                      </label>
                      <input
                        type="text"
                        value={credentialsData.tradeLicense}
                        onChange={(e) => setCredentialsData({ ...credentialsData, tradeLicense: e.target.value })}
                        placeholder="e.g. KA-IND-2024-4092"
                        className="w-full px-3 py-2 text-xs border border-[#DDD4C8] rounded-lg font-mono text-[#1B1713] placeholder:text-[#837A72]/75 bg-[#F6F2EA]/40 focus:outline-hidden focus:ring-1 focus:ring-[#747E67]"
                      />
                    </div>

                    {/* Role-specific fields */}
                    {accountData.requestedRole === 'CARRIER' && (
                      <>
                        <div>
                          <label className="block text-xs font-medium text-[#1B1713] mb-1">
                            Carriage / Transport Permit Number *
                          </label>
                          <input
                            type="text"
                            required
                            value={credentialsData.transportPermit}
                            onChange={(e) => setCredentialsData({ ...credentialsData, transportPermit: e.target.value })}
                            placeholder="e.g. NP/2026/MH/10482"
                            className="w-full px-3 py-2 text-xs border border-[#DDD4C8] rounded-lg font-mono text-[#1B1713] bg-[#F6F2EA]/40 focus:outline-hidden focus:ring-1 focus:ring-[#747E67]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#1B1713] mb-1">
                            Fleet Size & Vehicle Types
                          </label>
                          <input
                            type="text"
                            value={credentialsData.fleetDetails}
                            onChange={(e) => setCredentialsData({ ...credentialsData, fleetDetails: e.target.value })}
                            placeholder="e.g. 18 Box Trucks, 6 Refrigerated Vans"
                            className="w-full px-3 py-2 text-xs border border-[#DDD4C8] rounded-lg text-[#1B1713] bg-[#F6F2EA]/40 focus:outline-hidden focus:ring-1 focus:ring-[#747E67]"
                          />
                        </div>
                      </>
                    )}

                    {accountData.requestedRole === 'RETAILER' && (
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-[#1B1713] mb-1">
                          Shop & Establishment Registration No. *
                        </label>
                        <input
                          type="text"
                          required
                          value={credentialsData.shopRegistration}
                          onChange={(e) => setCredentialsData({ ...credentialsData, shopRegistration: e.target.value })}
                          placeholder="e.g. KA/BLR/2025/99120"
                          className="w-full px-3 py-2 text-xs border border-[#DDD4C8] rounded-lg font-mono text-[#1B1713] bg-[#F6F2EA]/40 focus:outline-hidden focus:ring-1 focus:ring-[#747E67]"
                        />
                      </div>
                    )}
                  </div>

                  {/* Business Registry Check (Demo) */}
                  <div className="pt-3 border-t border-[#EADDD0] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#1B1713] flex items-center gap-1.5">
                        <Search className="w-3.5 h-3.5 text-[#747E67]" />
                        Business Registry Pre-Check (Demo)
                      </span>
                      <button
                        type="button"
                        onClick={handleTestSimulatedLookup}
                        className="text-xs px-3 py-1 bg-[#EADDD0] hover:bg-[#DDD4C8] text-[#3E2B22] font-semibold rounded-md"
                      >
                        Check Registration
                      </button>
                    </div>

                    {simulatedCheckResult && (
                      <div className="p-2.5 bg-[#A9D1AB]/25 border border-[#A9D1AB] rounded-md text-xs text-[#1B1713]">
                        {simulatedCheckResult}
                      </div>
                    )}
                  </div>

                  {/* Supporting Document Uploads */}
                  <div className="space-y-2.5 pt-3 border-t border-[#EADDD0]">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-[#1B1713]">
                        Supporting Documents ({uploadedDocs.length})
                      </label>
                      <span className="text-[11px] text-[#837A72]">
                        GST certificate, business registration, or relevant licenses
                      </span>
                    </div>

                    {uploadedDocs.length > 0 && (
                      <div className="border border-[#DDD4C8] rounded-md divide-y divide-[#EADDD0]">
                        {uploadedDocs.map((doc) => (
                          <div
                            key={doc.id}
                            className="px-3 py-2 bg-[#FFFFFF] flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <FileText className="w-3.5 h-3.5 text-[#747E67] shrink-0" />
                              <div className="truncate">
                                <span className="font-medium text-[#1B1713]">{doc.title}</span>
                                <span className="text-[11px] text-[#837A72] ml-2">
                                  ({doc.fileName} · {doc.fileSize})
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveDocument(doc.id)}
                              className="p-1 text-[#837A72] hover:text-[#3E2B22] shrink-0"
                              title="Remove document"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
                      <select
                        value={docTypeSelection}
                        onChange={(e) => setDocTypeSelection(e.target.value as OrgDocument['docType'])}
                        className="sm:col-span-4 px-2.5 py-1.5 text-xs bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg text-[#1B1713]"
                      >
                        <option value="gst_certificate">GST Certificate</option>
                        <option value="incorporation_certificate">Business Registration / CIN</option>
                        <option value="pan_card">Tax / PAN Card</option>
                        <option value="trade_license">Trade / Industry License</option>
                        <option value="factory_license">Factory / Quality Certificate</option>
                        <option value="transport_permit">Transport Permit</option>
                        <option value="shop_establishment_act">Shop Registration</option>
                        <option value="other">Other Document</option>
                      </select>

                      <input
                        type="text"
                        placeholder="Document label (optional if choosing file)"
                        value={newDocTitle}
                        onChange={(e) => setNewDocTitle(e.target.value)}
                        className="sm:col-span-5 px-3 py-1.5 text-xs bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg text-[#1B1713]"
                      />

                      <div className="sm:col-span-3 flex gap-1.5">
                        <input
                          ref={fileInputRef}
                          type="file"
                          multiple
                          accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                          onChange={handleFileUpload}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="flex-1 flex items-center justify-center gap-1 px-2.5 py-1.5 bg-[#EADDD0] text-[#3E2B22] text-xs font-semibold rounded-lg hover:bg-[#DDD4C8] whitespace-nowrap"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload</span>
                        </button>
                        {newDocTitle.trim() && (
                          <button
                            type="button"
                            onClick={handleAddDocumentReference}
                            className="px-2.5 py-1.5 bg-[#747E67] text-[#FFFFFF] text-xs font-semibold rounded-lg hover:bg-[#5E6752]"
                          >
                            Add
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#EADDD0] flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setRegisterStep(1)}
                      className="flex items-center gap-1 text-xs text-[#837A72] hover:text-[#1B1713]"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back
                    </button>
                    <button
                      type="submit"
                      className="flex items-center gap-1.5 py-2 px-5 text-xs font-semibold rounded-lg text-[#FFFFFF] bg-[#747E67] hover:bg-[#5E6752] cursor-pointer"
                    >
                      <span>Review Application</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 3: Review & Submit */}
              {registerStep === 3 && (
                <form onSubmit={handleFinalSubmit} className="space-y-5">
                  <div className="space-y-3 text-xs">
                    <div className="flex items-center justify-between border-b border-[#EADDD0] pb-2">
                      <span className="font-bold text-[#1B1713]">Application Summary</span>
                      <span className="text-xs font-medium text-[#747E67]">Ready to Submit</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-xs py-1">
                      <div>
                        <span className="text-[#837A72] block text-[11px]">Organization</span>
                        <strong className="text-[#1B1713]">{accountData.organizationName}</strong>
                      </div>
                      <div>
                        <span className="text-[#837A72] block text-[11px]">Requested Role</span>
                        <strong className="text-[#747E67]">{formatRoleLabel(accountData.requestedRole)}</strong>
                      </div>
                      <div>
                        <span className="text-[#837A72] block text-[11px]">Sector</span>
                        <strong className="text-[#1B1713]">{credentialsData.industrySector}</strong>
                      </div>
                      <div>
                        <span className="text-[#837A72] block text-[11px]">Applicant</span>
                        <strong className="text-[#1B1713]">{accountData.name}</strong>
                      </div>
                      <div>
                        <span className="text-[#837A72] block text-[11px]">Email</span>
                        <strong className="text-[#1B1713]">{accountData.email}</strong>
                      </div>
                      <div>
                        <span className="text-[#837A72] block text-[11px]">GSTIN</span>
                        <strong className="font-mono text-[#1B1713]">{credentialsData.gstNumber}</strong>
                      </div>
                      {credentialsData.cinNumber && (
                        <div>
                          <span className="text-[#837A72] block text-[11px]">Company Reg / CIN</span>
                          <strong className="font-mono text-[#1B1713]">{credentialsData.cinNumber}</strong>
                        </div>
                      )}
                      {credentialsData.tradeLicense && (
                        <div>
                          <span className="text-[#837A72] block text-[11px]">Trade / Industry License</span>
                          <strong className="font-mono text-[#1B1713]">{credentialsData.tradeLicense}</strong>
                        </div>
                      )}
                      <div className="sm:col-span-2">
                        <span className="text-[#837A72] block text-[11px]">Location</span>
                        <strong className="text-[#1B1713]">
                          {credentialsData.facilityLocation}, {credentialsData.city}, {credentialsData.state}
                        </strong>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-[#EADDD0] text-xs text-[#837A72]">
                      Attached Documents: <strong className="text-[#1B1713]">{uploadedDocs.length}</strong>
                      {uploadedDocs.length > 0 && (
                        <span> ({uploadedDocs.map((d) => d.title).join(', ')})</span>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#EADDD0] text-xs text-[#3E2B22] space-y-1">
                    <div className="flex items-center gap-1.5 font-semibold text-[#1B1713]">
                      <ShieldCheck className="w-4 h-4 text-[#747E67]" />
                      <span>Verification & Approval Notice</span>
                    </div>
                    <p className="text-xs leading-relaxed text-[#837A72]">
                      After submission, your application enters the Admin Review Queue with{' '}
                      <strong className="text-[#1B1713]">Pending Review</strong> status. Operational features remain locked until an administrator reviews your details and approves your organization.
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[#EADDD0] flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setRegisterStep(2)}
                      className="flex items-center gap-1 text-xs text-[#837A72] hover:text-[#1B1713]"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back to Credentials
                    </button>
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex items-center gap-1.5 py-2.5 px-6 text-xs font-semibold rounded-lg text-[#FFFFFF] bg-[#747E67] hover:bg-[#5E6752] disabled:opacity-50 cursor-pointer"
                    >
                      <span>{loading ? 'Submitting...' : 'Submit Application'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
