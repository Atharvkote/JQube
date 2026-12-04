import React from 'react';
import { motion } from 'framer-motion';
import { Lock } from 'lucide-react';
import { FaGithub } from 'react-icons/fa';
import type { GithubRepo } from '@/types';
import { formatRelativeDate } from '../../types/createQube.types';

interface RepoListItemProps {
  repo: GithubRepo;
  onSelect: (repo: GithubRepo) => void;
  importing: boolean;
  githubProfile: any;
}

export function RepoListItem({ repo, onSelect, importing, githubProfile }: RepoListItemProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 5 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex items-center justify-between p-3.5 border border-white/[0.06] bg-[#0E121A]/80 hover:bg-[#151A24] transition-all rounded-xl mb-2 group hover:border-[#FF3B3B]/40 shadow-sm"
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <div className="p-1 rounded-lg bg-[#FF3B3B]/10 border border-[#FF3B3B]/20 shrink-0">
          {githubProfile?.avatarUrl ? (
            <img
              src={githubProfile.avatarUrl}
              alt={githubProfile.name || 'avatar'}
              className="w-7 h-7 rounded-md object-cover"
            />
          ) : (
            <div className="w-7 h-7 flex items-center justify-center">
              <FaGithub className="w-4 h-4 text-[#FF3B3B]" />
            </div>
          )}
        </div>

        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-xs sm:text-sm font-bold text-white truncate font-sans">
              {repo.name}
            </h3>
            <span className="text-[10px] text-zinc-400 shrink-0 font-mono">
              • {formatRelativeDate(repo.updated_at)}
            </span>
            {repo.visibility === 'private' && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] uppercase font-mono font-bold border bg-red-500/10 text-red-400 border-red-500/20">
                <Lock className="w-2.5 h-2.5" />
                PRIVATE
              </span>
            )}
          </div>
          {repo.description && (
            <p className="text-[11px] text-zinc-400 truncate max-w-sm mt-0.5 font-sans">
              {repo.description}
            </p>
          )}
        </div>
      </div>

      <div className="shrink-0 ml-4">
        <button
          onClick={() => onSelect(repo)}
          disabled={importing}
          className="flex items-center gap-2 px-4 py-1 rounded-lg cursor-pointer bg-gradient-to-r from-[#FF3B3B]/20 to-red-900/10 border border-[#FF3B3B]/30 hover:bg-[#FF3B3B]/20 hover:border-[#FF3B3B]/60 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed group shadow-sm active:scale-95"
        >
          <span className="text-[#FF3B3B] font-mono text-sm tracking-tighter group-hover:animate-pulse">
            &gt;_
          </span>
          <span className="text-white font-bold uppercase text-[11px] font-mono tracking-wider">
            Create Qube
          </span>
        </button>
      </div>
    </motion.div>
  );
}
