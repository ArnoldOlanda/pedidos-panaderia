import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { IsNull, MoreThan, Not, Repository } from 'typeorm';
import { Session } from './session.entity';

/**
 * A session lives for a week by default, the same window as the JWT that
 * points at it.
 */
export const DEFAULT_SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

/**
 * The raw secret is 32 random bytes in base64url: no padding, no character
 * that would need escaping inside a cookie or a URL.
 */
export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

/**
 * Only the digest of the secret is stored, so a leaked database row cannot
 * be turned back into a working session.
 */
export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export interface CreateSessionOptions {
  /** Pre-generated id, when the caller needs to know it before the insert. */
  id?: string;
  /** The credential whose digest is stored. Defaults to a random secret. */
  token?: string;
  ip?: string | null;
  userAgent?: string | null;
  ttlSeconds?: number;
}

/**
 * The server side of the session.
 *
 * The cookie alone is not a session: it carries a signed token, and this row
 * is what can be revoked. That is the difference between "logout clears a
 * cookie" and "logout ends the session".
 */
@Injectable()
export class SessionService {
  constructor(
    @InjectRepository(Session)
    private readonly sessions: Repository<Session>,
  ) {}

  async create(
    userId: string,
    options: CreateSessionOptions = {},
  ): Promise<{ session: Session; token: string }> {
    const token = options.token ?? generateSessionToken();
    const ttlSeconds = options.ttlSeconds ?? DEFAULT_SESSION_TTL_SECONDS;
    const session = this.sessions.create({
      id: options.id ?? randomUUID(),
      userId,
      tokenHash: hashSessionToken(token),
      expiresAt: new Date(Date.now() + ttlSeconds * 1000),
      revokedAt: null,
      lastUsedAt: null,
      ip: options.ip ?? null,
      userAgent: options.userAgent ?? null,
    });
    const saved = await this.sessions.save(session);
    return { session: saved, token };
  }

  async findByToken(token: string): Promise<Session | null> {
    if (!token) return null;
    return this.sessions.findOne({
      where: { tokenHash: hashSessionToken(token) },
    });
  }

  async revoke(sessionId: string): Promise<void> {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (!session) return;
    session.revokedAt = new Date();
    await this.sessions.save(session);
  }

  /** Ends every live session of a user at once ("close all sessions"). */
  async revokeAllForUser(userId: string): Promise<void> {
    await this.sessions.update(
      { userId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }

  /**
   * Ends every live session of a user **except one**.
   *
   * It is what a password change does: the password that was in use stops
   * working, so the sessions that were opened with it have to end, but the
   * one that is changing the password keeps working (otherwise the person
   * would be thrown out of the panel in the middle of the change).
   */
  async revokeAllForUserExcept(
    userId: string,
    keepSessionId: string,
  ): Promise<void> {
    await this.sessions.update(
      { userId, revokedAt: IsNull(), id: Not(keepSessionId) },
      { revokedAt: new Date() },
    );
  }

  async listForUser(userId: string): Promise<Session[]> {
    return this.sessions.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * The sessions of a user that are still alive: not revoked and not
   * expired. This is what the "my sessions" screen shows.
   */
  async listActiveForUser(userId: string): Promise<Session[]> {
    return this.sessions.find({
      where: {
        userId,
        revokedAt: IsNull(),
        expiresAt: MoreThan(new Date()),
      },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Revokes a session, but only if it belongs to the given user.
   *
   * The ownership is part of the query on purpose: a session of somebody
   * else must look exactly like a session that does not exist.
   */
  async revokeOwned(
    userId: string,
    sessionId: string,
  ): Promise<Session | null> {
    if (!isUuid(sessionId)) return null;
    const session = await this.sessions.findOne({
      where: { id: sessionId, userId },
    });
    if (!session) return null;
    if (!session.revokedAt) {
      session.revokedAt = new Date();
      await this.sessions.save(session);
    }
    return session;
  }
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}
