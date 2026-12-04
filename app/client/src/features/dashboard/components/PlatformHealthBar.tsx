import React from 'react';
import { Server } from 'lucide-react';
import type { ServiceHealthStatus } from '../types/dashboard.types';

interface PlatformHealthBarProps {
  services: ServiceHealthStatus[];
}

export function PlatformHealthBar({ services }: PlatformHealthBarProps) {
  const upCount = services.filter((s) => s.status === 'UP').length;
  const isAllUp = upCount === services.length;

  return (
    <div className="bg-[#121620]/90 border border-white/10 rounded-2xl p-4 shadow-xl backdrop-blur-xl">
      <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-3">
        <div className="flex items-center gap-2">
          <Server className="w-4 h-4 text-[#FF3B3B]" />
          <h3 className="text-xs font-black uppercase tracking-wider text-white font-mono">
            Live Microservice Topology &amp; Infrastructure
          </h3>
        </div>
        <span
          className={`text-[10px] font-mono font-bold flex items-center gap-1.5 ${
            isAllUp ? 'text-emerald-400' : 'text-amber-400'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              isAllUp ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
            }`}
          />
          {upCount} / {services.length} SERVICES ONLINE
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
        {services.map((svc) => (
          <div
            key={svc.name}
            className="p-2.5 bg-[#0A0D13] border border-white/5 rounded-xl flex flex-col justify-between hover:border-[#FF3B3B]/30 transition-colors"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono text-[#71717A]">{svc.port}</span>
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  svc.status === 'UP'
                    ? 'bg-emerald-400'
                    : svc.status === 'DEGRADED'
                    ? 'bg-amber-400'
                    : 'bg-rose-500'
                }`}
              />
            </div>
            <div className="mt-1">
              <div className="text-xs font-bold text-white truncate">{svc.name}</div>
              <div className="text-[9px] text-[#52525B] truncate mt-0.5">{svc.role}</div>
            </div>
            <div
              className={`mt-2 pt-1 border-t border-white/5 text-[9px] font-mono ${
                svc.status === 'UP' ? 'text-emerald-400/80' : 'text-rose-400 font-bold'
              }`}
            >
              {svc.status === 'UP' ? `${svc.latencyMs}ms latency` : svc.status}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
