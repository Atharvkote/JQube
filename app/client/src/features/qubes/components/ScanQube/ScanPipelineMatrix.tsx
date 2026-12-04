import React from 'react';
import { useNavigate } from 'react-router-dom';
import { SiVultr } from 'react-icons/si';
import { Check, Loader2, Bot } from 'lucide-react';
import { PIPELINE_STAGES, type ScanStage } from '../../types/scanQube.types';

interface ScanPipelineMatrixProps {
  currentStage: ScanStage;
  getStageState: (stageId: ScanStage) => 'pending' | 'completed' | 'active';
}

export function ScanPipelineMatrix({ getStageState }: ScanPipelineMatrixProps) {
  const navigate = useNavigate();

  return (
    <div className="lg:col-span-4 rounded-xl bg-[#0D1017] border border-white/[0.08] p-4 flex flex-col gap-3 shadow-xl">
      <div className="flex items-center justify-between pb-2 border-b border-white/[0.06]">
        <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-white">
          <SiVultr className="w-3.5 h-3.5 text-[#FF3B3B]" />
          <span>Scan Pipeline Matrix</span>
        </div>
        <span className="text-[10px] font-mono text-zinc-400">v1.0.0</span>
      </div>

      <div className="space-y-2 relative">
        <div className="absolute left-[19px] top-4 bottom-4 w-px bg-white/[0.07] z-0" />

        {PIPELINE_STAGES.map((step) => {
          const state = getStageState(step.id);
          const StepIcon = step.icon;

          return (
            <div
              key={step.id}
              className={`relative z-10 flex items-start gap-3 p-2.5 rounded-lg border transition-all ${
                state === 'active'
                  ? 'bg-[#FF3B3B]/10 border-[#FF3B3B]/35 shadow-[0_0_15px_rgba(255,59,59,0.15)]'
                  : state === 'completed'
                  ? 'bg-emerald-500/[0.04] border-emerald-500/20 text-zinc-300'
                  : 'bg-white/[0.01] border-transparent text-zinc-500'
              }`}
            >
              <div
                className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 border transition-all text-xs font-mono ${
                  state === 'completed'
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                    : state === 'active'
                    ? 'bg-[#FF3B3B]/20 border-[#FF3B3B] text-[#FF3B3B] shadow-[0_0_10px_rgba(255,59,59,0.3)]'
                    : 'bg-zinc-900 border-white/[0.08] text-zinc-500'
                }`}
              >
                {state === 'completed' ? (
                  <Check className="w-3.5 h-3.5" />
                ) : state === 'active' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <StepIcon className="w-3.5 h-3.5" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <h4
                    className={`text-xs font-bold font-sans truncate ${
                      state === 'active'
                        ? 'text-white'
                        : state === 'completed'
                        ? 'text-emerald-300'
                        : 'text-zinc-400'
                    }`}
                  >
                    {step.label}
                  </h4>
                  <span className="text-[9px] font-mono text-zinc-400 shrink-0 uppercase">
                    {step.engine}
                  </span>
                </div>
                <p className="text-[10px] text-zinc-400 leading-tight mt-0.5 truncate">
                  {step.sublabel}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* AI Remediation Quick Hook */}
      <div className="mt-2 p-3 rounded-lg bg-[#121620] border border-[#FF3B3B]/20 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bot className="w-4 h-4 text-[#FF3B3B] shrink-0" />
          <div>
            <p className="text-xs font-bold text-white">AI Remediation Core</p>
            <p className="text-[10px] text-zinc-400">Ready to patch vulnerabilities</p>
          </div>
        </div>
        <button
          onClick={() => navigate('/ai-remediation')}
          className="px-2.5 py-1 rounded-md text-[10px] font-mono font-bold bg-[#FF3B3B]/10 hover:bg-[#FF3B3B]/20 text-[#FF3B3B] border border-[#FF3B3B]/30 transition-all shrink-0"
        >
          Open Fix
        </button>
      </div>
    </div>
  );
}
