import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { InjectRepository } from '@nestjs/typeorm';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { Repository } from 'typeorm';
import { User, type UserRole } from '../../users/user.entity';
import { Session } from '../session.entity';

export interface JwtUser {
  id: string;
  role: UserRole;
  businessId: string;
  /** The id of the session this token belongs to. */
  sid: string;
  /** The token version of the user at the moment the token was signed. */
  tv: number;
  /**
   * Whether the account confirmed its email.
   *
   * It comes from the row, not from the token: the confirmation happens
   * while the session is alive, and the buyer has to be able to order right
   * after it.
   */
  emailVerified: boolean;
}

interface RawJwtPayload {
  sub: string;
  role: UserRole;
  businessId: string;
  sid: string;
  tv: number;
}

/**
 * The answer of every rejected session. It is the same whether the session
 * was revoked, expired, deleted or the account was deactivated: a different
 * message would tell an attacker which of them worked.
 */
export const INVALID_SESSION_MESSAGE = 'La sesión ya no es válida';

/**
 * How often a session is marked as used. The write is only about the
 * bookkeeping ("this session is alive"), so doing it on every request would
 * turn a busy client into a write amplifier.
 */
export const LAST_USED_REFRESH_MS = 5 * 60 * 1000;

/**
 * The token is not the session: it is a pointer at one.
 *
 * Every authenticated request is revalidated against the database, so a
 * revoked session stops working immediately instead of waiting for the token
 * to expire. The role and the business also come from the user row, so a
 * change in the database takes effect at once.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    @InjectRepository(Session)
    private readonly sessions: Repository<Session>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    config: ConfigService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        (req: { cookies?: { auth_token?: string } } | undefined) =>
          req?.cookies?.auth_token ?? null,
        ExtractJwt.fromAuthHeaderAsBearerToken(),
      ]),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: RawJwtPayload): Promise<JwtUser> {
    const session = await this.sessions.findOne({ where: { id: payload.sid } });
    if (
      !session ||
      session.userId !== payload.sub ||
      // A revoked session is dead even if its token has not expired yet.
      Boolean(session.revokedAt) ||
      session.expiresAt.getTime() <= Date.now()
    ) {
      throw new UnauthorizedException(INVALID_SESSION_MESSAGE);
    }

    const user = await this.users.findOne({ where: { id: payload.sub } });
    if (!user || !user.isActive || user.tokenVersion !== payload.tv) {
      throw new UnauthorizedException(INVALID_SESSION_MESSAGE);
    }

    await this.touchSession(session);

    return {
      id: user.id,
      // The row is the source of truth: a role change in the database takes
      // effect on the next request, not when the token happens to expire.
      role: user.role,
      businessId: user.businessId,
      sid: session.id,
      tv: user.tokenVersion,
      emailVerified: Boolean(user.emailVerifiedAt),
    };
  }

  /**
   * Marks the session as used, at most once every five minutes. The write is
   * skipped when the session was already touched recently.
   */
  private async touchSession(session: Session): Promise<void> {
    const lastUsed = session.lastUsedAt?.getTime() ?? 0;
    if (Date.now() - lastUsed < LAST_USED_REFRESH_MS) return;
    await this.sessions.update({ id: session.id }, { lastUsedAt: new Date() });
  }
}
