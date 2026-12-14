import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import * as authService from '../services/authService';
import { MockAuthAccount, RoleName } from '../types';
import { ShieldCheck, Store, UserCheck, ArrowRight, Loader2 } from 'lucide-react';

export const Login: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [accounts, setAccounts] = useState<MockAuthAccount[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [signingInId, setSigningInId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    authService
      .getAuthorizedAccounts()
      .then((list) => {
        if (active) setAccounts(list);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load authorized accounts.');
        }
      })
      .finally(() => {
        if (active) setLoadingAccounts(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSelectAccount = async (account: MockAuthAccount) => {
    setError(null);
    setSigningInId(account.user.userId);
    try {
      await login(account.user.email, account.password);
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSigningInId(null);
    }
  };

  const getRoleVisuals = (role: RoleName, index: number) => {
    if (role === 'RETAILER' && index === 0) {
      return {
        icon: <ShieldCheck size={20} />,
        cardClass:
          'border-[#CCE0C7] bg-[#FAF7F2] hover:border-[#6B734A] hover:bg-[#EBF3EA]/60',
        badgeBg: 'bg-[#3E2B22]',
        roleColor: 'text-[#4F7A38]',
      };
    }
    if (role === 'RETAILER') {
      return {
        icon: <Store size={20} />,
        cardClass: 'border-[#EADDD0] bg-white hover:border-[#6B734A] hover:bg-[#FAF7F2]',
        badgeBg: 'bg-[#6B734A]',
        roleColor: 'text-[#3E2B22]',
      };
    }
    return {
      icon: <UserCheck size={20} />,
      cardClass: 'border-[#EADDD0] bg-white hover:border-[#6B734A] hover:bg-[#FAF7F2]',
      badgeBg: 'bg-[#7E7469]',
      roleColor: 'text-[#7E7469]',
    };
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F2EA] p-6 text-[#1B1713]">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <div className="inline-flex items-center justify-center gap-3">
            <img
              src="/assets/TraceChain_Figtree_logo_transparent_6df742da.png"
              alt="TraceChain logo"
              className="h-11 w-11 shrink-0 object-contain"
            />
            <img
              src="/assets/TraceChain_Figtree_wordmark_transparent_a24241d2.png"
              alt="TraceChain"
              className="h-10 w-auto shrink-0 object-contain"
            />
          </div>
          <p className="mt-2 text-sm font-medium text-[#6B734A]">
            Retailer Inventory &amp; Blockchain Portal
          </p>
          <p className="mt-3 text-xs text-[#7E7469]">
            Select an authorized retailer credential to access the GreenMart Store portal:
          </p>
        </div>

        <div className="space-y-3 rounded-3xl border border-[#EADDD0] bg-white p-6 shadow-xl">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          {loadingAccounts ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#7E7469]">
              <Loader2 size={16} className="animate-spin text-[#6B734A]" />
              <span>Loading authorized credentials...</span>
            </div>
          ) : (
            accounts.map((acc, idx) => {
              const visuals = getRoleVisuals(acc.user.role, idx);
              const isSigning = signingInId === acc.user.userId;

              return (
                <button
                  key={acc.user.userId}
                  onClick={() => handleSelectAccount(acc)}
                  disabled={Boolean(signingInId)}
                  className={`flex w-full items-center justify-between rounded-2xl border p-4 text-left transition group disabled:opacity-60 ${visuals.cardClass}`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-xl text-white ${visuals.badgeBg}`}
                    >
                      {isSigning ? <Loader2 size={18} className="animate-spin" /> : visuals.icon}
                    </div>
                    <div>
                      <p className="text-sm font-bold text-[#1B1713]">{acc.user.name}</p>
                      <p className={`text-xs font-semibold ${visuals.roleColor}`}>{acc.title}</p>
                      <p className="text-[11px] text-[#7E7469]">{acc.subtitle}</p>
                    </div>
                  </div>
                  <ArrowRight
                    size={16}
                    className="text-[#8A8177] group-hover:translate-x-1 transition-transform"
                  />
                </button>
              );
            })
          )}
        </div>

        <div className="text-center text-xs text-[#8A8177]">
          Powered by Hyperledger Fabric Gateway &bull; GreenMart Node
        </div>
      </div>
    </div>
  );
};
