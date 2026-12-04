// JQube — Status Tooltip Indicator Component (TSX)
// Renders tick icon for success, cross icon for failure, spinning loader for running,
// with interactive speech-bubble tooltip and downward pointer matching user design.

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, X, RotateCw, Clock } from 'lucide-react';

export type PipelineStatusType =
  | 'SUCCESS'
  | 'PASSED'
  | 'FAILED'
  | 'RUNNING'
  | 'QUEUED'
  | 'PENDING'
  | string;

export interface StatusIndicatorProps {
  status: PipelineStatusType;
  label?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  showClose?: boolean;
  placement?: 'top' | 'bottom';
}

export default function StatusIndicator({
  status,
  label,
  size = 'sm',
  className = '',
  showClose = false,
  placement = 'top',
}: StatusIndicatorProps) {
  const [isHovered, setIsHovered] = useState(false);

  const upperStatus = (status || '').toUpperCase();
  const isSuccess = upperStatus === 'SUCCESS' || upperStatus === 'PASSED' || upperStatus === 'COMPLETED';
  const isFailed = upperStatus === 'FAILED' || upperStatus === 'FAILURE' || upperStatus === 'ERROR';
  const isRunning = upperStatus === 'RUNNING' || upperStatus === 'IN_PROGRESS' || upperStatus === 'SCANNING';

  // Fallback text if no custom label provided
  const displayLabel =
    label ||
    (isSuccess
      ? 'Success'
      : isFailed
      ? 'Failed'
      : isRunning
      ? 'Running'
      : 'Queued');

  // Size styling
  const sizeClasses = {
    xs: {
      box: 'w-4 h-4',
      icon: 'w-2.5 h-2.5 stroke-[2.5]',
    },
    sm: {
      box: 'w-5 h-5',
      icon: 'w-3 h-3 stroke-[2.5]',
    },
    md: {
      box: 'w-6 h-6',
      icon: 'w-3.5 h-3.5 stroke-[2.5]',
    },
    lg: {
      box: 'w-7 h-7',
      icon: 'w-4 h-4 stroke-[2.5]',
    },
  }[size];

  const handleMouseEnter = () => {
    setIsHovered(true);
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
  };

  return (
    <div
      className={`relative inline-flex items-center justify-center ${className}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* ── Status Icon ── */}
      {isSuccess ? (
        <div
          className={`${sizeClasses.box} rounded-full border border-emerald-500/40 bg-emerald-500/10 flex items-center justify-center text-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.3)] transition-transform hover:scale-110 cursor-pointer`}
        >
          <Check className={sizeClasses.icon} />
        </div>
      ) : isFailed ? (
        <div
          className={`${sizeClasses.box} rounded-full border border-[#FF3B3B]/50 bg-[#FF3B3B]/10 flex items-center justify-center text-[#FF3B3B] shadow-[0_0_8px_rgba(255,59,59,0.3)] transition-transform hover:scale-110 cursor-pointer`}
        >
          <X className={sizeClasses.icon} />
        </div>
      ) : isRunning ? (
        <div
          className={`${sizeClasses.box} rounded-full border border-amber-500/50 bg-amber-500/10 flex items-center justify-center text-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.35)] transition-transform hover:scale-110 cursor-pointer`}
        >
          <RotateCw className={`${sizeClasses.icon} animate-spin`} />
        </div>
      ) : (
        <div
          className={`${sizeClasses.box} rounded-full border border-zinc-700 bg-zinc-800/40 flex items-center justify-center text-zinc-400 transition-transform hover:scale-110 cursor-pointer`}
        >
          <Clock className={sizeClasses.icon} />
        </div>
      )}

      {/* ── Status-Themed Speech Bubble Tooltip with Dynamic Pointer ── */}
      <AnimatePresence>
        {isHovered && (() => {
          const tooltipTheme = isSuccess
            ? {
                bubble: 'bg-[#04160E] text-emerald-200 border-emerald-500/50 shadow-[0_0_16px_rgba(16,185,129,0.35)]',
                text: 'text-emerald-200',
                caretTop: 'bg-[#04160E] border-l border-t border-emerald-500/50',
                caretBottom: 'bg-[#04160E] border-r border-b border-emerald-500/50',
              }
            : isFailed
            ? {
                bubble: 'bg-[#18080C] text-rose-200 border-rose-500/50 shadow-[0_0_16px_rgba(244,63,94,0.35)]',
                text: 'text-rose-200',
                caretTop: 'bg-[#18080C] border-l border-t border-rose-500/50',
                caretBottom: 'bg-[#18080C] border-r border-b border-rose-500/50',
              }
            : isRunning
            ? {
                bubble: 'bg-[#1A1407] text-amber-200 border-amber-500/50 shadow-[0_0_16px_rgba(245,158,11,0.35)]',
                text: 'text-amber-200',
                caretTop: 'bg-[#1A1407] border-l border-t border-amber-500/50',
                caretBottom: 'bg-[#1A1407] border-r border-b border-amber-500/50',
              }
            : {
                // Queued / Pending / Default status
                bubble: 'bg-[#08101E] text-blue-200 border-blue-500/40 shadow-[0_0_16px_rgba(59,130,246,0.3)]',
                text: 'text-blue-200',
                caretTop: 'bg-[#08101E] border-l border-t border-blue-500/40',
                caretBottom: 'bg-[#08101E] border-r border-b border-blue-500/40',
              };

          return (
            <motion.div
              initial={{ opacity: 0, y: placement === 'bottom' ? -5 : 5, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: placement === 'bottom' ? -4 : 4, scale: 0.95 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className={`absolute ${
                placement === 'bottom' ? 'top-full mt-2.5' : 'bottom-full mb-2.5'
              } left-1/2 -translate-x-1/2 z-50 pointer-events-none whitespace-nowrap`}
            >
              <div className={`relative px-3 py-1.5 rounded-xl shadow-2xl flex items-center justify-center border font-sans font-medium text-xs backdrop-blur-md ${tooltipTheme.bubble}`}>
                <span className={`text-xs font-semibold select-none ${tooltipTheme.text}`}>
                  {displayLabel}
                </span>

                {/* Caret Pointer Triangle (Downward if on top, Upward if on bottom) */}
                {placement === 'bottom' ? (
                  <div className={`absolute -top-1.5 left-1/2 -translate-x-1/2 w-3 h-3 rotate-45 shadow-sm ${tooltipTheme.caretTop}`} />
                ) : (
                  <div className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 rotate-45 shadow-sm ${tooltipTheme.caretBottom}`} />
                )}
              </div>
            </motion.div>
          );
        })()}
      </AnimatePresence>
    </div>
  );
}
