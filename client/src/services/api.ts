import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { tokenStorage } from '@/utils/storage';
import type { ApiResponse } from '@/types/auth';

function resolveApiBaseUrl(): string {
  const raw = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
  if (!raw) {
    return '/api/v1';
  }
  if (/^https?:\/\//i.test(raw) && !raw.endsWith('/api/v1')) {
    return `${raw}/api/v1`;
  }
  return raw;
}

const API_BASE_URL = resolveApiBaseUrl();

type RetriableConfig = InternalAxiosRequestConfig & { _retry?: boolean };

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 45000,
  headers: {
    'Content-Type': 'application/json',
  },
});

let sessionExpiredHandler: (() => void) | null = null;

export function setSessionExpiredHandler(handler: (() => void) | null) {
  sessionExpiredHandler = handler;
}

// Single-flight refresh queue so parallel 401s share one refresh request
let isRefreshing = false;
let refreshQueue: Array<{
  resolve: (token: string) => void;
  reject: (err: unknown) => void;
}> = [];

const flushQueue = (error: unknown, newToken: string | null) => {
  refreshQueue.forEach(({ resolve, reject }) => {
    if (error || !newToken) reject(error);
    else resolve(newToken);
  });
  refreshQueue = [];
};

apiClient.interceptors.request.use((config) => {
  const token = tokenStorage.getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => {
    if (typeof response.data === 'string' && response.data.trimStart().startsWith('<!doctype html>')) {
      return Promise.reject(
        new Error(
          'API request reached the frontend HTML instead of the backend. Set VITE_API_URL in Vercel to your Render backend URL.'
        )
      );
    }
    return response;
  },
  async (error: AxiosError) => {
    const original = error.config as RetriableConfig | undefined;
    const status = error.response?.status;
    const url = original?.url || '';

    const isAuthRoute =
      url.includes('/auth/login') ||
      url.includes('/auth/register') ||
      url.includes('/auth/refresh') ||
      url.includes('/auth/logout');

    if (status === 401 && original && !original._retry && !isAuthRoute) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          refreshQueue.push({
            resolve: (newToken: string) => {
              original.headers.Authorization = `Bearer ${newToken}`;
              resolve(apiClient(original));
            },
            reject,
          });
        });
      }

      original._retry = true;
      isRefreshing = true;

      try {
        const storedRefresh = tokenStorage.getRefreshToken();
        const refreshRes = await axios.post<ApiResponse<{ accessToken: string; refreshToken: string }>>(
          `${API_BASE_URL}/auth/refresh`,
          storedRefresh ? { refreshToken: storedRefresh } : {},
          { withCredentials: true, timeout: 30000 }
        );

        const { accessToken, refreshToken } = refreshRes.data.data;
        tokenStorage.setAccessToken(accessToken);
        if (refreshToken) tokenStorage.setRefreshToken(refreshToken);

        flushQueue(null, accessToken);
        original.headers.Authorization = `Bearer ${accessToken}`;
        return apiClient(original);
      } catch (refreshError) {
        flushQueue(refreshError, null);
        tokenStorage.clear();
        sessionExpiredHandler?.();
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export { API_BASE_URL };
