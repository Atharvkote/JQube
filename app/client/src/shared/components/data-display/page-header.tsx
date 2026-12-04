// JQube — DevSecOps Standardized Page Header Component (TSX)
// Follows authentication visual styling with obsidian surfaces, red accents, and breadcrumbs.

import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, LucideIcon } from 'lucide-react';

interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface PageHeaderProps {
  icon?: LucideIcon;
  badge?: string;
  badgeVariant?: 'red' | 'emerald' | 'amber' | 'blue' | 'zinc';
  title: string;
  subtitle?: string;
  breadcrumbs?: BreadcrumbItem[];
  actions?: React.ReactNode;
}

export default function PageHeader({
  icon: Icon,
  badge,
  badgeVariant = 'red',
  title,
  subtitle,
  breadcrumbs,
  actions,
}: PageHeaderProps) {
  const badgeClasses = {
    red: 'bg-[#FF3B3B]/15 text-[#FF3B3B] border-[#FF3B3B]/30',
    emerald: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    amber: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    blue: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
    zinc: 'bg-zinc-800 text-zinc-300 border-zinc-700',
  }[badgeVariant];

  return (
    <div className="bg-[#121620]/90 border border-[#FF3B3B]/20 p-5 rounded-2xl shadow-xl backdrop-blur-xl relative overflow-hidden">
      {/* Background Subtle Red Ambient Glow */}
      <div className="absolute top-0 right-0 w-80 h-32 bg-[#FF3B3B]/10 rounded-full blur-3xl pointer-events-none -z-10" />

      {/* Breadcrumbs */}
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav className="flex items-center gap-1.5 text-[11px] font-mono text-[#71717A] mb-2.5">
          <Link to="/dashboard" className="hover:text-white transition-colors">
            JQube
          </Link>
          {breadcrumbs.map((b, idx) => (
            <React.Fragment key={idx}>
              <ChevronRight className="w-3 h-3 text-[#52525B]" />
              {b.href ? (
                <Link to={b.href} className="hover:text-white transition-colors">
                  {b.label}
                </Link>
              ) : (
                <span className="text-white font-medium">{b.label}</span>
              )}
            </React.Fragment>
          ))}
        </nav>
      )}

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            {badge && (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[10px] font-black uppercase tracking-wider font-mono ${badgeClasses}`}
              >
                {Icon && <Icon className="w-3.5 h-3.5" />}
                <span>{badge}</span>
              </span>
            )}
          </div>

          <h1 className="text-2xl font-black text-white tracking-tight flex items-center gap-3">
            {title}
          </h1>

          {subtitle && (
            <p className="text-xs text-[#A1A1AA] max-w-3xl leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}
