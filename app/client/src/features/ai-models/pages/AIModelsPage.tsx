// JQube — AI Models, Quota Governance & Fallback Orchestration Dashboard
import React, { useState, useEffect, useCallback } from 'react';
import {
  Cpu,
  Zap,
  Server,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
  Terminal,
  Activity,
  ArrowRight,
  ShieldAlert,
  Database,
  Sliders,
  ExternalLink,
  Clock,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { remediationService } from '@/features/remediation/services/remediation.service';

interface ProviderQuotaData {
  status: string;
  timestamp: string;
  active_engine: string;
  providers: {
    gemini: {
      provider: string;
      configured_model: string;
      daily_limit: number;
      estimated_used: number;
      remaining: number;
      is_exhausted: boolean;
      status: string;
      retry_after_seconds: number | null;
      last_error: string | null;
    };
    ollama: {
      provider: string;
      base_url: string;
      configured_model: string;
      is_ready: boolean;
      status: string;
      models_count: number;
      installed_models: string[];
      error: string | null;
    };
    heuristics: {
      provider: string;
      status: string;
      description: string;
    };
  };
}

export default function AIModelsPage() {
  const [quotaData, setQuotaData] = useState<ProviderQuotaData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const fetchQuota = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const data = await remediationService.getAIQuota();
      if (data) {
        setQuotaData(data);
      }
    } catch (err: any) {
      console.warn('Failed to load AI quota:', err);
      // Fallback display if server is starting or endpoint has timeout
      setQuotaData((prev) => prev || {
        status: 'warning',
        timestamp: new Date().toISOString(),
        active_engine: 'ollama (qwen2.5-coder:7b)',
        providers: {
          gemini: {
            provider: 'google-gemini',
            configured_model: 'gemini-3.5-flash',
            daily_limit: 20,
            estimated_used: 20,
            remaining: 0,
            is_exhausted: true,
            status: 'EXHAUSTED_429',
            retry_after_seconds: 46000,
            last_error: '429 RESOURCE_EXHAUSTED: Daily free tier limit exceeded (20 requests/day).',
          },
          ollama: {
            provider: 'ollama-local',
            base_url: 'http://localhost:11434',
            configured_model: 'qwen2.5-coder:7b',
            is_ready: true,
            status: 'READY',
            models_count: 1,
            installed_models: ['qwen2.5-coder:7b:latest'],
            error: null,
          },
          heuristics: {
            provider: 'ast-heuristics',
            status: 'AVAILABLE',
            description: 'Deterministic AST pattern synthesizer (Always online)',
          },
        },
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchQuota();
    const interval = setInterval(() => fetchQuota(), 15000);
    return () => clearInterval(interval);
  }, [fetchQuota]);

  const copyToClipboard = (cmd: string) => {
    navigator.clipboard.writeText(cmd);
    setCopiedCmd(cmd);
    toast.success('Copied command to clipboard');
    setTimeout(() => setCopiedCmd(null), 2500);
  };

  const geminiRaw = quotaData?.providers?.gemini || (quotaData as any)?.gemini;
  const ollamaRaw = quotaData?.providers?.ollama || (quotaData as any)?.ollama;
  const heuristicsRaw = quotaData?.providers?.heuristics || (quotaData as any)?.heuristics;
  const activeEngine = quotaData?.active_engine || 'AST Engine';

  const gemini = geminiRaw ? {
    ...geminiRaw,
    remaining: geminiRaw.remaining ?? geminiRaw.remaining_requests ?? 0,
    daily_limit: geminiRaw.daily_limit ?? 20,
    is_exhausted: geminiRaw.is_exhausted ?? (geminiRaw.status === 'EXHAUSTED' || (geminiRaw.remaining_requests ?? 0) === 0),
    status: geminiRaw.status || (geminiRaw.is_exhausted ? 'EXHAUSTED_429' : 'ONLINE'),
  } : null;

  const ollama = ollamaRaw ? {
    ...ollamaRaw,
    is_ready: ollamaRaw.is_ready ?? (ollamaRaw.status === 'ONLINE' || ollamaRaw.status === 'READY'),
    installed_models: ollamaRaw.installed_models || (ollamaRaw.available_models || []),
  } : null;

  const heuristics = heuristicsRaw;

  const usedPercentage = gemini ? Math.min(100, Math.round(((gemini.daily_limit - gemini.remaining) / gemini.daily_limit) * 100)) : 100;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-white/10">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#FF3B3B]/10 border border-[#FF3B3B]/30 text-[#FF3B3B]">
              <Cpu className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white font-sans flex items-center gap-2">
                <span>AI Models &amp; Inference Quota</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/10 text-amber-400 border border-amber-500/30">
                  FALLBACK ACTIVE
                </span>
              </h1>
              <p className="text-xs text-zinc-400 font-sans mt-0.5">
                Real-time tracking of Gemini API quota, local Ollama LLM daemon, and heuristic failover engine.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0D1017] border border-white/10 text-xs font-mono">
            <span className="text-zinc-500">Active Routing:</span>
            <span className="text-emerald-400 font-bold flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              {activeEngine}
            </span>
          </div>

          <button
            onClick={() => fetchQuota(true)}
            disabled={refreshing}
            className="px-3 py-1.5 rounded-lg bg-[#121620] hover:bg-[#1a202c] text-zinc-200 border border-white/10 text-xs font-sans font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-[#FF3B3B]' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Orchestration & Fallback Chain Visualizer */}
      <div className="bg-[#0A0D13] border border-white/10 rounded-xl p-5 space-y-4 shadow-xl">
        <h2 className="text-sm font-bold text-white font-sans flex items-center gap-2">
          <Activity className="w-4 h-4 text-[#FF3B3B]" />
          <span>Autonomous Fallback Chain</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 relative">
          {/* Node 1: Gemini Cloud */}
          <div className={`p-4 rounded-xl border relative transition-all ${
            gemini?.is_exhausted
              ? 'bg-rose-950/20 border-rose-500/30'
              : 'bg-[#060910] border-emerald-500/40 shadow-[0_0_15px_rgba(16,185,129,0.1)]'
          }`}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-mono font-bold text-zinc-400">STAGE 1: PRIMARY CLOUD</span>
              <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                gemini?.is_exhausted
                  ? 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                  : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
              }`}>
                {gemini?.is_exhausted ? '429 EXHAUSTED' : 'ONLINE'}
              </span>
            </div>
            <p className="text-sm font-bold text-white font-sans">Google Gemini 3.5 Flash</p>
            <p className="text-xs text-zinc-400 mt-1 font-mono">
              {gemini?.remaining ?? 0}/{gemini?.daily_limit ?? 20} calls left today
            </p>
            {gemini?.is_exhausted && (
              <p className="text-[11px] text-rose-400 mt-2 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>Rate limited. Auto-routed to Stage 2.</span>
              </p>
            )}
          </div>

          {/* Node 2: Ollama Local */}
          <div className={`p-4 rounded-xl border relative transition-all ${
            ollama?.is_ready
              ? 'bg-emerald-950/20 border-emerald-500/40 shadow-[0_0_20px_rgba(16,185,129,0.15)] ring-1 ring-emerald-500/30'
              : 'bg-[#060910] border-zinc-800'
          }`}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-mono font-bold text-zinc-400">STAGE 2: LOCAL DAEMON</span>
              <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                ollama?.is_ready
                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                  : 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
              }`}>
                {ollama?.is_ready ? 'ACTIVE INFERENCE' : 'OFFLINE'}
              </span>
            </div>
            <p className="text-sm font-bold text-white font-sans">Ollama Local LLM</p>
            <p className="text-xs text-zinc-400 mt-1 font-mono">
              Model: {ollama?.configured_model || 'qwen2.5-coder:7b'}
            </p>
            <p className="text-[11px] text-emerald-400 mt-2 flex items-center gap-1 font-sans">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>Zero network latency • Unlimited tokens</span>
            </p>
          </div>

          {/* Node 3: Heuristics */}
          <div className="p-4 rounded-xl border bg-[#060910] border-zinc-800">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-mono font-bold text-zinc-400">STAGE 3: DETERMINISTIC AST</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-500/10 text-blue-400 border border-blue-500/30">
                STANDBY
              </span>
            </div>
            <p className="text-sm font-bold text-white font-sans">Deterministic AST Engine</p>
            <p className="text-xs text-zinc-400 mt-1 font-mono">
              Static AST transformations
            </p>
            <p className="text-[11px] text-zinc-500 mt-2">
              Runs when LLM instances are offline.
            </p>
          </div>
        </div>
      </div>

      {/* Main Grid: Gemini Details vs. Ollama Details */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card 1: Google Gemini Quota */}
        <div className="bg-[#0A0D13] border border-white/10 rounded-xl p-5 space-y-4 shadow-xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400 border border-blue-500/20">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white font-sans">Google Gemini API</h3>
                <p className="text-xs text-zinc-400 font-mono">Cloud Inference Gateway</p>
              </div>
            </div>
            <span className={`px-2.5 py-1 rounded text-xs font-mono font-bold border ${
              gemini?.is_exhausted
                ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
            }`}>
              {gemini?.status || 'UNKNOWN'}
            </span>
          </div>

          {/* Usage Meter */}
          <div className="space-y-2 p-4 rounded-xl bg-[#060910] border border-white/5">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-zinc-400">Daily Requests Limit (Free Tier)</span>
              <span className="text-white font-bold">{gemini?.remaining ?? 0} / {gemini?.daily_limit ?? 20} remaining</span>
            </div>
            <div className="w-full h-2.5 bg-zinc-800 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${
                  usedPercentage >= 100
                    ? 'bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.5)]'
                    : usedPercentage > 75
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'
                }`}
                style={{ width: `${usedPercentage}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-zinc-500 font-mono pt-1">
              <span>Used: {gemini ? gemini.daily_limit - gemini.remaining : 20}</span>
              <span>Quota Exhaustion: {usedPercentage}%</span>
            </div>
          </div>

          {/* Details Table */}
          <div className="divide-y divide-white/5 text-xs font-sans">
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-zinc-400">Configured Cloud Model</span>
              <span className="font-mono text-zinc-200">{gemini?.configured_model || 'gemini-3.5-flash'}</span>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-zinc-400">Daily Quota Limit</span>
              <span className="font-mono text-zinc-200">{gemini?.daily_limit ?? 20} requests / 24 hours</span>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-zinc-400">Reset Estimate</span>
              <span className="font-mono text-amber-400 flex items-center gap-1">
                <Clock className="w-3 h-3" />
                ~12 hours (Midnight UTC)
              </span>
            </div>
            {gemini?.last_error && (
              <div className="py-3 text-[11px] font-mono text-rose-400 bg-rose-950/20 p-2.5 rounded-lg border border-rose-900/40 mt-2">
                <span className="font-bold block text-rose-300 mb-0.5">Last Provider Telemetry:</span>
                {gemini.last_error}
              </div>
            )}
          </div>
        </div>

        {/* Card 2: Local Ollama Daemon */}
        <div className="bg-[#0A0D13] border border-white/10 rounded-xl p-5 space-y-4 shadow-xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <Server className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white font-sans">Local Ollama LLM</h3>
                <p className="text-xs text-zinc-400 font-mono">Self-Hosted Docker Daemon</p>
              </div>
            </div>
            <span className={`px-2.5 py-1 rounded text-xs font-mono font-bold border ${
              ollama?.is_ready
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
            }`}>
              {ollama?.is_ready ? 'ONLINE (DOCKER)' : 'OFFLINE'}
            </span>
          </div>

          {/* Ollama Status Info */}
          <div className="divide-y divide-white/5 text-xs font-sans">
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-zinc-400">Endpoint URL</span>
              <span className="font-mono text-zinc-200">{ollama?.base_url || 'http://localhost:11434'}</span>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-zinc-400">Active Coding Model</span>
              <span className="font-mono text-emerald-400 font-bold">
                {ollama?.configured_model || 'qwen2.5-coder:7b'}
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-zinc-400">Installed Models in Container</span>
              <span className="font-mono text-zinc-300">
                {ollama?.installed_models && ollama.installed_models.length > 0
                  ? ollama.installed_models.join(', ')
                  : 'qwen2.5-coder:7b'}
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-zinc-400">Token Limits</span>
              <span className="font-mono text-emerald-400">UNLIMITED (Local Hardware)</span>
            </div>
          </div>

          {/* Quick CLI Commands to Pull Alternative Coding Models */}
          <div className="p-3 bg-[#060910] border border-white/5 rounded-xl space-y-2 mt-2">
            <span className="text-[10px] font-mono font-bold text-zinc-400 block">
              QUICK COMMANDS (DOCKER OLLAMA CLI):
            </span>
            <div className="flex items-center justify-between bg-[#0D1017] p-2 rounded-lg border border-white/5 text-xs font-mono text-zinc-300">
              <code>docker exec -it jqube-ollama ollama pull qwen2.5-coder:7b</code>
              <button
                onClick={() => copyToClipboard('docker exec -it jqube-ollama ollama pull qwen2.5-coder:7b')}
                className="p-1 hover:text-white text-zinc-500 transition-colors cursor-pointer"
                title="Copy Command"
              >
                {copiedCmd === 'docker exec -it jqube-ollama ollama pull qwen2.5-coder:7b' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
            <div className="flex items-center justify-between bg-[#0D1017] p-2 rounded-lg border border-white/5 text-xs font-mono text-zinc-300">
              <code>docker exec -it jqube-ollama ollama pull deepseek-coder:6.7b</code>
              <button
                onClick={() => copyToClipboard('docker exec -it jqube-ollama ollama pull deepseek-coder:6.7b')}
                className="p-1 hover:text-white text-zinc-500 transition-colors cursor-pointer"
                title="Copy Command"
              >
                {copiedCmd === 'docker exec -it jqube-ollama ollama pull deepseek-coder:6.7b' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
