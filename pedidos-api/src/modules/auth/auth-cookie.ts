import type { ConfigService } from '@nestjs/config';
import type { Response } from 'express';

/**
 * The cookie that carries the session token.
 */
export const AUTH_COOKIE_NAME = 'auth_token';

export interface AuthCookieOptions {
  httpOnly: boolean;
  sameSite: 'lax';
  secure: boolean;
  path: string;
}

/**
 * The flags of the session cookie.
 *
 * `sameSite` is `lax` in every environment, not just development. `none` is
 * only needed when the SPA lives on a different origin than the API — which
 * was the plan when this was written (Netlify + Railway). Deploying as a
 * single service means every request is same-origin, so `lax` still carries
 * the session, while `none` would also attach it to requests from any other
 * site.
 */
export function authCookieOptions(isProd: boolean): AuthCookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    path: '/',
  };
}

/**
 * Whether the process runs in production, which decides the `secure` flag of
 * the cookie.
 */
export function isProduction(config: ConfigService): boolean {
  return config.get<string>('NODE_ENV') === 'production';
}

/**
 * Sets the session cookie.
 */
export function setAuthCookie(
  res: Response,
  token: string,
  isProd: boolean,
  maxAge: number,
): void {
  res.cookie(AUTH_COOKIE_NAME, token, {
    ...authCookieOptions(isProd),
    maxAge,
  });
}

/**
 * Removes the session cookie. The flags have to match the ones the cookie
 * was set with, or the browser keeps the original one.
 */
export function clearAuthCookie(res: Response, isProd: boolean): void {
  res.clearCookie(AUTH_COOKIE_NAME, authCookieOptions(isProd));
}
