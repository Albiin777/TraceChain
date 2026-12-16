import React, { useState } from 'react';
import type { PortalTransaction } from '../types';
import { formatEventTypeLabel, shortUuid } from '../utils/formatters';
import { X, CheckCircle2, Clock, AlertTriangle, Blocks, Hash, Cpu, Copy, Check } from 'lucide-react';

interface BlockchainExplorerModalProps {
  transaction: PortalTransaction;
  onClose: () => void;
}

export const BlockchainExplorerModal: React.FC<BlockchainExplorerModalProps> = ({
  transaction,
  onClose,
}) => {
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const copyToClipboard = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const getStatusBadge = () => {
    switch (transaction.status) {
      case 'CONFIRMED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#1B1713] bg-[#A9D1AB] rounded-md">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#3E2B22]" />
            Confirmed on-chain ({transaction.confirmations} blocks deep)
          </span>
        );
      case 'PENDING':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#3E2B22] bg-[#EADDD0] rounded-md">
            <Clock className="w-3.5 h-3.5 text-[#3E2B22]" />
            Pending consensus...
          </span>
        );
      case 'FAILED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#F6F2EA] bg-[#3E2B22] rounded-md">
            <AlertTriangle className="w-3.5 h-3.5 text-[#F6F2EA]" />
            Reverted / Transaction Failed
          </span>
        );
    }
  };

  const txIdDisplay = transaction.txId || transaction.transactionId;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1713]/60 backdrop-blur-xs p-4">
      <div className="bg-[#FFFFFF] rounded-xl shadow-2xl border border-[#DDD4C8] max-w-2xl w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EADDD0] bg-[#F6F2EA]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-[#EADDD0] text-[#3E2B22] rounded-lg">
              <Blocks className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#1B1713]">TraceChain Ledger Explorer</h3>
              <p className="text-xs text-[#837A72]">Hyperledger Fabric Immutable Event Proof</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[#837A72] hover:text-[#1B1713] hover:bg-[#EADDD0] rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto bg-[#FFFFFF]">
          {/* Status Bar */}
          <div className="flex items-center justify-between p-3.5 bg-[#F6F2EA] border border-[#DDD4C8] rounded-lg">
            <div className="text-xs text-[#837A72]">
              <span className="font-semibold text-[#1B1713]">Lifecycle Action:</span>{' '}
              <span className="font-mono text-[#747E67] font-medium capitalize">
                {formatEventTypeLabel(transaction.eventType)}
              </span>
            </div>
            <div>{getStatusBadge()}</div>
          </div>

          <div className="space-y-3 text-xs">
            {/* TX ID */}
            <div className="p-3 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg">
              <div className="text-[#837A72] text-[11px] font-medium mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1">
                  <Hash className="w-3.5 h-3.5 text-[#837A72]" /> Transaction Hash
                </span>
                <button
                  onClick={() => copyToClipboard(txIdDisplay, 'tx')}
                  className="text-[#747E67] hover:text-[#3E2B22] flex items-center gap-1 transition-colors font-medium"
                >
                  {copiedField === 'tx' ? (
                    <Check className="w-3.5 h-3.5 text-[#747E67]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedField === 'tx' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="font-mono text-[#1B1713] break-all bg-[#F6F2EA] p-2 rounded border border-[#EADDD0] select-all">
                {txIdDisplay}
              </div>
            </div>

            {/* Block & Gas Row */}
            <div className="bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#EADDD0]">
              <div className="p-3.5">
                <div className="text-[#837A72] text-[11px] font-medium mb-1">Block Number</div>
                <div className="font-mono font-semibold text-[#1B1713] text-sm">
                  {transaction.blockNumber > 0 ? `#${transaction.blockNumber}` : 'Pending'}
                </div>
              </div>

              <div className="p-3.5">
                <div className="text-[#837A72] text-[11px] font-medium mb-1">Compute Units</div>
                <div className="font-mono font-semibold text-[#1B1713] text-sm flex items-center gap-1">
                  <Cpu className="w-3.5 h-3.5 text-[#837A72]" />
                  {transaction.gasUsed.toLocaleString()} units
                </div>
              </div>

              <div className="p-3.5">
                <div className="text-[#837A72] text-[11px] font-medium mb-1">Recorded At</div>
                <div className="font-mono text-[#1B1713] text-xs">
                  {new Date(transaction.recordedAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </div>
              </div>
            </div>

            {/* Addresses */}
            <div className="space-y-2 border border-[#DDD4C8] rounded-lg p-3 bg-[#FFFFFF]">
              <div className="flex flex-col md:flex-row md:items-center justify-between py-1 border-b border-[#EADDD0] gap-1">
                <span className="text-[#837A72]">Chaincode / Channel</span>
                <span className="font-mono text-[#3E2B22] break-all text-[11px]">
                  {transaction.contractAddress} (Hyperledger Fabric)
                </span>
              </div>
              <div className="flex flex-col md:flex-row md:items-center justify-between py-1 border-b border-[#EADDD0] gap-1">
                <span className="text-[#837A72]">Sender Identity (Signer)</span>
                <span className="font-mono text-[#3E2B22] break-all text-[11px]">
                  {transaction.fromAddress}
                </span>
              </div>
              <div className="flex flex-col md:flex-row md:items-center justify-between py-1 gap-1">
                <span className="text-[#837A72]">Linked Product ID</span>
                <span className="font-mono font-semibold text-[#747E67]" title={transaction.productId}>
                  {shortUuid(transaction.productId)}
                </span>
              </div>
            </div>

            {/* Block Hash */}
            {transaction.status === 'CONFIRMED' && transaction.blockHash && (
              <div className="p-3 bg-[#FFFFFF] border border-[#DDD4C8] rounded-lg">
                <div className="text-[#837A72] text-[11px] font-medium mb-1">
                  Parent Block Header Hash
                </div>
                <div className="font-mono text-[#3E2B22] text-[11px] break-all bg-[#F6F2EA] p-2 rounded border border-[#EADDD0]">
                  {transaction.blockHash}
                </div>
              </div>
            )}

            {/* State Payload Summary */}
            <div className="p-3 bg-[#F6F2EA] border border-[#DDD4C8] rounded-lg">
              <div className="text-[#1B1713] font-semibold mb-1">Committed Event Payload</div>
              <div className="text-[#3E2B22] leading-relaxed text-xs">
                {transaction.payloadSummary}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-3.5 bg-[#F6F2EA] border-t border-[#EADDD0]">
          <span className="text-xs text-[#837A72]">Hyperledger Fabric Ledger Node</span>
          <button
            onClick={onClose}
            className="py-1.5 px-4 text-xs font-medium text-[#1B1713] bg-[#FFFFFF] border border-[#DDD4C8] hover:bg-[#EADDD0] rounded-lg transition-colors"
          >
            Close Explorer
          </button>
        </div>
      </div>
    </div>
  );
};
