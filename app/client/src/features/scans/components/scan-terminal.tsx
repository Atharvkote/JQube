// JQube — ScanTerminal Component (TSX)
// Live SSE-based scan terminal with full connection lifecycle and explicit error handling.

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Terminal as TerminalIcon,
  X,
  Maximize2,
  Minimize2,
  Trash2,
  Download,
  ArrowDown,
  RefreshCw,
  CheckCircle2,
  Play,
  AlertTriangle,
  AlertCircle,
  Wifi,
  WifiOff,
  Sparkles,
} from 'lucide-react';
import { API_BASE_URL } from '@/app/config/environment';
import { toast } from 'sonner';

export type ConnectionState =
  | 'DISCONNECTED'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'RECONNECTING'
  | 'FAILED';

export type ScanLifecycleState = 'IDLE' | 'SCANNING' | 'COMPLETED' | 'FAILED';

interface ScanTerminalProps {
  isOpen: boolean;
  onClose: () => void;
  repoName?: string;
}

function getLogStyle(log: string): string {
  if (log.includes('[SUCCESS]') || log.includes('passed')) return 'text-emerald-400 font-bold';
  if (log.includes('[WARN]')) return 'text-amber-400 font-semibold';
  if (log.includes('[ERROR]') || log.includes('FAILED')) return 'text-[#FF3B3B] font-bold';
  if (log.includes('[DEMO]')) return 'text-purple-300 font-medium italic';
  return 'text-[#A1A1AA]';
}

