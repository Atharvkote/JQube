import React, { useState } from 'react';
import { X, ShieldAlert, AlertTriangle, Calendar, Check } from 'lucide-react';

interface PolicyExceptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  findingTitle: string;
  findingId: string;
  qubeId: string;
  onSubmit: (data: {
    qubeId: string;
    findingId: string;
    exceptionType: string;
    reason: string;
    justification: string;
    expiresAt?: string;
  }) => Promise<void>;
}

export const PolicyExceptionModal: React.FC<PolicyExceptionModalProps> = ({
  isOpen,
  onClose,
  findingTitle,
  findingId,
  qubeId,
  onSubmit,
}) => {
  const [exceptionType, setExceptionType] = useState<'FALSE_POSITIVE' | 'ACCEPTED_RISK' | 'MITIGATING_CONTROL'>('FALSE_POSITIVE');
  const [reason, setReason] = useState('');
  const [justification, setJustification] = useState('');
  const [expiryDays, setExpiryDays] = useState('30');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      setError('Please provide a mandatory business or technical reason for this exception.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      let expiresAt: string | undefined;
      if (expiryDays !== 'never') {
        const d = new Date();
        d.setDate(d.getDate() + parseInt(expiryDays, 10));
        expiresAt = d.toISOString();
      }

      await onSubmit({
        qubeId,
        findingId,
        exceptionType,
        reason: reason.trim(),
        justification: justification.trim(),
        expiresAt,
      });
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Failed to create policy exception');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-5 text-slate-200">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-amber-950/60 border border-amber-800/40 text-amber-400">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-100 text-base">Policy Exception & False Positive</h3>
              <p className="text-xs text-slate-400">Auditable governance override</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-200 p-1 rounded-lg hover:bg-slate-800 transition-all"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="text-xs bg-slate-950/60 p-3 rounded-lg border border-slate-800">
          <span className="text-slate-500 font-mono">Target Finding:</span>{' '}
          <span className="font-semibold text-slate-200">{findingTitle}</span>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-950/40 border border-rose-800/40 text-xs text-rose-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium text-slate-300 mb-1.5">Exception Classification</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { type: 'FALSE_POSITIVE', label: 'False Positive' },
                { type: 'ACCEPTED_RISK', label: 'Accepted Risk' },
                { type: 'MITIGATING_CONTROL', label: 'Mitigated' },
              ].map((opt) => (
                <button
                  type="button"
                  key={opt.type}
                  onClick={() => setExceptionType(opt.type as any)}
                  className={`py-2 px-3 rounded-lg border text-center font-medium transition-all ${
                    exceptionType === opt.type
                      ? 'bg-amber-950/60 border-amber-500/60 text-amber-300 font-bold'
                      : 'bg-slate-950/40 border-slate-800 text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-300 mb-1.5">
              Reason <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Input is pre-sanitized by upstream WAF reverse proxy"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-amber-500 transition-all"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-300 mb-1.5">Technical Justification</label>
            <textarea
              rows={3}
              placeholder="Detailed justification for security audit logs..."
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-amber-500 transition-all resize-none"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-300 mb-1.5 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              Exception Expiration Window
            </label>
            <select
              value={expiryDays}
              onChange={(e) => setExpiryDays(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-amber-500"
            >
              <option value="14">14 Days (Recommended for Temporary Triage)</option>
              <option value="30">30 Days (Standard Sprint Window)</option>
              <option value="90">90 Days (Quarterly Audit Review)</option>
              <option value="365">1 Year (Long-Term Accepted Risk)</option>
            </select>
            <p className="text-[11px] text-slate-500 mt-1">
              Expired exceptions automatically reopen the finding and re-engage the Evidence Gate.
            </p>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium transition-all"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold flex items-center gap-1.5 transition-all disabled:opacity-50"
            >
              {isSubmitting ? 'Recording...' : 'Authorize Policy Exception'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
