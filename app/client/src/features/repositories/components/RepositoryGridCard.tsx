import React from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FaEdit, FaTrash } from 'react-icons/fa';
import { SiVultr } from 'react-icons/si';
import { GitBranch, ShieldAlert, History, SlidersHorizontal } from 'lucide-react';
import Folder from '@/shared/components/ui/folder';
import { getTimeAgo, getQubeFindingsMetrics } from '../utils/repositoryMappers';

interface RepositoryGridCardProps {
  qube: any;
  index: number;
  findings: any[];
  isTriggering: boolean;
  onTriggerPipeline: (qube: any) => void;
  onEdit: (qube: any) => void;
  onDelete: (qube: any) => void;
}

export function RepositoryGridCard({
  qube,
  index,
  findings,
  isTriggering,
  onTriggerPipeline,
  onEdit,
  onDelete,
}: RepositoryGridCardProps) {
  const navigate = useNavigate();
  const { count: findingsCount, criticalCount } = getQubeFindingsMetrics(findings, qube);
  const displayName = qube.qubeName || qube.repoName || qube.fullName || qube.name || 'Local Repository';
  const lang = qube.language || 'Code';
  const repoUrl = qube.githubUrl || qube.repositoryUrl || qube.cloneUrl;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04, duration: 0.3 }}
      className="p-5 bg-[#0A0D14] border border-white/5 hover:border-[#FF3B3B]/35 rounded-2xl transition-all shadow-xl flex flex-col justify-between overflow-visible relative group hover:z-40 pt-7"
    >
      <div>
        {/* Top Section: Folder on Left + Repo Details on Right */}
        <div className="flex items-start gap-4 sm:gap-5 overflow-visible mb-3">
          {/* Interactive 3D Folder Thumbnail */}
          <div className="shrink-0 w-[120px] sm:w-[130px] h-[90px] flex items-center justify-start overflow-visible pt-1 pl-1 z-20">
            <Folder
              color="#FF3B3B"
              size={1.15}
              className="z-40 origin-left"
              items={[
                // Slot 0: EDIT Tab
                <button
                  key="item-edit"
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEdit(qube);
                  }}
                  className="w-full h-full p-1.5 flex flex-col items-center justify-center gap-1 bg-[#081810] hover:bg-[#0c2418] border border-emerald-500/40 hover:border-emerald-400 text-emerald-400 transition-all cursor-pointer rounded-lg shadow-md group/tab select-none"
                  title="Edit Qube Configuration"
                >
                  <FaEdit className="w-4 h-4 transition-transform group-hover/tab:scale-110" />
                  <span className="text-[8px] font-black font-mono tracking-wider uppercase">
                    EDIT
                  </span>
                </button>,

                // Slot 1: RUN Tab
                <button
                  key="item-run"
                  onClick={(e) => {
                    e.stopPropagation();
                    onTriggerPipeline(qube);
                  }}
                  disabled={isTriggering}
                  className="w-full h-full p-1.5 flex flex-col items-center justify-center gap-1 bg-[#09152B] hover:bg-[#0E1E3C] border border-blue-500/50 hover:border-blue-400 text-blue-400 hover:text-white transition-all cursor-pointer rounded-lg shadow-[0_0_12px_rgba(59,130,246,0.35)] group/tab select-none disabled:opacity-50"
                  title="Launch Pipeline Run"
                >
                  <SiVultr className="w-4 h-4 transition-transform group-hover/tab:scale-110" />
                  <span className="text-[8px] font-black font-mono tracking-wider uppercase font-bold text-blue-400">
                    {isTriggering ? '...' : 'RUN'}
                  </span>
                </button>,

                // Slot 2: DELETE Tab
                <button
                  key="item-delete"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(qube);
                  }}
                  className="w-full h-full p-1.5 flex flex-col items-center justify-center gap-1 bg-[#1A080C] hover:bg-[#280C12] border border-rose-500/40 hover:border-rose-400 text-rose-400 transition-all cursor-pointer rounded-lg shadow-md group/tab select-none"
                  title="Delete Qube"
                >
                  <FaTrash className="w-3.5 h-3.5 transition-transform group-hover/tab:scale-110" />
                  <span className="text-[8px] font-black font-mono tracking-wider uppercase">
                    DELETE
                  </span>
                </button>,
              ]}
            />
          </div>

          {/* Repository Metadata */}
          <div className="flex-1 min-w-0">
            <h3
              onClick={() => navigate(`/pipelines?qubeId=${qube.id}`)}
              className="text-base font-bold text-[#FF4D4D] font-sans hover:underline transition-colors cursor-pointer truncate mb-0.5"
              title={displayName}
            >
              {displayName}
            </h3>

            <p className="text-xs text-zinc-400 font-sans truncate mb-2">
              {qube.fullName || repoUrl || 'Local Workspace Repository'}
            </p>

            {/* ACTIVE badge and relative time */}
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#071E15] text-emerald-400 border border-emerald-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                ACTIVE
              </span>
              <span className="text-[11px] text-zinc-500 font-sans">
                Updated {getTimeAgo(qube.updatedAt || qube.createdAt)}
              </span>
            </div>
          </div>
        </div>

        {/* Description */}
        <p className="text-xs text-zinc-400 font-sans line-clamp-2 leading-relaxed mb-3">
          {qube.description ||
            'A Comprehensive Web Application Serving a Social Purpose : Facilitating the Collection and Distribution of Food to Needy Communities with Automated DevSecOps Workflows.'}
        </p>

        {/* Tag Pills */}
        <div className="flex flex-wrap items-center gap-2 mb-4 text-xs font-mono">
          <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-[#180A0C] border border-[#FF3B3B]/40 text-[#FF4D4D] font-semibold">
            <GitBranch className="w-3.5 h-3.5 text-[#FF3B3B]" />
            <span>{qube.defaultBranch || qube.targetBranch || 'main'}</span>
          </div>

          <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-[#0E121B] border border-white/10 text-zinc-300">
            <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
            <span>{lang || 'Code'}</span>
          </div>

          {findingsCount > 0 && (
            <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-white/5 border border-white/10 text-zinc-300">
              <ShieldAlert className="w-3 h-3 text-[#FF3B3B]" />
              <span>{findingsCount} findings</span>
              {criticalCount > 0 && (
                <span className="text-[#FF4D4D] font-bold">({criticalCount} crit)</span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: 4 action buttons (CODE, HISTORY, FINDINGS, DETAILS) */}
      <div className="pt-3 border-t border-white/5 grid grid-cols-4 gap-2">
        <a
          href={repoUrl || '#'}
          target={repoUrl ? '_blank' : undefined}
          rel="noopener noreferrer"
          className="px-2.5 py-1.5 rounded-full bg-[#120709] hover:bg-[#1C0B0E] border border-[#FF3B3B]/40 hover:border-[#FF3B3B]/80 text-white transition-all flex items-center justify-center gap-1.5 text-xs font-mono font-bold cursor-pointer shadow-[0_0_10px_rgba(255,59,59,0.15)] hover:shadow-[0_0_14px_rgba(255,59,59,0.28)] truncate group"
          title="View Source Code"
        >
          <span className="text-[#FF3B3B] font-mono font-bold text-xs select-none">&gt;_</span>
          <span className="text-white tracking-wider">CODE</span>
        </a>

        <Link
          to={`/scan-history?qubeId=${qube.id}`}
          className="px-2.5 py-1.5 rounded-full bg-[#120709] hover:bg-[#1C0B0E] border border-[#FF3B3B]/40 hover:border-[#FF3B3B]/80 text-white transition-all flex items-center justify-center gap-1.5 text-xs font-mono font-bold cursor-pointer shadow-[0_0_10px_rgba(255,59,59,0.15)] hover:shadow-[0_0_14px_rgba(255,59,59,0.28)] truncate group"
          title="View Scan History"
        >
          <History className="w-3.5 h-3.5 text-amber-400 group-hover:scale-110 transition-transform shrink-0" />
          <span className="text-white tracking-wider">HISTORY</span>
        </Link>

        <Link
          to={`/vulnerabilities?qubeId=${qube.id}`}
          className="px-2.5 py-1.5 rounded-full bg-[#120709] hover:bg-[#1C0B0E] border border-[#FF3B3B]/40 hover:border-[#FF3B3B]/80 text-white transition-all flex items-center justify-center gap-1.5 text-xs font-mono font-bold cursor-pointer shadow-[0_0_10px_rgba(255,59,59,0.15)] hover:shadow-[0_0_14px_rgba(255,59,59,0.28)] truncate group"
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
          className="px-2.5 py-1.5 rounded-full bg-[#120709] hover:bg-[#1C0B0E] border border-[#FF3B3B]/40 hover:border-[#FF3B3B]/80 text-white transition-all flex items-center justify-center gap-1.5 text-xs font-mono font-bold cursor-pointer shadow-[0_0_10px_rgba(255,59,59,0.15)] hover:shadow-[0_0_14px_rgba(255,59,59,0.28)] truncate group"
          title="Qube Details & Settings"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-400 group-hover:scale-110 transition-transform shrink-0" />
          <span className="text-white tracking-wider">DETAILS</span>
        </button>
      </div>
    </motion.div>
  );
}
