// JQube — AppLayout Component (TSX)

import React, { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import Sidebar from './sidebar';
import Navbar from './navbar';

interface AppLayoutProps {
  children?: React.ReactNode;
}

export default function AppLayout({ children }: AppLayoutProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const location = useLocation();

  // Disable sidebar and navbar when the Remediation Studio IDE editor is opened for a target repository
  const searchParams = new URLSearchParams(location.search);
  const isStudioOpen =
    (location.pathname === '/remediation' ||
      location.pathname.startsWith('/remediation/') ||
      location.pathname.startsWith('/ai-remediation')) &&
    Boolean(searchParams.get('qubeId') || searchParams.get('repo') || location.pathname.split('/')[2]);

  if (isStudioOpen) {
    return (
      <div className="h-screen w-screen bg-[#06080F] text-white overflow-hidden font-sans">
        {children || <Outlet />}
      </div>
    );
  }

  return (
    <div className="h-screen w-screen bg-[#07080B] text-white flex flex-col font-sans selection:bg-[#FF3B3B] selection:text-white overflow-hidden">
      <Navbar
        isCollapsed={isCollapsed}
        setIsCollapsed={setIsCollapsed}
        isMobileOpen={isMobileOpen}
        setIsMobileOpen={setIsMobileOpen}
      />

      <div className="flex flex-1 min-h-0 min-w-0 overflow-hidden">
        <Sidebar
          isCollapsed={isCollapsed}
          setIsCollapsed={setIsCollapsed}
          isMobileOpen={isMobileOpen}
          setIsMobileOpen={setIsMobileOpen}
        />
        <motion.main
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 lg:px-6 py-6 custom-scrollbar bg-[#07080B] relative z-20"
        >
          <div className="max-w-[1400px] mx-auto w-full space-y-6">
            {children || <Outlet />}
          </div>
        </motion.main>
      </div>
    </div>
  );
}
