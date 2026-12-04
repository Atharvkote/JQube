// JQube — Global Application Toaster
// Single mount instance providing themed Sonner toast notifications in obsidian surfaces with cyber red accents.
// Configured with fixed 460px width and compact height (maximum 2 lines) per design specifications.

import React from 'react';
import { Toaster as SonnerToaster } from 'sonner';
import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  Loader2,
} from 'lucide-react';
import { FaTerminal } from 'react-icons/fa';

export function AppToaster() {
  return (
    <SonnerToaster
      position="top-right"
      theme="dark"
      // closeButton={true}
      richColors={false}
      expand={true}
      duration={4500}
      visibleToasts={5}
      style={{
        '--width': '460px',
      } as React.CSSProperties}
      icons={{
        success: <FaTerminal className="w-4 h-4 text-red-500 shrink-0" />,
        error: <FaTerminal className="w-4 h-4 text-red-500 shrink-0" />,
        warning: <FaTerminal className="w-4 h-4 text-red-500 shrink-0" />,
        info: <FaTerminal className="w-4 h-4 text-red-500 shrink-0" />,
        loading: <Loader2 className="w-4 h-4 text-red-500 animate-spin shrink-0" />,
      }}
      toastOptions={{
        style: {
          width: '460px',
          maxWidth: 'calc(100vw - 32px)',
          minHeight: '42px',
          maxHeight: '56px',
          background: 'linear-gradient(135deg, rgba(24, 7, 7, 0.96) 0%, rgba(10, 3, 3, 0.98) 100%)',
          border: '1px solid rgba(185, 28, 28, 0.7)',
          borderRadius: '10px',
          boxShadow: '0 0 25px rgba(255, 59, 59, 0.2), 0 10px 30px rgba(0, 0, 0, 0.85)',
          color: '#FFFFFF',
          fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
          fontSize: '12px',
          fontWeight: 600,
          padding: '8px 20px',
          letterSpacing: '0.02em',
          backdropFilter: 'blur(12px)',
        },
        className: 'jqube-toast',
      }}
    />
  );
}

export default AppToaster;
