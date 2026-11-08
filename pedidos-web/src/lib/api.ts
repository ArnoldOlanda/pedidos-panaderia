import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { getOrCreateDeviceId } from './device';
import { useAuth } from '../store/auth';

export const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  config.headers = config.headers ?? {};
  config.headers['X-Device-Id'] = getOrCreateDeviceId();
  return config;
});

/**
 * The endpoints that answer 401 without meaning "your session is gone":
 * they are the ones a visitor uses before having a session at all.
 */
const ENDPOINTS_WITHOUT_SESSION = [
  '/auth/login',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/invitations/accept',
];

/**
 * The single place where an expired session is handled.
 *
 * A 401 on a request that needed a session means the session is gone: the
 * local context is dropped and the user is sent to the login page. The
 * pages do not have to repeat this, and the message is the same everywhere.
 */
api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (error instanceof AxiosError && error.response?.status === 401) {
      const url = error.config?.url ?? '';
      const isPreSession = ENDPOINTS_WITHOUT_SESSION.some((path) => url.includes(path));
      const state = useAuth.getState();
      // Only when there was a session to lose: the bootstrap asks `/auth/me`
      // for an anonymous visitor too, and that 401 is not an expiry.
      if (!isPreSession && state.status === 'authenticated') {
        state.expireSession();
      }
    }
    return Promise.reject(error);
  },
);

export interface ApiError {
  status: number;
  message: string;
}

export function toApiError(err: unknown): ApiError {
  if (err instanceof AxiosError) {
    return {
      status: err.response?.status ?? 0,
      message: (err.response?.data as { message?: string })?.message ?? err.message,
    };
  }
  return { status: 0, message: String(err) };
}
