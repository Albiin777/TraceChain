import React, { useState } from 'react';
import type { AppNotification, PortalUser, RoleName } from '../types';
import { authService } from '../services/authService';
import { formatApprovalStatusLabel, formatRoleLabel } from '../utils/formatters';
import {
  Bell,
  LogOut,
  ChevronDown,
  Layers,
  Truck,
  Warehouse,
  Factory,
  Store,
  ShieldCheck,
  Check,
  ScanLine,
  BarChart3,
  UserCheck,
} from 'lucide-react';

interface NavbarProps {
  currentUser: PortalUser;
  onSwitchRole: (user: PortalUser) => void;
  onLogout: () => void;
  activeView: string;
  onNavigate: (view: string) => void;
  onOpenScanner: () => void;
  notifications: AppNotification[];
  onMarkNotificationRead: (id: string) => void;
  onClearNotifications: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentUser,
  onSwitchRole,
  onLogout,
  activeView,
  onNavigate,
  onOpenScanner,
  notifications,
  onMarkNotificationRead,
  onClearNotifications,
}) => {
  const [showRoleDropdown, setShowRoleDropdown] = useState(false);
  const [showNotifPopover, setShowNotifPopover] = useState(false);

  const unreadCount = notifications.filter(
    (n) => !n.read && (n.roleTarget === 'all' || n.roleTarget === currentUser.role)
  ).length;

  const relevantNotifs = notifications.filter(
    (n) => n.roleTarget === 'all' || n.roleTarget === currentUser.role
  );

  const getRoleIcon = (role: RoleName) => {
    switch (role) {
      case 'ADMIN':
        return <ShieldCheck className="w-3.5 h-3.5 text-[#A9D1AB]" />;
      case 'MANUFACTURER':
        return <Factory className="w-3.5 h-3.5" />;
      case 'SUPPLIER':
        return <Warehouse className="w-3.5 h-3.5" />;
      case 'CARRIER':
        return <Truck className="w-3.5 h-3.5" />;
      case 'RETAILER':
        return <Store className="w-3.5 h-3.5" />;
      case 'CONSUMER':
        return <UserCheck className="w-3.5 h-3.5" />;
      default:
        return <Layers className="w-3.5 h-3.5" />;
    }
  };

  const isAdmin = currentUser.role === 'ADMIN';
  const isConsumer = currentUser.role === 'CONSUMER';
  const isApproved = isAdmin || currentUser.approvalStatus === 'approved';
  const isOperationalRole = isApproved && !isAdmin && !isConsumer;
  const approvalStatusDisplay = formatApprovalStatusLabel(
    currentUser.approvalStatus || (isAdmin ? 'approved' : 'pending_review')
  );

  return (
    <header className="sticky top-0 z-40 bg-[#FFFFFF] border-b border-[#DDD4C8]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-6 h-16">
        {/* Brand Wordmark */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => onNavigate(isAdmin ? 'admin_portal' : 'dashboard')}
            className="flex items-center gap-2.5 text-[#1B1713] hover:opacity-90 transition-opacity"
          >
            <div className="w-8 h-8 rounded-md bg-[#3E2B22] flex items-center justify-center text-[#F6F2EA] font-bold text-sm">
              TC
            </div>
            <div className="flex flex-col text-left">
              <span className="text-base font-bold tracking-tight text-[#1B1713] leading-none">
                TraceChain
              </span>
              <span className="text-[10px] text-[#837A72] font-mono tracking-tight mt-0.5">
                Supply Chain Platform
              </span>
            </div>
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="hidden md:flex items-center gap-5 text-xs font-medium text-[#837A72]">
          {isAdmin ? (
            <button
              onClick={() => onNavigate('admin_portal')}
              className={`whitespace-nowrap shrink-0 transition-colors py-1 flex items-center gap-1.5 ${
                activeView === 'admin_portal' || activeView === 'dashboard'
                  ? 'text-[#1B1713] font-semibold border-b-2 border-[#747E67]'
                  : 'hover:text-[#1B1713] border-b-2 border-transparent'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#747E67]" />
              Admin Verification Portal
            </button>
          ) : (
            <button
              onClick={() => onNavigate('dashboard')}
              className={`whitespace-nowrap shrink-0 transition-colors py-1 ${
                activeView === 'dashboard'
                  ? 'text-[#1B1713] font-semibold border-b-2 border-[#747E67]'
                  : 'hover:text-[#1B1713] border-b-2 border-transparent'
              }`}
            >
              {isConsumer ? 'Portal Access' : isApproved ? 'Operational Portal' : 'Application Status'}
            </button>
          )}

          {isApproved && !isConsumer && (
            <>
              <button
                onClick={() => onNavigate('products')}
                className={`whitespace-nowrap shrink-0 transition-colors py-1 ${
                  activeView === 'products'
                    ? 'text-[#1B1713] font-semibold border-b-2 border-[#747E67]'
                    : 'hover:text-[#1B1713] border-b-2 border-transparent'
                }`}
              >
                Products
              </button>
              <button
                onClick={() => onNavigate('shipments')}
                className={`whitespace-nowrap shrink-0 transition-colors py-1 ${
                  activeView === 'shipments'
                    ? 'text-[#1B1713] font-semibold border-b-2 border-[#747E67]'
                    : 'hover:text-[#1B1713] border-b-2 border-transparent'
                }`}
              >
                Shipments & Custody
              </button>
              {isOperationalRole && (
                <button
                  onClick={() => onNavigate('analytics')}
                  className={`whitespace-nowrap shrink-0 transition-colors py-1 flex items-center gap-1 ${
                    activeView === 'analytics'
                      ? 'text-[#1B1713] font-semibold border-b-2 border-[#747E67]'
                      : 'hover:text-[#1B1713] border-b-2 border-transparent'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5 text-[#747E67]" />
                  Analytics & Reports
                </button>
              )}
            </>
          )}

          <button
            onClick={() => onNavigate('ledger')}
            className={`whitespace-nowrap shrink-0 transition-colors py-1 flex items-center gap-1 ${
              activeView === 'ledger'
                ? 'text-[#1B1713] font-semibold border-b-2 border-[#747E67]'
                : 'hover:text-[#1B1713] border-b-2 border-transparent'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Blockchain Ledger
          </button>
          <button
            onClick={() => onNavigate('events')}
            className={`whitespace-nowrap shrink-0 transition-colors py-1 ${
              activeView === 'events'
                ? 'text-[#1B1713] font-semibold border-b-2 border-[#747E67]'
                : 'hover:text-[#1B1713] border-b-2 border-transparent'
            }`}
          >
            Audit Trail
          </button>
        </nav>

        {/* Actions & Role Context */}
        <div className="flex items-center gap-2.5 shrink-0">
          {isApproved && (
            <button
              onClick={onOpenScanner}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#F6F2EA] bg-[#3E2B22] hover:bg-[#1B1713] rounded-lg transition-colors whitespace-nowrap shrink-0"
              title="Scan or Decode Batch QR Code (FR3)"
            >
              <ScanLine className="w-3.5 h-3.5 text-[#A9D1AB]" />
              <span>Scan QR</span>
            </button>
          )}

          {/* User Account & Role Badge */}
          <div className="relative">
            <button
              onClick={() => setShowRoleDropdown(!showRoleDropdown)}
              className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-[#1B1713] bg-[#F6F2EA] hover:bg-[#EADDD0] rounded-lg transition-colors border border-[#DDD4C8]"
              title="Account & Switch Demo Profile"
            >
              <div className="p-1 rounded bg-[#EADDD0] text-[#3E2B22]">
                {getRoleIcon(currentUser.role)}
              </div>
              <div className="text-left hidden sm:block">
                <div className="font-semibold text-[#1B1713] leading-tight truncate max-w-[150px]">
                  {currentUser.organization || currentUser.name}
                </div>
                <div className="text-[10px] text-[#837A72] leading-none mt-0.5">
                  {formatRoleLabel(currentUser.role)} · {isApproved ? 'Certified' : approvalStatusDisplay}
                </div>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-[#837A72]" />
            </button>

            {showRoleDropdown && (
              <div className="absolute right-0 mt-2 w-80 bg-[#FFFFFF] rounded-lg shadow-lg border border-[#DDD4C8] py-2 z-50">
                <div className="px-3.5 py-2 border-b border-[#EADDD0] bg-[#F6F2EA]">
                  <p className="text-[11px] font-bold text-[#1B1713] truncate">
                    {currentUser.organization || currentUser.name}
                  </p>
                  <p className="text-[10px] text-[#837A72] mt-0.5">
                    Org ID:{' '}
                    <span className="font-mono font-semibold text-[#3E2B22]">
                      {currentUser.organizationId}
                    </span>
                  </p>
                  <div className="mt-1 flex items-center gap-1.5">
                    <span className="text-[10px] text-[#837A72]">Approval Status:</span>
                    {isApproved ? (
                      <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-[#A9D1AB] text-[#1B1713]">
                        CERTIFIED ACTIVE
                      </span>
                    ) : (
                      <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-[#EADDD0] text-[#3E2B22] uppercase">
                        {approvalStatusDisplay}
                      </span>
                    )}
                  </div>
                </div>

                <div className="px-3.5 py-1.5 border-b border-[#EADDD0]">
                  <p className="text-[10px] font-bold text-[#837A72] uppercase tracking-wider">
                    Switch Test Account / Organization
                  </p>
                </div>

                <div className="max-h-64 overflow-y-auto divide-y divide-[#EADDD0]/50">
                  {authService.getRegisteredUsers().map((usr) => (
                    <button
                      key={usr.userId}
                      onClick={() => {
                        onSwitchRole(usr);
                        setShowRoleDropdown(false);
                      }}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 text-left text-xs transition-colors ${
                        currentUser.userId === usr.userId
                          ? 'bg-[#EADDD0] text-[#1B1713] font-semibold'
                          : 'text-[#1B1713] hover:bg-[#F6F2EA]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="p-1 rounded bg-[#EADDD0] text-[#3E2B22] shrink-0">
                          {getRoleIcon(usr.role)}
                        </div>
                        <div className="truncate">
                          <div className="font-medium text-[#1B1713] truncate">
                            {usr.organization || usr.name}
                          </div>
                          <div className="text-[10px] text-[#837A72] flex items-center gap-1.5">
                            <span className="font-semibold text-[#747E67]">
                              {formatRoleLabel(usr.role)}
                            </span>
                            <span>·</span>
                            <span>{usr.name}</span>
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 flex items-center gap-1.5">
                        {usr.approvalStatus === 'approved' || usr.role === 'ADMIN' ? (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#A9D1AB] text-[#1B1713] font-bold">
                            OK
                          </span>
                        ) : (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#DDD4C8] text-[#3E2B22]">
                            Pending
                          </span>
                        )}
                        {currentUser.userId === usr.userId && (
                          <Check className="w-3.5 h-3.5 text-[#747E67]" />
                        )}
                      </div>
                    </button>
                  ))}
                </div>

                <div className="p-2 border-t border-[#EADDD0]">
                  <button
                    onClick={onLogout}
                    className="w-full flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold text-[#3E2B22] hover:bg-[#F6F2EA] rounded-lg transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Notifications Popover */}
          <div className="relative">
            <button
              onClick={() => setShowNotifPopover(!showNotifPopover)}
              className="relative p-2 text-[#837A72] hover:text-[#1B1713] hover:bg-[#F6F2EA] rounded-lg transition-colors cursor-pointer"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-[#747E67] rounded-full ring-2 ring-[#FFFFFF]" />
              )}
            </button>

            {showNotifPopover && (
              <div className="absolute right-0 mt-2 w-80 bg-[#FFFFFF] rounded-lg shadow-lg border border-[#DDD4C8] overflow-hidden z-50">
                <div className="flex items-center justify-between px-4 py-3 border-b border-[#EADDD0] bg-[#F6F2EA]">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[#1B1713]">Notifications</span>
                    {unreadCount > 0 && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 bg-[#A9D1AB] text-[#1B1713] font-medium rounded">
                        {unreadCount} new
                      </span>
                    )}
                  </div>
                  {relevantNotifs.length > 0 && (
                    <button
                      onClick={onClearNotifications}
                      className="text-[11px] text-[#837A72] hover:text-[#1B1713] transition-colors"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div className="max-h-72 overflow-y-auto divide-y divide-[#EADDD0]">
                  {relevantNotifs.length === 0 ? (
                    <div className="py-6 text-center text-xs text-[#837A72]">
                      No notifications yet
                    </div>
                  ) : (
                    relevantNotifs.slice(0, 8).map((notif) => (
                      <div
                        key={notif.id}
                        onClick={() => onMarkNotificationRead(notif.id)}
                        className={`p-3 text-xs cursor-pointer transition-colors ${
                          notif.read
                            ? 'bg-[#FFFFFF] text-[#837A72]'
                            : 'bg-[#F6F2EA]/60 text-[#1B1713] font-medium'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-semibold text-[11px] text-[#1B1713]">
                            {notif.title}
                          </span>
                          <span className="text-[9px] text-[#837A72]">
                            {new Date(notif.timestamp).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <p className="text-[11px] leading-relaxed text-[#3E2B22]">{notif.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Logout Button */}
          <button
            onClick={onLogout}
            className="p-2 text-[#837A72] hover:text-[#1B1713] hover:bg-[#F6F2EA] rounded-lg transition-colors cursor-pointer"
            title="Sign Out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Mobile Navigation Bar */}
      <div className="md:hidden border-t border-[#EADDD0] px-4 py-2 flex items-center gap-4 overflow-x-auto text-xs font-medium text-[#837A72] bg-[#F6F2EA]/50">
        <button
          onClick={() => onNavigate(isAdmin ? 'admin_portal' : 'dashboard')}
          className={`whitespace-nowrap shrink-0 ${
            activeView === 'dashboard' || activeView === 'admin_portal'
              ? 'text-[#1B1713] font-semibold'
              : ''
          }`}
        >
          {isAdmin ? 'Admin Portal' : isConsumer ? 'Access' : isApproved ? 'Portal' : 'Status'}
        </button>
        {isApproved && !isConsumer && (
          <>
            <button
              onClick={() => onNavigate('products')}
              className={`whitespace-nowrap shrink-0 ${
                activeView === 'products' ? 'text-[#1B1713] font-semibold' : ''
              }`}
            >
              Products
            </button>
            <button
              onClick={() => onNavigate('shipments')}
              className={`whitespace-nowrap shrink-0 ${
                activeView === 'shipments' ? 'text-[#1B1713] font-semibold' : ''
              }`}
            >
              Shipments
            </button>
            {isOperationalRole && (
              <button
                onClick={() => onNavigate('analytics')}
                className={`whitespace-nowrap shrink-0 ${
                  activeView === 'analytics' ? 'text-[#1B1713] font-semibold' : ''
                }`}
              >
                Analytics
              </button>
            )}
          </>
        )}
        <button
          onClick={() => onNavigate('ledger')}
          className={`whitespace-nowrap shrink-0 ${
            activeView === 'ledger' ? 'text-[#1B1713] font-semibold' : ''
          }`}
        >
          Ledger
        </button>
        <button
          onClick={() => onNavigate('events')}
          className={`whitespace-nowrap shrink-0 ${
            activeView === 'events' ? 'text-[#1B1713] font-semibold' : ''
          }`}
        >
          Audit Trail
        </button>
      </div>
    </header>
  );
};
