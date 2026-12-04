// JQube — Centralized Application API Error Structure (TS)
// Strict typed error schema ensuring internal details / stack traces are never exposed to end-users.

export interface ApiFieldError {
  field: string;
  message: string;
  rejectedValue?: unknown;
}

export interface AppApiErrorOptions {
  status?: number;
  code?: string;
  userMessage: string;
  fieldErrors?: ApiFieldError[];
  originalCause?: unknown;
}

export class AppApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly userMessage: string;
  public readonly fieldErrors?: ApiFieldError[];
  public readonly originalCause?: unknown;

  constructor(options: AppApiErrorOptions) {
    super(options.userMessage);
    this.name = 'AppApiError';
    this.status = options.status ?? 500;
    this.code = options.code ?? 'INTERNAL_ERROR';
    this.userMessage = options.userMessage;
    this.fieldErrors = options.fieldErrors;
    this.originalCause = options.originalCause;

    Object.setPrototypeOf(this, AppApiError.prototype);
  }
}

/**
 * Parses unknown backend or Axios errors into a clean, sanitized user-facing string.
 * Strips out stack traces, internal server class names, and raw technical dumps.
 */
export function extractUserSafeErrorMessage(error: unknown, fallback: string = 'An unexpected error occurred'): string {
  if (error instanceof AppApiError) {
    return error.userMessage;
  }

  if (error && typeof error === 'object') {
    const anyErr = error as any;
    if (anyErr.response?.data?.message && typeof anyErr.response.data.message === 'string') {
      const msg: string = anyErr.response.data.message;
      if (msg.includes('Exception') || msg.includes('org.springframework') || msg.includes('Trace')) {
        return fallback;
      }
      return msg;
    }
    if (anyErr.message && typeof anyErr.message === 'string') {
      if (anyErr.message.includes('Network Error')) {
        return 'Network connection to JQube security backend failed. Please check your connectivity.';
      }
      return anyErr.message;
    }
  }

  return fallback;
}
