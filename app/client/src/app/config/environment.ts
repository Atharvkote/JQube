// JQube — Centralized Environment & Runtime Configuration

const rawServerUrl =
  import.meta.env.VITE_SERVER_URL ||
  import.meta.env.VITE_SEVER_URL ||
  'http://localhost:8081/api';

const rawVersion = import.meta.env.VITE_VERSION || 'v1';

const cleanServerUrl = rawServerUrl.replace(/\/+$/, '');
const cleanVersion = rawVersion.replace(/^\/+/, '').replace(/\/+$/, '');

export const API_BASE_URL = `${cleanServerUrl}/${cleanVersion}` as const;

export const ENV = {
  IS_DEV: import.meta.env.DEV,
  IS_PROD: import.meta.env.PROD,
  SERVER_URL: cleanServerUrl,
  API_VERSION: cleanVersion,
  API_BASE_URL,
  ENABLE_DEV_MOCKS: import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEV_MOCKS === 'true',
} as const;

export default ENV;
