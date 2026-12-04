// JQube — Centralized Core Axios Client Instance (TS)
// Includes token injection, security redaction, and strict 401/403 separation.

import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { API_BASE_URL } from '@/app/config/environment';
import { notify } from '@/shared/utils/notifications';

// Flag to guard against duplicate logout / redirect cascades
let isLoggingOut = false;

// create configured axios instance
export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
});

// Sensitive field keys that must never be logged or exposed
const SENSITIVE_FIELDS = ['password', 'token', 'authorization', 'secret', 'verificationcode', 'apikey'];

export function sanitizeData(data: unknown): unknown {
  if (!data || typeof data !== 'object') return data;
  if (Array.isArray(data)) return data.map(sanitizeData);
  const copy: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
    if (SENSITIVE_FIELDS.some((s) => k.toLowerCase().includes(s))) {
      copy[k] = '[REDACTED]';
    } else if (typeof v === 'object' && v !== null) {
      copy[k] = sanitizeData(v);
    } else {
      copy[k] = v;
    }
  }
  return copy;
}

// Request interceptor to attach JWT token securely
api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = localStorage.getItem('jqube_auth_token');
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error: AxiosError) => Promise.reject(error)
);

// Response interceptor: strict separation between 401 (Auth Expired) and 403 (Forbidden)
api.interceptors.response.use(
  (response) => response,
  (error: AxiosError<any>) => {
    if (!error.response) {
      // Network or connection failure
      return Promise.reject(error);
    }

    const { status, config } = error.response;
    const url = config?.url || '';
    const isAuthLoginOrRegister = url.includes('/auth/login') || url.includes('/auth/register');

    if (status === 401 && !isAuthLoginOrRegister) {
      if (!isLoggingOut) {
        isLoggingOut = true;
        localStorage.removeItem('jqube_auth_token');
        localStorage.removeItem('jqube_user');

        window.dispatchEvent(
          new CustomEvent('jqube:auth-expired', {
            detail: {
              url: config?.url,
              timestamp: Date.now(),
              message: 'Your authentication session has expired. Please log in again.',
            },
          })
        );

        if (!window.location.pathname.startsWith('/auth')) {
          window.location.href = '/auth';
        }

        setTimeout(() => {
          isLoggingOut = false;
        }, 3000);
      }
    } else if (status === 403) {
      notify.error('Permission Denied', {
        id: 'permission-denied',
        description: 'You do not have administrative authorization to execute this operation.',
      });
    }

    return Promise.reject(error);
  }
);

export default api;
