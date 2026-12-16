import React from 'react';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import type { RoleName } from '../types';
import { useAuth } from '../context/AuthContext';
import { formatRoleLabel } from '../utils/formatters';

interface RoleGuardProps {
  allowedRoles: RoleName[];
  sectionName?: string;
  onNavigateHome?: () => void;
  children: React.ReactNode;
}

export const RoleGuard: React.FC<RoleGuardProps> = ({
  allowedRoles,
  sectionName = 'this operational screen',
  onNavigateHome,
  children,
}) => {
  const { user } = useAuth();

  if (!user || !allowedRoles.includes(user.role)) {
    const allowedText = allowedRoles.map((r) => formatRoleLabel(r)).join(', ');
    return (
      <div className="max-w-2xl mx-auto my-8 bg-[#FFFFFF] border border-[#DDD4C8] rounded-xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-lg bg-[#EADDD0] text-[#3E2B22] shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#1B1713]">
              Access Restricted — No Operational Access
            </h2>
            <p className="text-xs text-[#837A72] mt-1 leading-relaxed">
              Your signed-in role ({formatRoleLabel(user?.role)}) does not have permission to access{' '}
              <span className="font-semibold text-[#1B1713]">{sectionName}</span>.
            </p>
          </div>
        </div>

        <div className="p-3.5 bg-[#F6F2EA] border border-[#DDD4C8] rounded-lg text-xs text-[#3E2B22] space-y-1">
          <div>
            <span className="font-semibold text-[#1B1713]">Required role:</span> {allowedText}
          </div>
          <div>
            <span className="font-semibold text-[#1B1713]">Current account:</span>{' '}
            {user ? `${user.name} (${user.email})` : 'Unauthenticated'}
          </div>
        </div>

        {onNavigateHome && (
          <div className="flex justify-end">
            <button
              onClick={onNavigateHome}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#3E2B22] hover:bg-[#1B1713] text-[#F6F2EA] text-xs font-semibold transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Return to Permitted View
            </button>
          </div>
        )}
      </div>
    );
  }

  return <>{children}</>;
};
