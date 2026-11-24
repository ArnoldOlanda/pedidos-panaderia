import { ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from '@nestjs/passport';
import type { Response } from 'express';
import { clearAuthCookie, isProduction } from '../auth-cookie';
import type { JwtUser } from '../strategies/jwt.strategy';

/**
 * The gate of a route that works with a session but does not demand one.
 *
 * It is the same gate as `JwtAuthGuard`, with one difference: a request
 * without a session is not rejected. The request goes on with `req.user`
 * undefined, so the route can answer one way to the visitor and another way
 * to the account.
 *
 * A token that is invalid or expired is "no session" too: the route must
 * not fail because a stale cookie is still in the browser.
 *
 * As in the strict gate, the cookie of a dead session is dropped: it only
 * makes the next request fail again.
 */
@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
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
      // There is no session, and that is not an error on this route.
      return undefined as unknown as TUser;
    }
    return user;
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
