import React from 'react';
import { motion } from 'framer-motion';
import { ExternalLink, Zap } from 'lucide-react';
import { FaDocker } from 'react-icons/fa';
import type { ScannerEngine } from '../types/scanner.types';

interface ScannerEngineCardProps {
  engine: ScannerEngine;
  isSelected: boolean;
  onSelect: () => void;
}

export function ScannerEngineCard({ engine, isSelected, onSelect }: ScannerEngineCardProps) {
  const isUp = engine.status === 'UP';

  return (
    <motion.div
      whileHover={{ y: -2 }}
      onClick={onSelect}
      className={`p-4 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between relative overflow-hidden group shadow-lg ${isSelected
        ? 'bg-[#121622] border-[#FF3B3B] ring-1 ring-[#FF3B3B] shadow-[#FF3B3B]/10'
        : 'bg-[#0A0D14]/90 border-white/10 hover:border-white/20 hover:bg-[#0D1019]'
        }`}
    >
      {/* Top Badge: Category & Status */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-black uppercase tracking-wider bg-white/5 border border-white/10 text-[#A1A1AA]">
            {engine.category}
          </span>

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider border ${isUp
              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
              : 'bg-rose-500/10 text-rose-400 border-rose-500/25'
              }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${isUp ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'
                }`}
            />
            {engine.status}
          </span>
        </div>

        {/* Engine Name & Version */}
        <h4 className="text-sm font-bold text-white group-hover:text-[#FF3B3B] transition-colors leading-snug">
          {engine.name}
        </h4>
        <div className="text-[11px] font-mono text-[#A1A1AA] mt-0.5">
          Version: <span className="text-white font-bold">{engine.version}</span>
        </div>

        {/* Description */}
        <p className="text-xs text-[#71717A] mt-2 line-clamp-2 leading-relaxed">
          {engine.description}
        </p>
      </div>

      {/* Bottom Metadata */}
      <div className="pt-3 mt-4 border-t border-white/10 space-y-2.5 font-mono text-xs">
        {/* Docker Hub Image Link */}
        <div>
          <div className="flex items-center justify-between text-[10px] text-[#71717A] uppercase tracking-wider mb-1">
            <span>Docker Image:</span>
            <a
              href={engine.dockerHubUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="text-[10px] text-[#2496ED] hover:text-[#60A5FA] flex items-center gap-1 font-bold transition-colors"
            >
              <FaDocker className="w-3 h-3" />
              <span>Docker Hub</span>
              <ExternalLink className="w-2.5 h-2.5" />
            </a>
          </div>
          <a
            href={engine.dockerHubUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#07090F] hover:bg-[#111624] border border-white/10 hover:border-[#2496ED]/50 text-white transition-all group/img cursor-pointer"
            title={`View ${engine.containerImage} on Docker Hub`}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <FaDocker className="w-3.5 h-3.5 text-[#2496ED] shrink-0" />
              <span className="font-bold text-[11px] text-zinc-200 group-hover/img:text-[#60A5FA] truncate">
                {engine.containerImage}
              </span>
            </div>
            <ExternalLink className="w-3 h-3 text-[#71717A] group-hover/img:text-white shrink-0" />
          </a>
        </div>

        {/* Latency Benchmarks */}
        <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#07090F] border border-white/5 text-[11px]">
          <span className="text-[#71717A]">Avg. Latency:</span>
          <span className="text-emerald-400 font-bold flex items-center gap-1">
            <Zap className="w-3 h-3 text-emerald-400" />
            {engine.averageLatency}
          </span>
        </div>

        {/* Security Rules & Scope */}
        <div className="px-2.5 py-1.5 rounded-lg bg-[#07090F] border border-white/5">
          <div className="text-[10px] text-[#71717A] uppercase tracking-wider mb-0.5">
            Detection Scope:
          </div>
          <div className="text-[11px] font-bold text-zinc-200 truncate" title={engine.rulesCount}>
            {engine.rulesCount}
          </div>
        </div>
      </div>

      {/* Selected Indicator Ribbon */}

    </motion.div>
  );
}
