import { Throttle } from '@nestjs/throttler';

/**
 * The limit of the credential endpoints: a few attempts per minute and per
 * address. It is deliberately much stricter than the global limit, because
 * these are the endpoints a brute force attacks.
 *
 * The value is higher than the classic "5 per minute" because the tracker
 * is the address, and a small business shares one address: the employees of
 * an office behind the same NAT would lock each other out.
 */
export const AUTH_RATE_LIMIT_MAX = 10;
export const AUTH_RATE_LIMIT_TTL_MS = 60_000;

function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * The stricter limit for the endpoints that take a credential.
 *
 * The values are read on every request instead of at boot: the throttler
 * options accept a resolver, and that keeps the limits configurable from the
 * environment without rebuilding the application.
 */
export function AuthRateLimit(): MethodDecorator & ClassDecorator {
  return Throttle({
    default: {
      limit: () => envInt('AUTH_RATE_LIMIT_MAX', AUTH_RATE_LIMIT_MAX),
      ttl: () => envInt('AUTH_RATE_LIMIT_TTL_MS', AUTH_RATE_LIMIT_TTL_MS),
    },
  });
}
