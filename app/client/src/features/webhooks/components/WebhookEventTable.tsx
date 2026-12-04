import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Webhook,
  FolderGit2,
  GitBranch,
  GitCommit,
  Eye,
  MoreVertical,
  Maximize2,
  Copy,
  RotateCcw,
  ExternalLink,
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import { renderStatusBadge, renderEventTypeBadge, renderProviderBadge } from './WebhookIcons';
import type { EnrichedLog } from '../types/webhook.types';

interface WebhookEventTableProps {
  logs: EnrichedLog[];
  failedLogs: EnrichedLog[];
  activeTab: 'all' | 'failed' | 'insights';
  highlightedRowId: string | null;
  openDropdownId: string | null;
  setOpenDropdownId: (id: string | null) => void;
  handleOpenDrawer: (log: EnrichedLog) => void;
  handleCopy: (text: string, fieldName: string) => void;
  onClearFilters: () => void;
  onRetryWebhook?: (id: string) => void;
}

export function WebhookEventTable({
  logs,
  failedLogs,
  activeTab,
  highlightedRowId,
  openDropdownId,
  setOpenDropdownId,
  handleOpenDrawer,
  handleCopy,
  onClearFilters,
  onRetryWebhook,
}: WebhookEventTableProps) {
  return (
    <div className="space-y-6">
      {/* SECURITY INSIGHTS TAB VIEW */}
      {activeTab === 'insights' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl bg-[#12161D] border border-emerald-500/30 shadow-lg">
            <div className="flex items-center gap-2 text-emerald-400 mb-2">
              <CheckCircle2 className="w-5 h-5" />
              <h4 className="text-xs font-mono font-bold uppercase">Signatures Verified</h4>
            </div>
            <p className="text-xs text-slate-300">
              100% of active GitHub HMAC signatures matched secrets configured in your vault.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[#12161D] border border-emerald-500/30 shadow-lg">
            <div className="flex items-center gap-2 text-emerald-400 mb-2">
              <ShieldCheck className="w-5 h-5" />
              <h4 className="text-xs font-mono font-bold uppercase">High Delivery Rate</h4>
            </div>
            <p className="text-xs text-slate-300">
              98.7% events processed without retry or timeout over the last 24-hour cycle.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[#12161D] border border-amber-500/30 shadow-lg">
            <div className="flex items-center gap-2 text-amber-400 mb-2">
              <AlertTriangle className="w-5 h-5" />
              <h4 className="text-xs font-mono font-bold uppercase">Activity Spike</h4>
            </div>
            <p className="text-xs text-slate-300">
              3 repositories generated +42% higher event volume during current sprint deployment window.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[#12161D] border border-blue-500/30 shadow-lg">
            <div className="flex items-center gap-2 text-blue-400 mb-2">
              <Zap className="w-5 h-5" />
              <h4 className="text-xs font-mono font-bold uppercase">Fast Response</h4>
            </div>
            <p className="text-xs text-slate-300">
              Mean execution latency is 184ms, comfortably below the 500ms security SLA threshold.
            </p>
          </div>
        </div>
      )}

      {/* LIVE EVENT STREAM & TABLE */}
      {activeTab !== 'insights' && (
        <div className="p-5 rounded-2xl bg-[#12161D] border border-white/[0.07] shadow-2xl relative overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-4 mb-4">
            <div className="flex items-center gap-3">
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500" />
              </span>
              <div>
                <h2 className="text-sm font-extrabold font-mono text-white uppercase tracking-wider flex items-center gap-2">
                  LIVE EVENT STREAM
                </h2>
                <span className="text-[11px] text-slate-400 font-mono">
                  12 events received in last minute
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
              <span>Showing {logs.length} events</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            {logs.length === 0 ? (
              <div className="py-16 text-center space-y-4">
                <div className="w-16 h-16 rounded-full bg-slate-900 border border-white/10 flex items-center justify-center mx-auto text-slate-500">
                  <Webhook className="w-8 h-8 text-slate-400" />
                </div>
                <div className="max-w-sm mx-auto space-y-1">
                  <h3 className="text-sm font-bold text-white font-mono">No webhook events found</h3>
                  <p className="text-xs text-slate-400">
                    Connect GitHub or GitLab to start receiving real-time security events.
                  </p>
                </div>
                <button
                  onClick={onClearFilters}
                  className="px-4 py-2 bg-[#E11D2E] text-white text-xs font-mono font-bold rounded-xl hover:bg-[#FF2D2D] transition-all"
                >
                  Configure Webhooks
                </button>
              </div>
            ) : (
              <table className="w-full text-left text-xs font-mono border-collapse">
                <thead>
                  <tr className="border-b border-white/10 text-slate-400 uppercase tracking-wider text-[10px]">
                    <th scope="col" className="pb-3 pr-3 font-bold">Time</th>
                    <th scope="col" className="pb-3 px-3 font-bold">Provider</th>
                    <th scope="col" className="pb-3 px-3 font-bold">Event</th>
                    <th scope="col" className="pb-3 px-3 font-bold">Repository</th>
                    <th scope="col" className="pb-3 px-3 font-bold">Branch / Commit</th>
                    <th scope="col" className="pb-3 px-3 font-bold">Status</th>
                    <th scope="col" className="pb-3 px-3 font-bold">Duration</th>
                    <th scope="col" className="pb-3 pl-3 text-right font-bold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  <AnimatePresence>
                    {logs.map((log) => {
                      const isHighlighted = highlightedRowId === log.id;
                      return (
                        <motion.tr
                          key={log.id}
                          initial={{ opacity: 0, y: -8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0 }}
                          className={`group transition-colors ${
                            isHighlighted
                              ? 'bg-gradient-to-r from-red-950/40 via-red-900/20 to-transparent'
                              : 'hover:bg-white/[0.03]'
                          }`}
                        >
                          <td className="py-3.5 pr-3 text-slate-400 font-mono text-[11px]">
                            {log.receivedAt}
                          </td>

                          <td className="py-3.5 px-3">{renderProviderBadge(log.provider)}</td>

                          <td className="py-3.5 px-3">{renderEventTypeBadge(log.eventType)}</td>

                          <td className="py-3.5 px-3">
                            <div className="flex items-center gap-1.5 text-white font-semibold">
                              <FolderGit2 className="w-3.5 h-3.5 text-[#FF2D2D] shrink-0" />
                              <span className="truncate max-w-[140px]">{log.repository}</span>
                            </div>
                          </td>

                          <td className="py-3.5 px-3 text-slate-400">
                            <div className="flex items-center gap-2">
                              <span className="flex items-center gap-1 text-[11px] text-slate-300">
                                <GitBranch className="w-3 h-3 text-slate-500" />
                                {log.branch}
                              </span>
                              <span className="text-slate-600">|</span>
                              <span className="flex items-center gap-1 text-[10px] font-mono text-slate-400 bg-white/5 px-1.5 py-0.5 rounded border border-white/5">
                                <GitCommit className="w-3 h-3 text-slate-500" />
                                {log.commitHash}
                              </span>
                            </div>
                          </td>

                          <td className="py-3.5 px-3">{renderStatusBadge(log.status)}</td>

                          <td className="py-3.5 px-3 text-slate-400 font-mono text-[11px]">
                            {log.durationMs}ms
                          </td>

                          <td className="py-3.5 pl-3 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => handleOpenDrawer(log)}
                                className="px-2.5 py-1 rounded-lg text-xs font-mono font-semibold bg-[#0B0E14] text-slate-300 border border-[#FF2D2D]/30 hover:border-[#FF2D2D] hover:text-white hover:shadow-[0_0_12px_rgba(255,45,45,0.25)] transition-all flex items-center gap-1.5"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#FF2D2D]" />
                                Payload
                              </button>

                              <div className="relative">
                                <button
                                  onClick={() => setOpenDropdownId(openDropdownId === log.id ? null : log.id)}
                                  aria-label={`More actions for webhook ${log.id}`}
                                  aria-expanded={openDropdownId === log.id}
                                  className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer"
                                >
                                  <MoreVertical className="w-4 h-4" />
                                </button>

                                {openDropdownId === log.id && (
                                  <div className="absolute right-0 top-full mt-1 w-44 bg-[#0D1017] border border-white/10 rounded-xl shadow-2xl z-40 p-1 font-mono text-xs text-left">
                                    <button
                                      onClick={() => handleOpenDrawer(log)}
                                      className="w-full px-3 py-1.5 rounded-lg hover:bg-white/5 text-slate-200 flex items-center gap-2"
                                    >
                                      <Maximize2 className="w-3.5 h-3.5 text-slate-400" />
                                      View Details
                                    </button>
                                    <button
                                      onClick={() => {
                                        handleCopy(log.commitHash, 'Commit Hash');
                                        setOpenDropdownId(null);
                                      }}
                                      className="w-full px-3 py-1.5 rounded-lg hover:bg-white/5 text-slate-200 flex items-center gap-2"
                                    >
                                      <Copy className="w-3.5 h-3.5 text-slate-400" />
                                      Copy Commit
                                    </button>
                                    <button
                                      onClick={() => {
                                        if (onRetryWebhook) {
                                          onRetryWebhook(log.id);
                                        } else {
                                          toast.info(`Resending webhook payload for ${log.id}...`);
                                        }
                                        setOpenDropdownId(null);
                                      }}
                                      className="w-full px-3 py-1.5 rounded-lg hover:bg-white/5 text-slate-200 flex items-center gap-2"
                                    >
                                      <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                                      Retry Delivery
                                    </button>
                                    <a
                                      href={`https://github.com/jq-enterprise/${log.repository}`}
                                      target="_blank"
                                      rel="noreferrer"
                                      onClick={() => setOpenDropdownId(null)}
                                      className="w-full px-3 py-1.5 rounded-lg hover:bg-white/5 text-slate-200 flex items-center gap-2"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5 text-blue-400" />
                                      Open Repo
                                    </a>
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                        </motion.tr>
                      );
                    })}
                  </AnimatePresence>
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* FAILED WEBHOOK ERROR MONITORING PANEL */}
      {failedLogs.length > 0 && (
        <div className="p-5 rounded-2xl bg-[#171113] border border-red-500/30 shadow-2xl space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 text-red-400">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="text-xs font-mono font-extrabold uppercase tracking-wider">
                FAILED WEBHOOK DELIVERIES MONITORING ({failedLogs.length})
              </h3>
            </div>
            <span className="text-[10px] font-mono text-slate-400">Requires SOC Attention</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {failedLogs.map((fail) => (
              <div
                key={fail.id}
                className="p-3.5 rounded-xl bg-[#0F0B0C] border border-red-500/20 flex items-center justify-between text-xs font-mono"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white">{fail.repository}</span>
                    <span className="text-[10px] text-red-400 bg-red-500/10 px-1.5 py-0.5 rounded border border-red-500/20">
                      {fail.eventType}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">{fail.errorReason}</p>
                  <span className="text-[10px] text-slate-500 block mt-0.5">Time: {fail.receivedAt}</span>
                </div>
                <button
                  onClick={() => {
                    if (onRetryWebhook) {
                      onRetryWebhook(fail.id);
                    } else {
                      toast.success(`Retry triggered for ${fail.id}`);
                    }
                  }}
                  className="px-3 py-1 bg-red-950/80 text-red-200 hover:bg-red-900 border border-red-700/50 rounded-lg text-xs font-bold transition-all shrink-0 ml-3"
                >
                  Investigate
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
