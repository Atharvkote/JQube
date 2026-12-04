import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Webhook, XCircle, FolderGit2, Code2, Copy, Maximize2 } from 'lucide-react';
import { toast } from 'sonner';
import { renderStatusBadge, renderEventTypeBadge, renderProviderBadge } from './WebhookIcons';
import type { EnrichedLog } from '../types/webhook.types';

interface WebhookDetailDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  selectedLog: EnrichedLog | null;
  isPayloadExpanded: boolean;
  setIsPayloadExpanded: (val: boolean) => void;
  copiedField: string | null;
  handleCopy: (text: string, fieldName: string) => void;
  onRetryWebhook?: (id: string) => void;
}

export function WebhookDetailDrawer({
  isOpen,
  onClose,
  selectedLog,
  isPayloadExpanded,
  setIsPayloadExpanded,
  copiedField,
  handleCopy,
  onRetryWebhook,
}: WebhookDetailDrawerProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && selectedLog && (
        <div className="fixed inset-0 z-50 overflow-hidden bg-black/70 backdrop-blur-sm flex justify-end">
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="drawer-title"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="w-full max-w-2xl bg-[#0D1017] border-l border-[#FF2D2D]/30 h-full overflow-y-auto p-6 space-y-6 shadow-2xl flex flex-col justify-between"
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-gradient-to-br from-[#E11D2E]/20 to-red-950/30 border border-[#E11D2E]/40 text-[#FF2D2D]">
                    <Webhook className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 id="drawer-title" className="text-base font-extrabold font-mono text-white">
                      EVENT DETAILS ({selectedLog.id})
                    </h2>
                    <div className="flex items-center gap-2 mt-1">
                      {renderProviderBadge(selectedLog.provider)}
                      {renderEventTypeBadge(selectedLog.eventType)}
                    </div>
                  </div>
                </div>
                <button
                  onClick={onClose}
                  aria-label="Close webhook details drawer"
                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  <XCircle className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-[#12161D] border border-white/10 text-xs font-mono">
                <div>
                  <span className="text-[10px] text-slate-500 uppercase block">Repository</span>
                  <span className="font-bold text-white flex items-center gap-1 mt-0.5">
                    <FolderGit2 className="w-3.5 h-3.5 text-[#FF2D2D]" />
                    {selectedLog.repository}
                  </span>
                </div>

                <div>
                  <span className="text-[10px] text-slate-500 uppercase block">Timestamp</span>
                  <span className="font-semibold text-slate-200 mt-0.5 block">{selectedLog.receivedAt}</span>
                </div>

                <div>
                  <span className="text-[10px] text-slate-500 uppercase block">Status</span>
                  <div className="mt-0.5">{renderStatusBadge(selectedLog.status)}</div>
                </div>

                <div>
                  <span className="text-[10px] text-slate-500 uppercase block">Branch</span>
                  <span className="font-semibold text-slate-200 mt-0.5 block">{selectedLog.branch}</span>
                </div>

                <div>
                  <span className="text-[10px] text-slate-500 uppercase block">Commit</span>
                  <span className="font-mono text-slate-300 mt-0.5 block">{selectedLog.commitHash}</span>
                </div>

                <div>
                  <span className="text-[10px] text-slate-500 uppercase block">Duration</span>
                  <span className="font-semibold text-slate-200 mt-0.5 block">{selectedLog.durationMs}ms</span>
                </div>

                <div>
                  <span className="text-[10px] text-slate-500 uppercase block">Author</span>
                  <span className="font-semibold text-slate-200 mt-0.5 block">{selectedLog.author}</span>
                </div>

                <div>
                  <span className="text-[10px] text-slate-500 uppercase block">IP Address</span>
                  <span className="font-mono text-slate-300 mt-0.5 block">{selectedLog.ipAddress}</span>
                </div>

                <div>
                  <span className="text-[10px] text-slate-500 uppercase block">Signature HMAC</span>
                  <span
                    className={`text-[10px] font-bold mt-0.5 block ${
                      selectedLog.signatureVerified ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {selectedLog.signatureVerified ? '✓ VERIFIED' : '✗ FAILED'}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold font-mono text-slate-300 uppercase tracking-wider flex items-center gap-2">
                    <Code2 className="w-4 h-4 text-[#FF2D2D]" /> PAYLOAD BODY
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleCopy(selectedLog.payload, 'Payload JSON')}
                      className="px-2.5 py-1 text-[11px] font-mono bg-white/5 hover:bg-white/10 text-slate-300 rounded border border-white/10 transition-all flex items-center gap-1.5"
                    >
                      <Copy className="w-3 h-3 text-[#FF2D2D]" />
                      {copiedField === 'Payload JSON' ? 'Copied!' : 'Copy JSON'}
                    </button>
                    <button
                      onClick={() => setIsPayloadExpanded(!isPayloadExpanded)}
                      className="px-2.5 py-1 text-[11px] font-mono bg-white/5 hover:bg-white/10 text-slate-300 rounded border border-white/10 transition-all flex items-center gap-1.5"
                    >
                      <Maximize2 className="w-3 h-3" />
                      {isPayloadExpanded ? 'Collapse' : 'Expand'}
                    </button>
                  </div>
                </div>

                <div className="relative group">
                  <pre
                    className={`p-4 rounded-xl bg-[#080B10] border border-white/10 text-xs font-mono text-emerald-400 overflow-x-auto ${
                      isPayloadExpanded ? 'max-h-[600px]' : 'max-h-[320px]'
                    }`}
                  >
                    <code>{selectedLog.payload}</code>
                  </pre>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-white/10 flex items-center justify-between font-mono text-xs">
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-bold"
              >
                Close
              </button>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => onRetryWebhook ? onRetryWebhook(selectedLog.id) : toast.success(`Retrying webhook ${selectedLog.id}...`)}
                  className="px-4 py-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/30 hover:bg-amber-500/20 font-bold"
                >
                  Retry Event
                </button>
                <a
                  href={`https://github.com/jq-enterprise/${selectedLog.repository}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2 rounded-xl bg-[#E11D2E] text-white hover:bg-[#FF2D2D] font-bold shadow-[0_0_15px_rgba(225,29,46,0.3)]"
                >
                  Open Repository
                </a>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
