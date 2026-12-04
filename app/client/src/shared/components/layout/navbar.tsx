// JQube — Enterprise DevSecOps Top Navigation Bar (TSX)
// Clean-slate rebuild with logo, global search, platform health indicator, notifications, and user account menu.

import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useApp } from '@/hooks';
import logo from '@/assets/logo.png';
import {
  Bell,
  Search,
  Menu,
  User,
  LogOut,
  Settings,
  Shield,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  Command,
  Activity,
  Layers,
  Workflow,
  ExternalLink,
  Check,
  AlertCircle,
  Terminal,
} from 'lucide-react';
import { FaGithub, FaServer } from 'react-icons/fa';

interface NavbarProps {
  isMobileOpen?: boolean;
  setIsMobileOpen?: (open: boolean | ((prev: boolean) => boolean)) => void;
  isCollapsed?: boolean;
  setIsCollapsed?: (collapsed: boolean | ((prev: boolean) => boolean)) => void;
}

export default function Navbar({ setIsMobileOpen }: NavbarProps) {
  const navigate = useNavigate();
  const context = useApp();

  const user = context?.user || {
    username: 'Security Operator',
    email: 'admin@jqube.io',
    role: 'DevSecOps Lead',
  };

  const notifications = context?.notifications || [];
  const unreadCount = notifications.filter((n) => !n.read).length;
  const logout = context?.logout;
  const avatarUrl =
    context?.githubProfile?.avatarUrl ||
    context?.user?.avatarUrl ||
    context?.user?.avatar ||
    '';

  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showNotificationsMenu, setShowNotificationsMenu] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [avatarLoadError, setAvatarLoadError] = useState(false);

  useEffect(() => {
    setAvatarLoadError(false);
  }, [avatarUrl]);

  const profileRef = useRef<HTMLDivElement>(null);
  const notificationRef = useRef<HTMLDivElement>(null);

  // Close menus on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setShowProfileMenu(false);
      }
      if (notificationRef.current && !notificationRef.current.contains(e.target as Node)) {
        setShowNotificationsMenu(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header className="h-16 bg-[#0A0D13]/95 border-b border-[#FF3B3B]/20 backdrop-blur-xl px-4 sm:px-6 flex items-center justify-between sticky top-0 z-40 select-none shadow-md">
      {/* Left: Mobile Toggle & Brand Logo */}
      <div className="flex items-center gap-3 sm:gap-4">
        <button
          onClick={() => setIsMobileOpen && setIsMobileOpen((prev) => !prev)}
          className="p-2 text-[#71717A] hover:text-white lg:hidden rounded-lg hover:bg-white/5 transition-colors cursor-pointer"
          aria-label="Toggle Navigation Drawer"
        >
          <Menu className="w-5 h-5" />
        </button>

        <Link to="/dashboard" className="flex items-center gap-2.5 group">
          <img
            src={logo}
            alt="JQube"
            className="h-8 w-auto object-contain transition-transform group-hover:scale-105"
          />
          <div className="hidden sm:flex flex-col">
            <span className="text-xs font-black tracking-widest text-white uppercase font-mono leading-none">
              JQUBE
            </span>
            <span className="text-[9px] font-mono font-bold text-[#FF3B3B] leading-none mt-0.5 tracking-wider">
              PIPELINE DEVSECOPS
            </span>
          </div>
        </Link>
      </div>

      {/* Center: Global Search & Command Bar */}
      <div className="hidden md:flex items-center flex-1 max-w-md mx-6">
        <div className="relative w-full">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#71717A]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search pipelines, repositories, CVEs, or campaigns... (Cmd+K)"
            className="w-full bg-[#05070A] border border-white/10 rounded-xl pl-9 pr-12 py-2 text-xs text-white placeholder-[#52525B] focus:outline-none focus:border-[#FF3B3B] focus:ring-1 focus:ring-[#FF3B3B] transition-all font-mono"
          />
          <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-[10px] text-[#71717A] font-mono">
            <Command className="w-3 h-3" />
            <span>K</span>
          </div>
        </div>
      </div>

      {/* Right: Platform Health, Notifications, Profile */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Live Topology Health Pill */}
        <div
          onClick={() => navigate('/observability/health')}
          className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-sm bg-gradient-to-r from-[#10B981]/20 to-emerald-900/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold backdrop-blur-md shadow-[0_0_15px_rgba(16,185,129,0.18)] cursor-pointer hover:border-emerald-500/50 hover:shadow-[0_0_18px_rgba(16,185,129,0.28)] transition-all"
          title="All Platform Services Healthy"
        >
          <FaServer className="w-3.5 h-3.5 shrink-0 text-emerald-400 animate-pulse" />
          <span className=" text-xs tracking-tight text-white">
            SERVICES: UP
          </span>
        </div>

        {/* Notifications Dropdown */}
        <div className="relative" ref={notificationRef}>
          <button
            onClick={() => setShowNotificationsMenu(!showNotificationsMenu)}
            className="p-2 rounded-xl text-[#71717A] hover:text-white hover:bg-white/5 transition-colors relative cursor-pointer"
            title="Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-[#FF3B3B] rounded-full shadow-[0_0_8px_#FF3B3B]" />
            )}
          </button>

          <AnimatePresence>
            {showNotificationsMenu && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.95 }}
                transition={{ duration: 0.15 }}
                className="absolute right-0 mt-2 w-80 bg-[#121620] border border-[#FF3B3B]/25 rounded-2xl shadow-2xl p-4 z-50 backdrop-blur-2xl space-y-3"
              >
                <div className="flex items-center justify-between pb-2 border-b border-white/10">
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider font-mono">
                    Notifications
                  </h4>
                  <span className="text-[10px] text-[#71717A] font-mono">
                    {unreadCount} unread
                  </span>
                </div>

                <div className="max-h-60 overflow-y-auto space-y-2 custom-scrollbar">
                  {notifications.length === 0 ? (
                    <div className="text-center py-6 text-xs text-[#71717A]">
                      No new notifications
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        className="p-2.5 bg-[#0A0D13] border border-white/5 rounded-xl space-y-1 hover:border-[#FF3B3B]/30 transition-colors"
                      >
                        <div className="text-xs font-semibold text-white">{n.title}</div>
                        <div className="text-[11px] text-[#8E939E] leading-snug">{n.message}</div>
                      </div>
                    ))
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* User Profile Menu */}
        <div className="relative" ref={profileRef}>
          <button
            onClick={() => setShowProfileMenu(!showProfileMenu)}
            className="flex items-center gap-2.5 p-1 sm:px-2 sm:py-1 rounded-xl hover:bg-white/5 transition-colors cursor-pointer border border-transparent hover:border-white/10"
          >
            <div className="w-8 h-8 rounded-lg overflow-hidden bg-gradient-to-tr from-[#FF3B3B] to-red-800 flex items-center justify-center text-white font-bold text-xs shadow-[0_0_12px_rgba(255,59,59,0.3)]">
              {avatarUrl && !avatarLoadError ? (
                <img
                  src={avatarUrl}
                  alt={user.username || 'User avatar'}
                  onError={() => setAvatarLoadError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                user.username?.charAt(0).toUpperCase() || 'U'
              )}
            </div>
            <div className="hidden sm:flex flex-col text-left">
              <span className="text-xs font-bold text-white leading-none">
                {user.username}
              </span>
              <span className="text-[10px] font-mono text-[#71717A] leading-none mt-1">
                {user.role || 'DevSecOps Operator'}
              </span>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-[#71717A] hidden sm:inline" />
          </button>

          <AnimatePresence>
            {showProfileMenu && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.95 }}
                transition={{ duration: 0.15 }}
                className="absolute right-0 mt-2 w-56 bg-[#121620] border border-[#FF3B3B]/25 rounded-2xl shadow-2xl p-2 z-50 backdrop-blur-2xl space-y-1 text-xs"
              >
                <div className="px-3 py-2 border-b border-white/10 mb-1">
                  <div className="font-bold text-white truncate">{user.username}</div>
                  <div className="text-[10px] text-[#71717A] font-mono truncate">{user.email}</div>
                </div>

                <Link
                  to="/profile"
                  onClick={() => setShowProfileMenu(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-[#A1A1AA] hover:text-white hover:bg-white/5 transition-colors"
                >
                  <User className="w-4 h-4 text-[#71717A]" />
                  <span>Operator Profile</span>
                </Link>

                <Link
                  to="/settings"
                  onClick={() => setShowProfileMenu(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-[#A1A1AA] hover:text-white hover:bg-white/5 transition-colors"
                >
                  <Settings className="w-4 h-4 text-[#71717A]" />
                  <span>Platform Settings</span>
                </Link>

                <div className="pt-1 border-t border-white/5">
                  <button
                    onClick={() => {
                      setShowProfileMenu(false);
                      if (logout) logout();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-rose-400 hover:bg-rose-950/20 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4 text-rose-500" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}
