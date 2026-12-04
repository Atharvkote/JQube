// JQube — Metric Stat Card Component (TSX)
// Vault-style card matching authentication page design with subtle border, glowing accent, and change indicators.

import React from 'react';
import { LucideIcon } from 'lucide-react';

interface MetricStatCardProps {
  icon: LucideIcon;
  title: string;
  value: string | number;
  subtitle?: string;
  badge?: string;
  badgeColor?: 'red' | 'emerald' | 'amber' | 'blue' | 'zinc';
  onClick?: () => void;
}

export default function MetricStatCard({
  icon: Icon,
  title,
  value,
  subtitle,
  badge,
  badgeColor = 'red',
  onClick,
}: MetricStatCardProps) {
  const badgeColors = {
    red: 'bg-[#FF3B3B]/15 text-[#FF3B3B] border-[#FF3B3B]/30',
    emerald: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    amber: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    blue: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
    zinc: 'bg-zinc-800 text-zinc-300 border-zinc-700',
  }[badgeColor];

  return (
    <div
      onClick={onClick}
      className={`p-4 bg-[#121620]/80 border border-[#FF3B3B]/15 hover:border-[#FF3B3B]/35 rounded-2xl backdrop-blur-md transition-all duration-200 relative overflow-hidden group shadow-lg ${
        onClick ? 'cursor-pointer hover:scale-[1.01]' : ''
      }`}
    >
      <div className="absolute top-0 right-0 w-24 h-24 bg-[#FF3B3B]/5 rounded-full blur-2xl group-hover:bg-[#FF3B3B]/10 transition-colors pointer-events-none -z-10" />

      <div className="flex items-center justify-between mb-3">
        <div className="p-2 bg-[#FF3B3B]/10 border border-[#FF3B3B]/20 rounded-xl text-[#FF3B3B]">
          <Icon className="w-4 h-4" />
        </div>
        {badge && (
          <span
            className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${badgeColors}`}
          >
            {badge}
          </span>
        )}
      </div>

      <div className="text-2xl font-black text-white font-mono tracking-tight">
        {value}
      </div>

      <div className="text-xs font-bold text-white/90 mt-1">{title}</div>

      {subtitle && (
        <div className="text-[11px] text-[#71717A] mt-0.5 font-mono">
          {subtitle}
        </div>
      )}
    </div>
  );
}
