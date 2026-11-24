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
 * either the visitor uses them before having a session at all, or the 401
 * answers something else (a wrong code, a wrong password).
 */
const ENDPOINTS_WITHOUT_SESSION = [
  '/auth/login',
  // The registration is public: a failure there says something about the
  // data, never that a session is gone.
  '/auth/register',
  '/auth/forgot-password',
  '/auth/reset-password',
  // The code of the authenticator app can simply be wrong: a 401 here means
  // "the code did not match", not "your session is gone". Without this the
  // login screen would be wiped on every mistyped digit.
  '/auth/2fa/verify',
  // Activating the second factor asks for the password: a 401 here means
  // "that password did not match", so the person has to be able to read the
  // message and try again instead of being thrown back to the login screen.
  '/auth/2fa/enable',
  // Turning the second factor off asks for the password: same as above, a
  // 401 here means "that password did not match", not "your session is
  // gone". Without this, a typo in the password would log the person out.
  '/auth/2fa/disable',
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

/**
 * The message of the server, as text.
 *
 * The validation of the API answers with a list of messages when more than
 * one thing is wrong, so the list is joined here: a screen that shows it
 * always has a string to show.
 */
function errorMessage(raw: unknown): string | undefined {
  if (typeof raw === 'string') {
    return raw.trim() ? raw : undefined;
  }
  if (Array.isArray(raw)) {
    const parts = raw.filter(
      (part): part is string => typeof part === 'string' && part.trim().length > 0,
    );
    return parts.length > 0 ? parts.join(' ') : undefined;
  }
  return undefined;
}

export function toApiError(err: unknown): ApiError {
  if (err instanceof AxiosError) {
    const raw = (err.response?.data as { message?: unknown } | undefined)?.message;
    return {
      status: err.response?.status ?? 0,
      message: errorMessage(raw) ?? err.message,
    };
  }
  return { status: 0, message: String(err) };
}
