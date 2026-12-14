import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { AlertType } from '../types';
import { shortUuid } from '../utils/pricing';
import { Clock, Check, ArrowRight, ShieldAlert } from 'lucide-react';

export const Notifications: React.FC = () => {
  const { alerts, markAlertRead, markAllAlertsRead } = useApp();
  const [filterType, setFilterType] = useState<string>('All');
  const navigate = useNavigate();

  const filteredAlerts = alerts.filter((a) => {
    if (filterType === 'All') return true;
    if (filterType === 'unread') return !a.isRead;
    return a.alertType === filterType;
  });

  const getSeverityIndicator = (type: AlertType) => {
    switch (type) {
      case 'EXPIRED':
      case 'RECALL':
        return <span className="h-3 w-3 rounded-full bg-[#D32F2F] shrink-0" />;
      case 'NEAR_EXPIRY':
      case 'TEMPERATURE_BREACH':
        return <ShieldAlert size={16} className="text-[#E65100] shrink-0" />;
      case 'LOW_STOCK':
        return <span className="h-3 w-3 rounded-full bg-[#E65100] shrink-0" />;
      default:
        return <span className="h-3 w-3 rounded-full bg-[#7E7469] shrink-0" />;
    }
  };

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-4xl mx-auto">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1B1713] tracking-tight">Notification Center</h1>
          <p className="text-sm text-[#7E7469] mt-0.5">
            Operational warnings, cold chain alerts, expiry triggers, and recall notices.
          </p>
        </div>

        <button
          onClick={markAllAlertsRead}
          className="flex items-center gap-1.5 rounded-xl border border-[#D5C6B5] bg-white px-3.5 py-2 text-xs font-semibold text-[#1B1713] hover:bg-[#F6F2EA] transition"
        >
          <Check size={14} />
          <span>Mark All as Read</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        {[
          'All',
          'unread',
          'NEAR_EXPIRY',
          'EXPIRED',
          'LOW_STOCK',
          'TEMPERATURE_BREACH',
          'RECALL',
        ].map((cat) => (
          <button
            key={cat}
            onClick={() => setFilterType(cat)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
              filterType === cat
                ? 'bg-[#3E2B22] text-white shadow-xs'
                : 'border border-[#D5C6B5] bg-white text-[#1B1713] hover:bg-[#F6F2EA]'
            }`}
          >
            {cat === 'unread' ? 'Unread Only' : cat.replace(/_/g, ' ')}
          </button>
        ))}
      </div>

      {/* Alerts List */}
      <div className="rounded-2xl border border-[#EADDD0] bg-white shadow-2xs divide-y divide-[#F0E6D8] overflow-hidden">
        {filteredAlerts.length === 0 ? (
          <div className="p-12 text-center text-xs text-[#7E7469]">
            No alerts in this category.
          </div>
        ) : (
          filteredAlerts.map((a) => (
            <div
              key={a.alertId}
              onClick={() => {
                markAlertRead(a.alertId);
                navigate(`/batches/${a.productId}`);
              }}
              className={`flex items-start justify-between p-4 cursor-pointer transition hover:bg-[#F6F2EA]/80 ${
                !a.isRead ? 'bg-[#FAF7F2]' : 'bg-white'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="mt-1">{getSeverityIndicator(a.alertType)}</div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-[#1B1713]">
                      {a.alertType.replace(/_/g, ' ')}
                    </h3>
                    <span
                      className={`rounded-full px-2 py-0.2 text-[10px] font-bold ${
                        a.severity === 'HIGH'
                          ? 'bg-red-100 text-red-700'
                          : a.severity === 'MEDIUM'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-stone-100 text-stone-700'
                      }`}
                    >
                      {a.severity}
                    </span>
                    <span className="font-mono text-[11px] text-[#7E7469]">
                      Batch #{shortUuid(a.productId)}
                    </span>
                    {!a.isRead && (
                      <span className="rounded-full bg-[#6B734A] px-2 py-0.2 text-[10px] font-bold text-white">
                        NEW
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#7E7469] mt-0.5">{a.message}</p>
                  <p className="text-[11px] text-[#8A8177] mt-1.5 flex items-center gap-1">
                    <Clock size={12} />
                    <span>{new Date(a.createdAt).toLocaleString()}</span>
                    {a.resolvedAt && (
                      <span className="ml-2 text-[#4F7A38]">
                        • Resolved {new Date(a.resolvedAt).toLocaleDateString()}
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs font-semibold text-[#6B734A] shrink-0">
                <span className="hidden sm:inline">View Batch</span>
                <ArrowRight size={14} />
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
