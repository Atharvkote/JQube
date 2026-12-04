// JQube — Centralized Notification API
// Standardized wrapper around Sonner providing predictable toast feedback across all DevSecOps features.

import { toast } from 'sonner';

export interface NotifyAction {
  label: string;
  onClick: (event: React.MouseEvent<HTMLButtonElement, MouseEvent>) => void;
}

export interface NotifyOptions {
  description?: string;
  duration?: number;
  id?: string | number;
  action?: NotifyAction;
  cancel?: NotifyAction;
  onDismiss?: () => void;
  onAutoClose?: () => void;
  icon?: React.ReactNode;
}

export interface PromiseNotificationMessages<T = unknown> {
  loading: string;
  success: string | ((data: T) => string);
  error: string | ((error: unknown) => string);
  description?: string | ((data: T) => string);
}

/**
 * Standard durations for user feedback toasts:
 * - Success: 3500ms
 * - Info: 4000ms
 * - Warning: 5000ms
 * - Error: 6000ms
 * - Loading: Persistent (Infinity)
 */
const DEFAULT_DURATIONS = {
  success: 3500,
  info: 4000,
  warning: 5000,
  error: 6000,
  loading: Infinity,
} as const;

/**
 * Extracts a safe error message string from unknown error types without leaking raw stack traces.
 */
export function extractErrorMessage(error: unknown, fallback: string = 'An unexpected error occurred'): string {
  if (typeof error === 'string') return error;
  if (!error) return fallback;

  const errObj = error as Record<string, unknown>;
  const response = errObj.response as Record<string, unknown> | undefined;
  const data = response?.data as Record<string, unknown> | undefined;

  if (typeof data?.message === 'string' && data.message.trim().length > 0) {
    return data.message;
  }
  if (typeof data?.error === 'string' && data.error.trim().length > 0) {
    return data.error;
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  if (typeof errObj.message === 'string' && errObj.message.trim().length > 0) {
    return errObj.message;
  }

  return fallback;
}

export const notify = {
  /**
   * Display a success feedback toast for confirmed mutations.
   */
  success(message: string, options?: NotifyOptions): string | number {
    return toast.success(message, {
      duration: options?.duration ?? DEFAULT_DURATIONS.success,
      description: options?.description,
      id: options?.id,
      action: options?.action,
      cancel: options?.cancel,
      onDismiss: options?.onDismiss,
      onAutoClose: options?.onAutoClose,
      icon: options?.icon,
    });
  },

  /**
   * Display an actionable error toast for failed user-triggered operations.
   */
  error(message: string, options?: NotifyOptions): string | number {
    return toast.error(message, {
      duration: options?.duration ?? DEFAULT_DURATIONS.error,
      description: options?.description,
      id: options?.id,
      action: options?.action,
      cancel: options?.cancel,
      onDismiss: options?.onDismiss,
      onAutoClose: options?.onAutoClose,
      icon: options?.icon,
    });
  },

  /**
   * Display a warning toast for non-fatal conditions requiring user attention.
   */
  warning(message: string, options?: NotifyOptions): string | number {
    return toast.warning(message, {
      duration: options?.duration ?? DEFAULT_DURATIONS.warning,
      description: options?.description,
      id: options?.id,
      action: options?.action,
      cancel: options?.cancel,
      onDismiss: options?.onDismiss,
      onAutoClose: options?.onAutoClose,
      icon: options?.icon,
    });
  },

  /**
   * Display an informational toast for meaningful operational events.
   */
  info(message: string, options?: NotifyOptions): string | number {
    return toast.info(message, {
      duration: options?.duration ?? DEFAULT_DURATIONS.info,
      description: options?.description,
      id: options?.id,
      action: options?.action,
      cancel: options?.cancel,
      onDismiss: options?.onDismiss,
      onAutoClose: options?.onAutoClose,
      icon: options?.icon,
    });
  },

  /**
   * Display a persistent loading indicator for pending asynchronous operations.
   */
  loading(message: string, options?: NotifyOptions): string | number {
    return toast.loading(message, {
      duration: options?.duration ?? DEFAULT_DURATIONS.loading,
      description: options?.description,
      id: options?.id,
      action: options?.action,
      cancel: options?.cancel,
      onDismiss: options?.onDismiss,
      onAutoClose: options?.onAutoClose,
      icon: options?.icon,
    });
  },

  /**
   * Bind an asynchronous Promise to automatic loading, success, and error toasts.
   */
  promise<T>(
    promise: Promise<T> | (() => Promise<T>),
    messages: PromiseNotificationMessages<T>,
    options?: NotifyOptions
  ): ReturnType<typeof toast.promise> {
    const p = typeof promise === 'function' ? promise() : promise;
    return toast.promise(p, {
      loading: messages.loading,
      success: (data: T) => {
        const msg = typeof messages.success === 'function' ? messages.success(data) : messages.success;
        return msg;
      },
      error: (err: unknown) => {
        const msg = typeof messages.error === 'function' ? messages.error(err) : extractErrorMessage(err, messages.error);
        return msg;
      },
      description: messages.description ? (data: T) => (typeof messages.description === 'function' ? messages.description(data) : messages.description) : options?.description,
      id: options?.id,
      duration: options?.duration ?? DEFAULT_DURATIONS.success,
      action: options?.action,
      cancel: options?.cancel,
    });
  },

  /**
   * Programmatically dismiss an active toast by ID, or all toasts if no ID is passed.
   */
  dismiss(id?: string | number): void {
    toast.dismiss(id);
  },
};

export default notify;
