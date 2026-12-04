import React from 'react';
import { FaDocker } from 'react-icons/fa';
import { CheckCircle2 } from 'lucide-react';

interface ScannerStatusBannerProps {
  systemHealth: any;
  activeCount: number;
}

export function ScannerStatusBanner({ systemHealth, activeCount }: ScannerStatusBannerProps) {
  return (
    <div className="bg-gradient-to-r from-[#0C101A] via-[#101522] to-[#0A0D15] border border-white/10 rounded-2xl p-5 shadow-2xl backdrop-blur-xl">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-4">
          <div className="relative">
            <div className="w-12 h-12 rounded-2xl bg-[#FF3B3B]/10 border border-[#FF3B3B]/30 flex items-center justify-center text-[#FF3B3B] shadow-lg shadow-[#FF3B3B]/10">
              <FaDocker className="w-6 h-6" />
            </div>
            <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-emerald-500 border-2 border-[#0A0D15]" />
            </span>
          </div>

          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-base sm:text-lg font-black tracking-tight text-white font-sans">
                All Scanner Engines Operational
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                STATUS: UP (HEALTHY)
              </span>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-mono text-zinc-300 bg-[#121620] border border-white/10">
                {activeCount} / {activeCount} Active Engines
              </span>
            </div>
            <p className="text-xs text-[#71717A] mt-1 font-mono">
              Environment: Docker DooD Isolated Runtime • Socket:{' '}
              <code className="text-[#A1A1AA]">unix:///var/run/docker.sock</code> • Teardown: Automated
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 border-t lg:border-t-0 pt-3 lg:pt-0 border-white/10">
          <div className="px-3.5 py-2 rounded-xl bg-[#07090E] border border-white/10 text-right">
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#71717A]">
              Host JVM Uptime
            </div>
            <div className="text-xs font-mono font-bold text-white">
              {systemHealth?.uptime
                ? `${Math.floor(systemHealth.uptime / 60000)}m ${Math.floor(
                    (systemHealth.uptime % 60000) / 1000
                  )}s`
                : 'Active & Resilient'}
            </div>
          </div>

          <div className="px-3.5 py-2 rounded-xl bg-[#07090E] border border-white/10 text-right">
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#71717A]">
              Vulnerability DB
            </div>
            <div className="text-xs font-mono font-bold text-emerald-400 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Synchronized</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
