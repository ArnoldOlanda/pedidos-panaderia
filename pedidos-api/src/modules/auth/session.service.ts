import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { IsNull, Repository } from 'typeorm';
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

  async listForUser(userId: string): Promise<Session[]> {
    return this.sessions.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
  }
}
