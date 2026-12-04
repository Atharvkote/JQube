import React from 'react';
import { ShieldCheck, AlertCircle, CheckCircle2, XCircle, Code2, Lock, Key, Copy, Check, ShieldAlert } from 'lucide-react';

interface CheckItem {
  name: string;
  status: string;
  message?: string;
  durationMs?: number;
  tool?: string;
}

interface FindingVerificationDetailsProps {
  findingTitle: string;
  ruleId: string;
  severity: string;
  cwe?: string;
  filePath: string;
  lineStart?: number;
  rootCauseCategory?: string;
  rootCauseStrategy?: string;
  rootCauseDetails?: string;
  rootCauseVerified?: boolean;
  checks: CheckItem[];
  baseCommitSha: string;
  patchHash: string;
  evidenceChecksum?: string;
  policyDecision: string;
  decisionReason?: string;
  onOpenExceptionModal?: () => void;
}

export const FindingVerificationDetails: React.FC<FindingVerificationDetailsProps> = ({
  findingTitle,
  ruleId,
  severity,
  cwe,
  filePath,
  lineStart,
  rootCauseCategory = 'Security Finding',
  rootCauseStrategy = 'AST Remediation',
  rootCauseDetails = 'AST transformation applied to eliminate vulnerable code pattern without functional regression.',
  rootCauseVerified = true,
  checks,
  baseCommitSha,
  patchHash,
  evidenceChecksum,
  policyDecision,
  decisionReason,
  onOpenExceptionModal,
}) => {
  const [copiedField, setCopiedField] = React.useState<string | null>(null);

  const handleCopy = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  return (
    <div className="bg-[#0D1117] border border-zinc-800 rounded-2xl p-6 shadow-xl space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-zinc-800 pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded text-xs font-mono font-bold bg-rose-950/60 text-rose-400 border border-rose-800/40">
              {severity}
            </span>
            {cwe && (
              <span className="px-2.5 py-0.5 rounded text-xs font-mono bg-zinc-800 text-zinc-300 border border-zinc-700">
                {cwe}
              </span>
            )}
            <span className="text-xs font-mono text-zinc-300 font-semibold">{ruleId}</span>
          </div>
          <h3 className="text-lg font-bold text-white">{findingTitle}</h3>
          <div className="text-xs font-mono text-zinc-400 flex items-center gap-2">
            <span>{filePath}</span>
            {lineStart && <span>:L{lineStart}</span>}
          </div>
        </div>

        {onOpenExceptionModal && (
          <button
            onClick={onOpenExceptionModal}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 transition-all self-start cursor-pointer"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
            Mark False Positive / Accept Risk
          </button>
        )}
      </div>

      {/* Root Cause Verification Card */}
      <div className="bg-[#161B22] border border-zinc-800 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Code2 className="w-4 h-4 text-[#FF3B3B]" />
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-300">
              Root-Cause Security Verification
            </span>
          </div>
          <span
            className={`px-2.5 py-0.5 rounded text-xs font-mono font-semibold ${
              rootCauseVerified
                ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-800/40'
                : 'bg-rose-950/60 text-rose-400 border border-rose-800/40'
            }`}
          >
            {rootCauseVerified ? 'ROOT CAUSE RESOLVED' : 'ROOT CAUSE FAILS VERIFICATION'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div>
            <span className="text-zinc-500 font-mono">Category:</span>{' '}
            <span className="text-zinc-200 font-semibold">{rootCauseCategory}</span>
          </div>
          <div>
            <span className="text-zinc-500 font-mono">Enforced Strategy:</span>{' '}
            <span className="text-zinc-200 font-semibold">{rootCauseStrategy}</span>
          </div>
        </div>

        <div className="text-xs text-zinc-300 bg-[#0D1117] p-3 rounded-lg border border-zinc-800 leading-relaxed font-mono">
          {rootCauseDetails}
        </div>
      </div>

      {/* Verification Checks Grid */}
      <div className="space-y-3">
        <div className="text-xs font-mono uppercase tracking-wider text-zinc-400 font-bold flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#FF3B3B]" />
          Evidence Gate Verification Suite
        </div>

        <div className="space-y-2">
          {checks.map((c, i) => {
            const passed = c.status === 'PASSED';
            return (
              <div
                key={i}
                className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[#161B22] border border-zinc-800 text-xs"
              >
                <div className="flex items-start gap-2.5">
                  {passed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-400 mt-0.5 shrink-0" />
                  )}
                  <div>
                    <div className="font-semibold text-zinc-200">{c.name}</div>
                    <div className="text-zinc-400 mt-0.5">{c.message || 'Verification check recorded.'}</div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {c.durationMs !== undefined && (
                    <span className="text-zinc-500 font-mono">{c.durationMs}ms</span>
                  )}
                  <span
                    className={`font-mono font-bold px-2 py-0.5 rounded ${
                      passed
                        ? 'bg-emerald-950/40 text-emerald-400 border border-emerald-800/30'
                        : 'bg-rose-950/40 text-rose-400 border border-rose-800/30'
                    }`}
                  >
                    {c.status}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Cryptographic Proof & Provenance Seal */}
      <div className="bg-[#161B22] border border-zinc-800 rounded-xl p-4 space-y-3 font-mono text-xs">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
          <div className="flex items-center gap-2 text-zinc-300 font-bold">
            <Lock className="w-3.5 h-3.5 text-[#FF3B3B]" />
            CRYPTOGRAPHIC PROOF &amp; REPRODUCIBILITY SEAL
          </div>
          <span className="text-zinc-500 text-[10px]">SHA-256 HMAC</span>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-4">
            <span className="text-zinc-500">Base Commit:</span>
            <div className="flex items-center gap-1.5 text-zinc-300">
              <span className="text-[11px] truncate max-w-[200px]">{baseCommitSha}</span>
              <button
                onClick={() => handleCopy(baseCommitSha, 'commit')}
                className="text-zinc-500 hover:text-zinc-300 cursor-pointer"
              >
                {copiedField === 'commit' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4">
            <span className="text-zinc-500">Patch Hash:</span>
            <div className="flex items-center gap-1.5 text-zinc-300">
              <span className="text-[11px] truncate max-w-[200px]">{patchHash}</span>
              <button
                onClick={() => handleCopy(patchHash, 'patch')}
                className="text-zinc-500 hover:text-zinc-300 cursor-pointer"
              >
                {copiedField === 'patch' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>
          </div>

          {evidenceChecksum && (
            <div className="flex items-center justify-between gap-4">
              <span className="text-zinc-500">Evidence Checksum:</span>
              <div className="flex items-center gap-1.5 text-emerald-400 font-semibold">
                <span className="text-[11px] truncate max-w-[200px]">{evidenceChecksum}</span>
                <button
                  onClick={() => handleCopy(evidenceChecksum, 'checksum')}
                  className="text-zinc-500 hover:text-zinc-300 cursor-pointer"
                >
                  {copiedField === 'checksum' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Decision Summary */}
      {decisionReason && (
        <div className="p-3 rounded-xl bg-[#161B22] border border-zinc-800 text-xs flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-[#FF3B3B] mt-0.5 shrink-0" />
          <div>
            <span className="font-semibold text-zinc-200">Gate Policy Decision: {policyDecision}</span>
            <p className="text-zinc-400 mt-0.5">{decisionReason}</p>
          </div>
        </div>
      )}
    </div>
  );
};
