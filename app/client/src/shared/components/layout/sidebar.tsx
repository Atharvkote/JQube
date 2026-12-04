// JQube — Enterprise DevSecOps Sidebar Component (TSX)
// Clean-slate rebuild with 8 core DevSecOps navigation sections, active indicators, and collapsible support.

import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useApp } from '@/hooks';
import {
  LayoutDashboard,
  Workflow,
  FolderGit2,
  FolderPlus,
  GitBranch,
  ShieldAlert,
  Search,
  History,
  Activity,
  Bot,
  Cpu,
  FileCode,
  Sparkles,
  Lock,
  ShieldCheck,
  GitPullRequest,
  CheckCircle2,
  Terminal,
  Server,
  FileText,
  Settings,
  SlidersHorizontal,
  User,
  LogOut,
  ChevronRight,
  ChevronDown,
  PanelLeftClose,
  PanelLeft,
  X,
  LucideIcon,
  Zap,
} from 'lucide-react';

interface SidebarProps {
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean | ((prev: boolean) => boolean)) => void;
  isMobileOpen: boolean;
  setIsMobileOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
}

interface NavItem {
  id: string;
  name: string;
  path: string;
  icon: LucideIcon;
  badge?: string | number;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

export default function Sidebar({
  isCollapsed,
  setIsCollapsed,
  isMobileOpen,
  setIsMobileOpen,
}: SidebarProps) {
  const context = useApp();
  const location = useLocation();
  const logout = context?.logout;
  const unreadCount = context?.notifications?.filter((n) => !n.read).length || 0;

  const navSections: NavSection[] = [
    {
      title: 'COMMAND CENTER',
      items: [
        { id: 'overview', name: 'Overview', path: '/dashboard', icon: LayoutDashboard },
      ],
    },
    {
      title: 'PIPELINES',
      items: [
        { id: 'pipelines', name: 'Recent Runs', path: '/pipelines', icon: Workflow },
        { id: 'create-pipeline', name: 'Create Pipeline', path: '/pipelines/create', icon: GitBranch },
      ],
    },
    {
      title: 'REPOSITORIES',
      items: [
        { id: 'repositories', name: 'Qubes', path: '/repositories', icon: FolderGit2 },
        { id: 'import-repository', name: 'Create Qube', path: '/create-qube', icon: FolderPlus },
      ],
    },
    {
      title: 'SECURITY OPERATIONS',
      items: [
        { id: 'vulnerabilities', name: 'Vulnerabilities', path: '/vulnerabilities', icon: ShieldAlert },
        { id: 'scan-history', name: 'Scan History', path: '/scan-history', icon: History },
        { id: 'scanners', name: 'Scanners', path: '/scanners', icon: Activity },
      ],
    },
    {
      title: 'AI REMEDIATION',
      items: [
        { id: 'remediation', name: 'Remediation Studio', path: '/remediation', icon: Bot },
        { id: 'campaigns', name: 'Campaigns', path: '/remediation/campaigns', icon: Cpu },
        { id: 'candidates', name: 'Patch Candidates', path: '/remediation/candidates', icon: FileCode },
        { id: 'ai-workflows', name: 'AI Workflows', path: '/ai-workflows', icon: Sparkles },
        { id: 'ai-models', name: 'AI Models & Quota', path: '/ai-models', icon: Zap },
      ],
    },
    {
      title: 'VERIFICATION',
      items: [
        { id: 'evidence-gate', name: 'Evidence Gate', path: '/evidence-gate', icon: Lock },
        { id: 'verification-history', name: 'Verification History', path: '/verification/history', icon: ShieldCheck },
        { id: 'regressions', name: 'Regression Monitoring', path: '/verification/regressions', icon: CheckCircle2 },
      ],
    },
    {
      title: 'DELIVERY',
      items: [
        { id: 'pull-requests', name: 'Pull Requests', path: '/pull-requests', icon: GitPullRequest },
        { id: 'delivery-history', name: 'Delivery History', path: '/delivery/history', icon: History },
      ],
    },
    {
      title: 'OBSERVABILITY',
      items: [
        { id: 'logs', name: 'Execution Logs', path: '/observability/logs', icon: Terminal },
        { id: 'service-health', name: 'Service Health', path: '/observability/health', icon: Server },
        { id: 'audit', name: 'Audit Trail', path: '/observability/audit', icon: FileText },
      ],
    },
    {
      title: 'ADMINISTRATION',
      items: [
        { id: 'settings', name: 'Settings', path: '/settings', icon: Settings },
        { id: 'integrations', name: 'Integrations', path: '/integrations', icon: SlidersHorizontal },
        { id: 'profile', name: 'Profile', path: '/profile', icon: User },
      ],
    },
  ];

  const allNavItems = navSections.flatMap((s) => s.items);
  const activeNavItem = allNavItems
    .filter((nav) => {
      if (nav.path === '/dashboard') {
        return location.pathname === '/dashboard' || location.pathname === '/';
      }
      return location.pathname === nav.path || location.pathname.startsWith(nav.path + '/');
    })
    .sort((a, b) => b.path.length - a.path.length)[0];

  const handleCloseMobile = () => {
    if (setIsMobileOpen) setIsMobileOpen(false);
  };

  return (
    <>
      {/* Mobile Backdrop */}
      <AnimatePresence>
        {isMobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleCloseMobile}
            className="fixed inset-0 z-40 bg-[#07080B]/85 backdrop-blur-sm lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Main Sidebar Shell */}
      <aside
        className={`fixed top-16 bottom-0 left-0 z-30 flex flex-col bg-[#0A0D13] border-r border-[#FF3B3B]/15 transition-all duration-300 ease-in-out lg:static lg:h-full lg:max-h-full shrink-0 overflow-hidden select-none ${
          isCollapsed ? 'w-18' : 'w-52'
        } ${isMobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Collapse Toggle Bar */}
        <div className="hidden lg:flex items-center justify-between px-4 py-2.5 border-b border-white/5 text-[11px] font-mono text-[#71717A] shrink-0">
          {!isCollapsed && <span className="font-bold tracking-wider uppercase text-white/70">NAVIGATION</span>}
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="p-1 rounded-lg text-[#71717A] hover:text-white hover:bg-white/5 transition-colors cursor-pointer ml-auto"
            title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          >
            {isCollapsed ? <PanelLeft className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        {/* Scrollable Navigation List */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-4 space-y-6 custom-scrollbar">
          {navSections.map((section) => (
            <div key={section.title} className="space-y-1">
              {!isCollapsed && (
                <div className="px-3 pb-1 text-[10px] font-mono font-black tracking-wider text-[#52525B] uppercase">
                  {section.title}
                </div>
              )}

              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeNavItem ? activeNavItem.id === item.id : false;

                  return (
                    <NavLink
                      key={item.id}
                      to={item.path}
                      onClick={handleCloseMobile}
                      className={`group flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all duration-150 relative ${
                        isActive
                          ? 'bg-gradient-to-r from-[#FF3B3B]/20 to-red-950/30 text-white border border-[#FF3B3B]/35 shadow-[0_0_15px_rgba(255,59,59,0.15)] font-bold'
                          : 'text-[#8E939E] hover:text-white hover:bg-[#121620]/80'
                      }`}
                      title={isCollapsed ? item.name : undefined}
                    >
                      {/* Active Indicator Strip */}
                      {isActive && (
                        <div className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-[#FF3B3B] rounded-r-full shadow-[0_0_8px_#FF3B3B]" />
                      )}

                      <Icon
                        className={`w-4 h-4 shrink-0 transition-colors ${
                          isActive ? 'text-[#FF3B3B]' : 'text-[#71717A] group-hover:text-white'
                        }`}
                      />

                      {!isCollapsed && (
                        <span className="truncate flex-1 tracking-normal">{item.name}</span>
                      )}

                      {!isCollapsed && item.badge && (
                        <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold bg-[#FF3B3B]/20 text-[#FF3B3B] border border-[#FF3B3B]/30">
                          {item.badge}
                        </span>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Bottom User / Session Bar */}
        <div className="p-3 border-t border-white/5 bg-[#07080B]/60 shrink-0">
          <button
            onClick={() => logout && logout()}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold text-[#8E939E] hover:text-rose-400 hover:bg-rose-950/20 transition-colors cursor-pointer ${
              isCollapsed ? 'justify-center' : ''
            }`}
            title="Sign Out"
          >
            <LogOut className="w-4 h-4 shrink-0 text-rose-500" />
            {!isCollapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>
    </>
  );
}
