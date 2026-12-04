import React from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Edit3, Trash2, GitBranch, ShieldAlert, History, SlidersHorizontal } from 'lucide-react';
import Folder from '@/shared/components/ui/folder';
import { getTimeAgo, getQubeFindingsMetrics } from '../utils/repositoryMappers';

interface RepositoryListItemProps {
  qube: any;
  index: number;
  findings: any[];
  isTriggering: boolean;
  onTriggerPipeline: (qube: any) => void;
  onEdit: (qube: any) => void;
  onDelete: (qube: any) => void;
}

export function RepositoryListItem({
  qube,
  index,
  findings,
  isTriggering,
  onTriggerPipeline,
  onEdit,
  onDelete,
}: RepositoryListItemProps) {
  const navigate = useNavigate();
  const { count: findingsCount, criticalCount } = getQubeFindingsMetrics(findings, qube);
  const displayName = qube.qubeName || qube.repoName || qube.fullName || qube.name || 'Local Repository';
  const lang = qube.language || 'Java';
  const repoUrl = qube.githubUrl || qube.repositoryUrl || qube.cloneUrl;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.02, duration: 0.2 }}
      className="flex flex-col md:flex-row md:items-center justify-between p-4 border border-white/5 bg-[#0A0D14] hover:bg-[#101420] hover:border-[#FF3B3B]/35 transition-all rounded-2xl shadow-lg gap-4 overflow-visible relative group hover:z-40"
    >
      {/* Left: Folder + Metadata */}
      <div className="flex items-center gap-4 min-w-0 flex-1 overflow-visible">
        <div className="shrink-0 w-[95px] h-[75px] flex items-center justify-start overflow-visible z-20">
          <Folder
            color="#FF3B3B"
            size={0.95}
            className="z-40 origin-left"
            items={[
              // Slot 0: EDIT
              <button
                key="list-edit"
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit(qube);
                }}
                className="w-full h-full p-1 flex flex-col items-center justify-center gap-0.5 bg-[#081810] hover:bg-[#0c2418] border border-emerald-500/40 text-emerald-400 rounded shadow-sm cursor-pointer"
                title="Edit Qube Settings"
              >
                <Edit3 className="w-3 h-3 text-emerald-400" />
                <span className="text-[7px] font-mono font-bold text-emerald-400">EDIT</span>
              </button>,

              // Slot 1: RUN
              <button
                key="list-run"
                onClick={(e) => {
                  e.stopPropagation();
                  onTriggerPipeline(qube);
                }}
                disabled={isTriggering}
                className="w-full h-full p-1 flex flex-col items-center justify-center gap-0.5 bg-[#09152B] hover:bg-[#0E1E3C] border border-blue-500/50 text-blue-400 rounded shadow-[0_0_8px_rgba(59,130,246,0.3)] disabled:opacity-50"
                title="Run DevSecOps Pipeline"
              >
                <svg
                  className={`w-3 h-3 text-blue-400 fill-current ${isTriggering ? 'animate-spin' : ''}`}
                  viewBox="0 0 24 24"
                >
                  <path d="M3 4l7.5 16h3L21 4h-4l-5 11L7 4H3z" />
                </svg>
                <span className="text-[7px] font-mono font-bold text-blue-400">
                  {isTriggering ? '...' : 'RUN'}
                </span>
              </button>,

              // Slot 2: DELETE
              <button
                key="list-delete"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(qube);
                }}
                className="w-full h-full p-1 flex flex-col items-center justify-center gap-0.5 bg-[#1A080C] hover:bg-[#280C12] border border-rose-500/40 text-rose-400 rounded shadow-sm"
                title="Delete Qube"
              >
                <Trash2 className="w-3 h-3 text-rose-400" />
                <span className="text-[7px] font-mono font-bold text-rose-400">DELETE</span>
              </button>,
            ]}
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-1">
            <h3
              onClick={() => navigate(`/pipelines?qubeId=${qube.id}`)}
              className="text-sm font-bold text-[#FF4D4D] font-sans hover:underline transition-colors cursor-pointer truncate"
            >
              {displayName}
            </h3>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#071E15] text-emerald-400 border border-emerald-500/30">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              ACTIVE
            </span>
            <span className="text-[10px] text-zinc-500 font-sans hidden sm:inline">
              Updated {getTimeAgo(qube.updatedAt || qube.createdAt)}
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs text-[#71717A]">
            <span className="font-mono text-[#FF4D4D] flex items-center gap-1 bg-[#180A0C] px-2 py-0.5 rounded border border-[#FF3B3B]/30">
              <GitBranch className="w-3 h-3 text-[#FF3B3B]" />
              {qube.defaultBranch || qube.targetBranch || 'main'}
            </span>
            <span>•</span>
            <span className="font-mono text-zinc-300 bg-[#0E121B] px-2 py-0.5 rounded border border-white/10">
              {lang || 'Code'}
            </span>
            <span>•</span>
            <span className="flex items-center gap-1">
              <ShieldAlert className="w-3 h-3 text-[#FF3B3B]" />
              <strong className="text-white">{findingsCount}</strong> findings
            </span>
            {criticalCount > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[10px] bg-[#2A080C] text-[#FF4D4D] border border-[#FF3B3B]/30 font-bold font-mono">
                {criticalCount} Crit
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Right: 4 Action Buttons */}
      <div className="flex items-center gap-2 shrink-0">
        <a
          href={repoUrl || '#'}
          target={repoUrl ? '_blank' : undefined}
          rel="noopener noreferrer"
          className="px-3.5 py-1.5 rounded-full bg-[#120709] hover:bg-[#1C0B0E] border border-[#FF3B3B]/40 hover:border-[#FF3B3B]/80 text-white transition-all flex items-center justify-center gap-1.5 text-xs font-mono font-bold cursor-pointer shadow-[0_0_10px_rgba(255,59,59,0.15)] hover:shadow-[0_0_14px_rgba(255,59,59,0.28)] group"
          title="View Source Code"
        >
          <span className="text-[#FF3B3B] font-mono font-bold text-xs select-none">&gt;_</span>
          <span className="text-white tracking-wider">CODE</span>
        </a>

        <Link
          to={`/scan-history?qubeId=${qube.id}`}
          className="px-3.5 py-1.5 rounded-full bg-[#120709] hover:bg-[#1C0B0E] border border-[#FF3B3B]/40 hover:border-[#FF3B3B]/80 text-white transition-all flex items-center justify-center gap-1.5 text-xs font-mono font-bold cursor-pointer shadow-[0_0_10px_rgba(255,59,59,0.15)] hover:shadow-[0_0_14px_rgba(255,59,59,0.28)] group"
          title="View Scan History"
        >
          <History className="w-3.5 h-3.5 text-amber-400 group-hover:scale-110 transition-transform shrink-0" />
          <span className="text-white tracking-wider">HISTORY</span>
        </Link>

        <Link
          to={`/vulnerabilities?qubeId=${qube.id}`}
          className="px-3.5 py-1.5 rounded-full bg-[#120709] hover:bg-[#1C0B0E] border border-[#FF3B3B]/40 hover:border-[#FF3B3B]/80 text-white transition-all flex items-center justify-center gap-1.5 text-xs font-mono font-bold cursor-pointer shadow-[0_0_10px_rgba(255,59,59,0.15)] hover:shadow-[0_0_14px_rgba(255,59,59,0.28)] group"
          title="Inspect Findings"
        >
          <ShieldAlert className="w-3.5 h-3.5 text-[#FF3B3B] group-hover:scale-110 transition-transform shrink-0" />
          <span className="text-white tracking-wider">FINDINGS</span>
        </Link>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onEdit(qube);
          }}
          className="px-3.5 py-1.5 rounded-full bg-[#120709] hover:bg-[#1C0B0E] border border-[#FF3B3B]/40 hover:border-[#FF3B3B]/80 text-white transition-all flex items-center justify-center gap-1.5 text-xs font-mono font-bold cursor-pointer shadow-[0_0_10px_rgba(255,59,59,0.15)] hover:shadow-[0_0_14px_rgba(255,59,59,0.28)] group"
          title="Qube Details & Settings"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-400 group-hover:scale-110 transition-transform shrink-0" />
          <span className="text-white tracking-wider">DETAILS</span>
        </button>
      </div>
    </motion.div>
  );
}
