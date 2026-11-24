import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuthEvent } from './auth-event.entity';

/** The event to write in the audit trail. */
export interface AuthAuditEvent {
  userId?: string | null;
  email?: string | null;
  event: string;
  ip?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown>;
}

/**
 * The metadata keys that must never reach the table, whatever the caller
 * passes: a password, a hash or a token in the audit trail is a secret in
 * a place that is read far more often than the password itself.
 */
const FORBIDDEN_METADATA_KEYS = new Set([
  'password',
  'passwordhash',
  'passphrase',
  'token',
  'tokenhash',
  'secret',
  'hash',
  'credential',
  'authorization',
  // The vocabulary of the second factor: the code of the app, the token
  // of the challenge and the secret are all credentials.
  'code',
  'challengetoken',
  'twofactorsecret',
  'otpauth',
  'totpsecret',
]);

const REDACTED = '[redacted]';

/** How deep the metadata is walked before it is left alone. */
const MAX_METADATA_DEPTH = 5;

/**
 * Removes the secrets from the metadata, at any depth.
 *
 * The callers of this service are careful, but a defensive filter is cheap
 * and the cost of a leak here is the whole point of the trail.
 */
export function sanitizeMetadata(value: unknown, depth = 0): unknown {
  if (depth > MAX_METADATA_DEPTH) return REDACTED;
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeMetadata(item, depth + 1));
  }
  if (value === null || typeof value !== 'object') return value;

  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN_METADATA_KEYS.has(key.toLowerCase())) {
      out[key] = REDACTED;
      continue;
    }
    out[key] = sanitizeMetadata(item, depth + 1);
  }
  return out;
}

/**
 * The audit trail of the authentication events.
 *
 * Writing an event never throws: a problem with the audit must not turn
 * into a problem with the login. The failure is logged and swallowed, so
 * the request continues as if the event had been written.
 */
@Injectable()
export class AuthAuditService {
  private readonly logger = new Logger(AuthAuditService.name);

  constructor(
    @InjectRepository(AuthEvent)
    private readonly events: Repository<AuthEvent>,
  ) {}

  async record(event: AuthAuditEvent): Promise<void> {
    try {
      const row = this.events.create({
        userId: event.userId ?? null,
        email: event.email ?? null,
        event: event.event.slice(0, 48),
        ip: event.ip ? event.ip.slice(0, 64) : null,
        userAgent: event.userAgent ? event.userAgent.slice(0, 255) : null,
        metadata:
          event.metadata === undefined
            ? null
            : (sanitizeMetadata(event.metadata) as Record<string, unknown>),
      });
      await this.events.save(row);
    } catch (err) {
      this.logger.error(
        `Could not write the auth audit event "${event.event}": ` +
          `${(err as Error).message}`,
      );
    }
  }
}
