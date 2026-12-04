import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import ErrorBoundary from '../error-boundary';

const ProblemChild = ({ shouldThrow }: { shouldThrow?: boolean }) => {
  if (shouldThrow) {
    throw new Error('Test Explosion');
  }
  return <div>Healthy Child Content</div>;
};

describe('ErrorBoundary', () => {
  it('renders children when no error occurs', () => {
    render(
      <ErrorBoundary>
        <ProblemChild shouldThrow={false} />
      </ErrorBoundary>
    );

    expect(screen.getByText('Healthy Child Content')).toBeInTheDocument();
  });

  it('renders feature fallback card when a child crashes in feature mode', () => {
    // Suppress React boundary console.error during expected throw
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ErrorBoundary variant="feature" featureName="Pipeline Inspector">
        <ProblemChild shouldThrow={true} />
      </ErrorBoundary>
    );

    expect(screen.getByText('Pipeline Inspector Encountered an Issue')).toBeInTheDocument();
    expect(screen.getByText('This isolated section failed to load, but the rest of JQube continues to operate normally.')).toBeInTheDocument();
    expect(screen.getByText('Retry Section')).toBeInTheDocument();

    consoleSpy.mockRestore();
  });

  it('calls onReset and attempts recovery when retry button is clicked', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onResetMock = vi.fn();

    render(
      <ErrorBoundary variant="feature" featureName="Code Editor" onReset={onResetMock}>
        <ProblemChild shouldThrow={true} />
      </ErrorBoundary>
    );

    const retryBtn = screen.getByText('Retry Section');
    fireEvent.click(retryBtn);

    expect(onResetMock).toHaveBeenCalledTimes(1);
    consoleSpy.mockRestore();
  });

  it('renders custom fallback element when provided', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ErrorBoundary fallback={<div>Custom Crash View</div>}>
        <ProblemChild shouldThrow={true} />
      </ErrorBoundary>
    );

    expect(screen.getByText('Custom Crash View')).toBeInTheDocument();
    consoleSpy.mockRestore();
  });
});
