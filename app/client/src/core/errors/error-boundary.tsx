// JQube — Enterprise Error Boundary (TSX)
// Robust error boundary providing both application-level crash recovery and isolated feature-level fault tolerance.

import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import ErrorPage from './error-page';

export interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
  variant?: 'page' | 'feature';
  featureName?: string;
  onReset?: () => void;
}

export interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export default class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Log diagnostics in non-production for debugging
    if (import.meta.env.DEV) {
      console.error(`[ErrorBoundary:${this.props.featureName || 'App'}]`, error, info.componentStack);
    }
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      if (this.props.variant === 'feature') {
        return (
          <div className="p-6 rounded-2xl bg-[#0F131A] border border-[#FF3B3B]/30 shadow-xl flex flex-col items-center justify-center text-center space-y-3 font-sans my-4">
            <div className="w-12 h-12 rounded-xl bg-[#FF3B3B]/10 border border-[#FF3B3B]/25 flex items-center justify-center text-[#FF3B3B]">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-white">
                {this.props.featureName ? `${this.props.featureName} Encountered an Issue` : 'Component Rendering Error'}
              </h4>
              <p className="text-xs text-[#71717A] max-w-md">
                This isolated section failed to load, but the rest of JQube continues to operate normally.
              </p>
            </div>
            <button
              type="button"
              onClick={this.handleReset}
              className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#121620] hover:bg-[#FF3B3B] border border-[#FF3B3B]/35 hover:border-[#FF3B3B] text-xs font-mono font-bold text-white transition-all cursor-pointer shadow-md"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#FF3B3B] hover:text-white" />
              <span>Retry Section</span>
            </button>
          </div>
        );
      }

      return (
        <ErrorPage
          code="500"
          title="Unexpected Application Error"
          description="A critical error occurred while rendering the page. Your active session remains secure."
        />
      );
    }

    return this.props.children;
  }
}