export default function ScanTerminal({
  isOpen,
  onClose,
  repoName = 'payment-gateway',
}: ScanTerminalProps) {
  const [logs, setLogs] = useState<string[]>([]);
  const [connState, setConnState] = useState<ConnectionState>('DISCONNECTED');
  const [scanState, setScanState] = useState<ScanLifecycleState>('IDLE');
  const [autoScroll, setAutoScroll] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isDemoMode, setIsDemoMode] = useState(false);

  const logsEndRef = useRef<HTMLDivElement>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Close and clean up EventSource
  const cleanupEventSource = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
  }, []);

  // Explicit, manually triggered Demo Simulation only
  const runDemoSimulation = useCallback(() => {
    cleanupEventSource();
    setIsDemoMode(true);
    setLogs([]);
    setConnState('CONNECTED');
    setScanState('SCANNING');

    const simulatedLogs = [
      `[${new Date().toLocaleTimeString()}] [DEMO] [INFO] Initializing JQube Security Engine for target: ${repoName}`,
      `[${new Date().toLocaleTimeString()}] [DEMO] [INFO] Synthetic benchmark mode active (non-production demonstration).`,
      `[${new Date().toLocaleTimeString()}] [DEMO] [INFO] Downloading source files and build manifests...`,
      `[${new Date().toLocaleTimeString()}] [DEMO] [INFO] Running AST (Abstract Syntax Tree) static code analysis...`,
      `[${new Date().toLocaleTimeString()}] [DEMO] [INFO] Checking dependencies against NVD & CVE databases...`,
      `[${new Date().toLocaleTimeString()}] [DEMO] [WARN] Sample finding: SQL Injection vulnerability in PaymentController.java:48`,
      `[${new Date().toLocaleTimeString()}] [DEMO] [SUCCESS] Demo scan completed.`,
    ];

    simulatedLogs.forEach((log, index) => {
      setTimeout(() => {
        setLogs((prev) => [...prev, log]);
        if (index === simulatedLogs.length - 1) {
          setScanState('COMPLETED');
          setConnState('DISCONNECTED');
        }
      }, (index + 1) * 450);
    });
  }, [repoName, cleanupEventSource]);

  // Connect to real backend SSE stream
  const startScan = useCallback(() => {
    cleanupEventSource();
    setIsDemoMode(false);
    setLogs([]);
    setConnState('CONNECTING');
    setScanState('SCANNING');

    const streamUrl = `${API_BASE_URL}/scans/stream/${encodeURIComponent(repoName)}`;
    setLogs([
      `[${new Date().toLocaleTimeString()}] [INFO] Establishing Server-Sent Events (SSE) connection...`,
      `[${new Date().toLocaleTimeString()}] [INFO] Stream Target: ${streamUrl}`,
    ]);

    try {
      const eventSource = new EventSource(streamUrl);
      eventSourceRef.current = eventSource;

      eventSource.onopen = () => {
        setConnState('CONNECTED');
        setLogs((prev) => [
          ...prev,
          `[${new Date().toLocaleTimeString()}] [INFO] SSE Channel Connected (ReadyState: OPEN). Awaiting scanner frames...`,
        ]);
      };

      eventSource.onmessage = (event: MessageEvent) => {
        const data = String(event.data || '');
        setLogs((prev) => [...prev, data]);

        const upper = data.toUpperCase();
        if (upper.includes('SUCCESS') || upper.includes('COMPLETED') || upper.includes('FINISHED')) {
          setScanState('COMPLETED');
          setConnState('DISCONNECTED');
          cleanupEventSource();
        } else if (upper.includes('FAILED') || upper.includes('ERROR') || upper.includes('TERMINATED')) {
          setScanState('FAILED');
          setConnState('DISCONNECTED');
          cleanupEventSource();
        }
      };

      eventSource.onerror = (err) => {
        console.warn('[ScanTerminal] EventSource connection error:', err);
        cleanupEventSource();
        setConnState('FAILED');
        setScanState('FAILED');
        setLogs((prev) => [
          ...prev,
          `[${new Date().toLocaleTimeString()}] [ERROR] Connection to live scanner stream failed or closed by server.`,
          `[${new Date().toLocaleTimeString()}] [ERROR] Backend endpoint ${streamUrl} is currently unreachable.`,
        ]);
        toast.error('Scanner Stream Connection Failed', {
          description: `Unable to stream logs from ${streamUrl}. Verify backend services are running.`,
        });
      };
    } catch (err: any) {
      cleanupEventSource();
      setConnState('FAILED');
      setScanState('FAILED');
      setLogs((prev) => [
        ...prev,
        `[${new Date().toLocaleTimeString()}] [ERROR] Failed to instantiate EventSource: ${err?.message || 'Network Error'}`,
      ]);
    }
  }, [repoName, cleanupEventSource]);

  useEffect(() => {
    if (isOpen) {
      startScan();
    } else {
      cleanupEventSource();
      setLogs([]);
      setConnState('DISCONNECTED');
      setScanState('IDLE');
    }

    return () => {
      cleanupEventSource();
    };
  }, [isOpen, startScan, cleanupEventSource]);

  useEffect(() => {
    if (autoScroll && logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs, autoScroll]);

  const handleClear = () => setLogs([]);

  const handleDownloadLog = () => {
    if (logs.length === 0) {
      toast.error('No logs available to download');
      return;
    }
    const textContent = logs.join('\n');
    const blob = new Blob([textContent], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jqube-scan-${repoName.replace(/[/\\?%*:|"<>]/g, '_')}.log`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success('Scan log downloaded successfully');
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#09090B]/80 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          transition={{ duration: 0.2 }}
          className={`bg-[#151922] border border-[#FF3B3B]/20 rounded-xl shadow-2xl flex flex-col overflow-hidden transition-all duration-300 ${
            isFullscreen ? 'w-full h-full rounded-none' : 'w-full max-w-4xl h-[620px]'
          }`}
        >
          {/* Header Bar */}
          <div className="px-5 py-3.5 bg-[#0F1117] border-b border-[#FF3B3B]/15 flex items-center justify-between">
            {/* Left Traffic Light & Title */}
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                <button
                  onClick={onClose}
                  className="w-3 h-3 rounded-full bg-[#FF3B3B] hover:opacity-80 cursor-pointer"
                  aria-label="Close terminal"
                />
                <button
                  onClick={() => setIsFullscreen(!isFullscreen)}
                  className="w-3 h-3 rounded-full bg-amber-500 hover:opacity-80 cursor-pointer"
                  aria-label="Toggle fullscreen"
                />
                <button
                  onClick={cleanupEventSource}
                  className="w-3 h-3 rounded-full bg-emerald-500 hover:opacity-80 cursor-pointer"
                  aria-label="Disconnect"
                  title="Disconnect stream"
                />
              </div>
              <div className="h-4 w-px bg-[#FF3B3B]/15" />
              <div className="flex items-center gap-2 text-xs font-bold text-white font-mono">
                <TerminalIcon className="w-4 h-4 text-[#FF3B3B]" />
                <span>jqube-scan --repo {repoName}</span>
              </div>
            </div>

            {/* Connection & Scan Status Badges */}
            <div className="flex items-center gap-2">
              {isDemoMode && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-purple-500/15 text-purple-300 border border-purple-500/30 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> DEMO SIMULATION
                </span>
              )}

              {/* Connection State Badge */}
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold border flex items-center gap-1 ${
                  connState === 'CONNECTED'
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                    : connState === 'CONNECTING' || connState === 'RECONNECTING'
                    ? 'bg-amber-500/10 text-amber-400 border-amber-500/30 animate-pulse'
                    : connState === 'FAILED'
                    ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                    : 'bg-zinc-800 text-zinc-400 border-zinc-700'
                }`}
              >
                {connState === 'CONNECTED' ? (
                  <Wifi className="w-3 h-3 text-emerald-400" />
                ) : (
                  <WifiOff className="w-3 h-3" />
                )}
                {connState}
              </span>

              {/* Scan State Badge */}
              {scanState === 'SCANNING' && (
                <span className="px-3 py-1 bg-[#FF3B3B]/10 border border-[#FF3B3B]/20 text-[#FF3B3B] text-xs font-bold rounded-full flex items-center gap-1.5 animate-pulse">
                  <RefreshCw className="w-3 h-3 animate-spin" /> Scanning...
                </span>
              )}
              {scanState === 'COMPLETED' && (
                <span className="px-3 py-1 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold rounded-full flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Scan Finished
                </span>
              )}
              {scanState === 'FAILED' && (
                <span className="px-3 py-1 bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-bold rounded-full flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5" /> Scan Failed
                </span>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2">
              <button
                onClick={startScan}
                disabled={scanState === 'SCANNING'}
                className="p-1.5 text-[#A1A1AA] hover:text-white bg-[#0F1117] hover:bg-[#FF3B3B]/10 rounded-lg border border-[#FF3B3B]/15 text-xs flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                title="Restart Live SSE Scan Stream"
              >
                <Play className="w-3.5 h-3.5 text-[#FF3B3B]" />
              </button>
              <button
                onClick={runDemoSimulation}
                className="p-1.5 text-purple-300 hover:text-purple-100 bg-[#0F1117] hover:bg-purple-950/40 rounded-lg border border-purple-500/25 text-xs flex items-center gap-1 cursor-pointer"
                title="Run Explicit Demo Simulation"
              >
                <Sparkles className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={handleClear}
                className="p-1.5 text-[#A1A1AA] hover:text-white bg-[#0F1117] hover:bg-[#FF3B3B]/10 rounded-lg border border-[#FF3B3B]/15 text-xs cursor-pointer"
                title="Clear Output"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={handleDownloadLog}
                className="p-1.5 text-[#A1A1AA] hover:text-white bg-[#0F1117] hover:bg-[#FF3B3B]/10 rounded-lg border border-[#FF3B3B]/15 text-xs cursor-pointer"
                title="Download Scan Log"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setIsFullscreen(!isFullscreen)}
                className="p-1.5 text-[#A1A1AA] hover:text-white bg-[#0F1117] hover:bg-[#FF3B3B]/10 rounded-lg border border-[#FF3B3B]/15 text-xs cursor-pointer"
                title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
              >
                {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>
              <button
                onClick={onClose}
                className="p-1.5 text-[#A1A1AA] hover:text-white bg-[#0F1117] hover:bg-[#FF3B3B]/10 rounded-lg border border-[#FF3B3B]/15 text-xs cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Terminal Console View */}
          <div className="flex-1 p-6 bg-[#09090B] overflow-y-auto font-mono text-xs leading-relaxed space-y-2 selection:bg-[#FF3B3B] selection:text-white">
            {logs.length === 0 ? (
              <div className="flex items-center justify-center h-full text-[#71717A]">
                <span>Waiting for live log stream...</span>
              </div>
            ) : (
              logs.map((log, idx) => (
                <div key={idx} className={`flex items-start gap-2 ${getLogStyle(log)}`}>
                  <span className="text-[#71717A] select-none text-[10px] pt-0.5">
                    {(idx + 1).toString().padStart(2, '0')}
                  </span>
                  <span className="break-all">{log}</span>
                </div>
              ))
            )}
            <div ref={logsEndRef} />
          </div>

          {/* Terminal Footer */}
          <div className="px-5 py-2.5 bg-[#0F1117] border-t border-[#FF3B3B]/15 flex items-center justify-between text-[11px] text-[#71717A] font-mono">
            <div className="flex items-center gap-4">
              <span>Lines: {logs.length}</span>
              <span>Encoding: UTF-8</span>
              <span>Endpoint: {API_BASE_URL}</span>
            </div>
            <button
              onClick={() => setAutoScroll(!autoScroll)}
              className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold transition-colors cursor-pointer ${
                autoScroll ? 'bg-[#FF3B3B]/15 text-[#FF3B3B]' : 'text-[#71717A] hover:text-white'
              }`}
            >
              <ArrowDown className="w-3 h-3" /> Auto-Scroll {autoScroll ? 'ON' : 'OFF'}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
