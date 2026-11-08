import { ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from '@nestjs/passport';
import type { Response } from 'express';
import { clearAuthCookie, isProduction } from '../auth-cookie';
import type { JwtUser } from '../strategies/jwt.strategy';

/**
 * The gate of every authenticated route.
 *
 * Besides rejecting the requests without a valid session, it drops the
 * cookie when the session is not valid anymore: a stale cookie only makes
 * the next request fail again, and the browser would keep sending it.
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly config: ConfigService) {
    super();
  }

  handleRequest<TUser = JwtUser>(
    err: unknown,
    user: TUser,
    info: unknown,
    context: ExecutionContext,
    status?: unknown,
  ): TUser {
    if (err || !user) {
      this.dropCookie(context);
    }
    return super.handleRequest(err, user, info, context, status);
  }

  private dropCookie(context: ExecutionContext): void {
    try {
      const res = context.switchToHttp().getResponse<Response>();
      clearAuthCookie(res, isProduction(this.config));
    } catch {
      // The response is not available (a websocket, a test double): there
      // is nothing to clean up, and failing here would mask the real error.
    }
  }
}

export { UnauthorizedException };
