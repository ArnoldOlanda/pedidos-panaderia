import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { AuthRateLimit } from './auth-rate-limit';
import {
  AUTH_COOKIE_NAME,
  AuthService,
  type JwtPayload,
} from './auth.service';
import { AcceptInvitationDto } from './dto/accept-invitation.dto';
import { CreateInvitationDto } from './dto/create-invitation.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';
import {
  DisableTwoFactorDto,
  EnableTwoFactorDto,
  VerifyTwoFactorDto,
} from './dto/two-factor.dto';
import { Roles } from './decorators/roles.decorator';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import type { AuthContext } from './auth-context';
import type { SessionSummary } from './auth.service';
import type { JwtUser } from './strategies/jwt.strategy';

interface AuthedRequest extends Request {
  user: JwtUser;
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  private setAuthCookie(res: Response, token: string): void {
    const isProd = this.config.get<string>('NODE_ENV') === 'production';
    const maxAge = this.sessionTtlMs();
    res.cookie(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      // `lax` in every environment, not just development. `none` is only
      // needed when the SPA lives on a different origin than the API — which
      // was the plan when this was written (Netlify + Railway). Deploying as a
      // single service means every request is same-origin, so `lax` still
      // carries the session, while `none` would also attach it to requests
      // from any other site.
      sameSite: 'lax',
      secure: isProd,
      path: '/',
      maxAge,
    });
  }

  private sessionTtlMs(): number {
    const raw = this.config.get<string>('SESSION_TTL_SECONDS');
    const seconds = Number(raw);
    if (raw === undefined || raw === '' || !Number.isFinite(seconds) || seconds <= 0) {
      return SEVEN_DAYS_MS;
    }
    return seconds * 1000;
  }

  /**
   * The registration of a buyer.
   *
   * It is public: the buyer signs up on their own, and the session is opened
   * right away, so the app behaves as with any other signed-in person. The
   * email still has to be confirmed before ordering.
   */
  @Post('register')
  @HttpCode(201)
  @AuthRateLimit()
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ user: unknown }> {
    const { user, token } = await this.auth.register(dto, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });

    this.setAuthCookie(res, token);
    return { user };
  }

  /**
   * Confirms the email of the account.
   *
   * The session is required on purpose: the link travels by mail, so
   * anybody could have it, and only the owner of the account can confirm it.
   */
  @Post('verify-email')
  @HttpCode(204)
  @UseGuards(JwtAuthGuard)
  @AuthRateLimit()
  async verifyEmail(
    @Req() req: AuthedRequest,
    @Body() dto: VerifyEmailDto,
  ): Promise<void> {
    await this.auth.verifyEmail(req.user.id, dto.token);
  }

  /**
   * Sends the verification mail again.
   *
   * The answer is always the same: it does not say whether the address was
   * confirmed already.
   */
  @Post('resend-verification')
  @HttpCode(202)
  @UseGuards(JwtAuthGuard)
  @AuthRateLimit()
  async resendVerification(
    @Req() req: AuthedRequest,
  ): Promise<{ message: string }> {
    return this.auth.resendVerification(req.user.id);
  }

  @Post('login')
  @HttpCode(200)
  @AuthRateLimit()
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ user: unknown } | { mfaRequired: true; challengeToken: string }> {
    const outcome = await this.auth.login(dto, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });

    // The second factor is pending: no cookie is set, and the client has
    // to confirm the code of the authenticator app.
    if (outcome.mfaRequired) {
      return {
        mfaRequired: true,
        challengeToken: outcome.challengeToken as string,
      };
    }

    this.setAuthCookie(res, outcome.token as string);
    return { user: outcome.user };
  }

  /**
   * Starts the enrollment of the authenticator app.
   *
   * The secret is returned in clear and only once: the server keeps an
   * encrypted copy and never gives it back.
   */
  @Post('2fa/setup')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @AuthRateLimit()
  async setupTwoFactor(
    @Req() req: AuthedRequest,
  ): Promise<{ secret: string; otpauthUri: string }> {
    return this.auth.setupTwoFactor(req.user.id, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  /**
   * Confirms the enrollment: the code of the app has to match, and the
   * password of the account has to be the right one.
   */
  @Post('2fa/enable')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @AuthRateLimit()
  async enableTwoFactor(
    @Req() req: AuthedRequest,
    @Body() dto: EnableTwoFactorDto,
  ): Promise<{ enabled: boolean }> {
    return this.auth.enableTwoFactor(req.user.id, dto.code, dto.password);
  }

  /** Turns the second factor off. The password is required. */
  @Post('2fa/disable')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  async disableTwoFactor(
    @Req() req: AuthedRequest,
    @Body() dto: DisableTwoFactorDto,
  ): Promise<{ enabled: boolean }> {
    return this.auth.disableTwoFactor(req.user.id, dto.password);
  }

  /** Whether the second factor of the account is active. */
  @Get('2fa')
  @UseGuards(JwtAuthGuard)
  async twoFactorStatus(
    @Req() req: AuthedRequest,
  ): Promise<{ enabled: boolean }> {
    return this.auth.twoFactorStatus(req.user.id);
  }

  /**
   * The second step of the login: the code of the authenticator app opens
   * the session.
   */
  @Post('2fa/verify')
  @HttpCode(200)
  @AuthRateLimit()
  async verifyTwoFactor(
    @Body() dto: VerifyTwoFactorDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ user: unknown }> {
    const { user, token } = await this.auth.verifyTwoFactor(dto, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
    this.setAuthCookie(res, token);
    return { user };
  }

  /**
   * Ends the session on the server. Clearing the cookie alone would leave
   * the token usable until it expires.
   */
  @Post('logout')
  @HttpCode(204)
  @UseGuards(JwtAuthGuard)
  async logout(
    @Req() req: AuthedRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.logout(req.user.sid, req.user.id);
    this.auth.clearCookie(res);
  }

  /** Ends every session of the current user. */
  @Post('logout-all')
  @HttpCode(204)
  @UseGuards(JwtAuthGuard)
  async logoutAll(
    @Req() req: AuthedRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.logoutAll(req.user.id);
    this.auth.clearCookie(res);
  }

  /**
   * Always answers the same thing: whether the account exists is not
   * something a stranger can find out here.
   */
  @Post('forgot-password')
  @HttpCode(202)
  @AuthRateLimit()
  async forgotPassword(
    @Body() dto: ForgotPasswordDto,
    @Req() req: Request,
  ): Promise<{ message: string }> {
    return this.auth.forgotPassword(dto, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @Post('reset-password')
  @HttpCode(200)
  @AuthRateLimit()
  async resetPassword(
    @Body() dto: ResetPasswordDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ user: unknown }> {
    const { user, token } = await this.auth.resetPassword(dto, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
    this.setAuthCookie(res, token);
    return { user };
  }

  /** The owner invites the staff of the business. */
  @Post('invitations')
  @HttpCode(201)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER')
  async createInvitation(
    @Req() req: AuthedRequest,
    @Body() dto: CreateInvitationDto,
  ): Promise<{ invitation: unknown }> {
    const { invitation } = await this.auth.createInvitation(
      {
        id: req.user.id,
        role: req.user.role,
        businessId: req.user.businessId,
      },
      dto,
    );
    return { invitation };
  }

  /** The invited person sets their password and joins the business. */
  @Post('invitations/accept')
  @HttpCode(200)
  @AuthRateLimit()
  async acceptInvitation(
    @Body() dto: AcceptInvitationDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ user: unknown }> {
    const { user, token } = await this.auth.acceptInvitation(dto, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
    this.setAuthCookie(res, token);
    return { user };
  }

  /**
   * The context of the current user: who it is, which business it belongs
   * to and what it is allowed to do.
   *
   * The shape changed with the roles: the frontend needs the permissions to
   * decide what to show, and the server is the one that knows them.
   */
  @Get('me')
  @UseGuards(JwtAuthGuard)
  async me(
    @Req() req: AuthedRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthContext> {
    try {
      return await this.auth.getMe(req.user.id);
    } catch (err) {
      // Stale cookie: the JWT references a user that no longer exists
      // (e.g. db reset or a regenerated seed) or an account that was
      // deactivated. Clear the cookie so the bootstrap treats the next
      // request as anonymous instead of failing with 404.
      if (err instanceof NotFoundException) {
        this.auth.clearCookie(res);
        throw new UnauthorizedException('La sesión ya no es válida');
      }
      throw err;
    }
  }

  /**
   * The sessions of the current user that are still alive.
   */
  @Get('sessions')
  @UseGuards(JwtAuthGuard)
  async sessions(@Req() req: AuthedRequest): Promise<SessionSummary[]> {
    return this.auth.listSessions(req.user.id, req.user.sid);
  }

  /**
   * Revokes one of the sessions of the current user.
   *
   * The current session can be revoked too: that is what "sign out of this
   * device" means when the device is the one asking.
   */
  @Delete('sessions/:id')
  @HttpCode(204)
  @UseGuards(JwtAuthGuard)
  async revokeSession(
    @Req() req: AuthedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    await this.auth.revokeSession(req.user.id, id);
  }
}

// Re-export for downstream modules that need the payload type.
export type { JwtPayload };
