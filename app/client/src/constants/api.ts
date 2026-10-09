const rawServerUrl =
  import.meta.env.VITE_SEVER_URL ||
  import.meta.env.VITE_SERVER_URL ||
  'http://localhost:8081/api';

const rawVersion = import.meta.env.VITE_VERSION || 'v1';

const cleanServerUrl = rawServerUrl.replace(/\/+$/, '');
const cleanVersion = rawVersion.replace(/^\/+/, '').replace(/\/+$/, '');

export const API_BASE_URL = `${cleanServerUrl}/${cleanVersion}` as const;