import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import type { Response } from 'express';
import { IsNull, Repository } from 'typeorm';
import { MAILER, Mailer } from '../mail/mailer';
import { Business } from '../businesses/business.entity';
import { User, type UserRole } from '../users/user.entity';
import { AuthAuditService, type AuthAuditEvent } from './auth-audit.service';
import {
  buildAuthContext,
  publicUserFields,
  type AuthContext,
  type PublicUserFields,
} from './auth-context';
import { AcceptInvitationDto } from './dto/accept-invitation.dto';
import { CreateInvitationDto } from './dto/create-invitation.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { VerificationService } from './email-verification.service';
import { Invitation } from './invitation.entity';
import { PasswordResetToken } from './password-reset-token.entity';
import { PasswordService } from './password.service';
import { generateSecret, hashSecret } from './secret';
import { SessionService } from './session.service';
import { TwoFactorChallenge } from './two-factor-challenge.entity';
import { TwoFactorService } from './two-factor.service';

/**
 * A session as the "my sessions" screen shows it: enough to recognize a
 * device, without anything that could be used against the account.
 */
export interface SessionSummary {
  id: string;
  createdAt: Date;
  lastUsedAt: Date | null;
  expiresAt: Date;
  ip: string | null;
  userAgent: string | null;
  /** Whether this is the session of the request that is reading the list. */
  current: boolean;
}

export interface JwtPayload {
  sub: string;
  role: UserRole;
  businessId: string;
  /** The id of the session row this token belongs to. */
  sid: string;
  /** The token version of the user, to invalidate every token at once. */
  tv: number;
}

export const AUTH_COOKIE_NAME = 'auth_token';

/**
 * The names of the events written to the audit trail.
 *
 * They are the stable vocabulary of the table: `login.success` and
 * `login.failure` are the two halves of an attempt, and the rest name the
 * action that changed the state of a session or of an account.
 */
export const AUTH_EVENTS = {
  LOGIN_SUCCESS: 'login.success',
  LOGIN_FAILURE: 'login.failure',
  LOGOUT: 'logout',
  LOGOUT_ALL: 'logout_all',
  PASSWORD_RESET_REQUESTED: 'password_reset.requested',
  PASSWORD_RESET_COMPLETED: 'password_reset.completed',
  INVITATION_CREATED: 'invitation.created',
  INVITATION_ACCEPTED: 'invitation.accepted',
  SESSION_REVOKED: 'session.revoked',
  TWO_FACTOR_SETUP: 'two_factor.setup',
  TWO_FACTOR_ENABLED: 'two_factor.enabled',
  TWO_FACTOR_DISABLED: 'two_factor.disabled',
  TWO_FACTOR_VERIFIED: 'two_factor.verified',
  TWO_FACTOR_FAILED: 'two_factor.failed',
  TWO_FACTOR_CHALLENGE: 'two_factor.challenge',
  ACCOUNT_REGISTERED: 'account.registered',
  EMAIL_VERIFIED: 'email.verified',
} as const;

/**
 * The answer of every refused second factor.
 *
 * It is the same one for an unknown challenge, an expired one, an already
 * used one and a wrong code: a different message would tell an attacker
 * which of them he got right.
 */
export const INVALID_TWO_FACTOR_MESSAGE = 'El código no es válido';

/**
 * The answer of a login that has to wait for the second factor.
 *
 * The session is not opened yet: the client sends the code of the
 * authenticator app to `POST /auth/2fa/verify`.
 */
export interface LoginResult {
  user: PublicUser;
  /** The session token, or null when the second factor is still pending. */
  token: string | null;
  /** Whether the login has to be confirmed with a code. */
  mfaRequired: boolean;
  /** The token of the pending step, when there is one. */
  challengeToken: string | null;
}

/** The lifetime of a pending second factor step, in seconds. */
const TWO_FACTOR_CHALLENGE_TTL_SECONDS = 5 * 60;

/** The name that the authenticator app shows as the issuer. */
const TWO_FACTOR_ISSUER = 'Pedidos Panadería';

/**
 * The one answer every failed login gets. An unknown email, an inactive
 * account and a wrong password are indistinguishable from the outside: a
 * different message would tell an attacker which accounts exist.
 */
export const INVALID_CREDENTIALS_MESSAGE = 'Credenciales inválidas';

/**
 * The answer of "forgot my password", the same whether or not the account
 * exists.
 */
export const GENERIC_FORGOT_PASSWORD_MESSAGE =
  'Si el correo está registrado, te enviaremos un enlace para restablecer tu contraseña.';

/**
 * The answer of a reset link that cannot be used.
 *
 * It is the same one for an unknown, an expired, an already used token and
 * an account that is deactivated: a different message would tell an
 * attacker that the account exists.
 */
export const INVALID_RESET_TOKEN_MESSAGE =
  'El enlace de restablecimiento no es válido o ya venció';

/**
 * The answer of the resend of the verification email.
 *
 * It is always the same one: it does not say whether the address was
 * confirmed already, because that is not something a stranger has to find
 * out.
 */
export const RESEND_VERIFICATION_MESSAGE =
  'Si tu correo necesita confirmación, te enviaremos un enlace para verificarlo.';

/**
 * The business the buyers belong to.
 *
 * There is a single business today (the one the seed creates), and the
 * column of the user is not nullable: a buyer is attached to it like any
 * other account.
 */
const DEFAULT_BUSINESS_SLUG = 'default';

/**
 * A digest that no password matches. It is verified against when the
 * account does not exist, so a missing account and a wrong password take the
 * same time and cannot be told apart by a stopwatch.
 */
const DUMMY_HASH =
  '$argon2id$v=19$m=19456,t=2,p=1$8TR0ZO/OMF6VNuH5OBu//A$IEMJc9VSzXTbJ3RZEylIgNLKsSRxZpDONlOAFRvNLzE';

const DEFAULT_PASSWORD_RESET_TTL_SECONDS = 30 * 60;
const DEFAULT_INVITATION_TTL_SECONDS = 7 * 24 * 60 * 60;
const DEFAULT_SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

/** Where the user is sent to set a new password. */
const RESET_PASSWORD_PATH = '/reset-password';
/** Where the user is sent to accept an invitation. */
const ACCEPT_INVITATION_PATH = '/accept-invitation';

export interface RequestMeta {
  ip?: string | null;
  userAgent?: string | null;
}

/** The identity of the user performing an action. */
export interface Inviter {
  id: string;
  role: UserRole;
  businessId: string;
}

/**
 * The user as it travels to the client.
 *
 * The list of fields is explicit: the row carries the password hash, the
 * legacy DNI, the push subscription and the token version, and none of them
 * is something the client has to see. A new column does not leak by
 * accident.
 */
export type PublicUser = PublicUserFields;

/** The invitation without the digest of its token. */
export type PublicInvitation = Omit<Invitation, 'tokenHash'>;

export function withoutTokenHash(invitation: Invitation): PublicInvitation {
  const { tokenHash: _tokenHash, ...rest } = invitation;
  return rest;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Whether the error is a violation of a unique index.
 *
 * Postgres reports it with the code `23505`, both directly and inside the
 * driver error of the query runner.
 */
function isUniqueViolation(err: unknown): boolean {
  const candidate = err as { code?: string; driverError?: { code?: string } };
  return (
    candidate?.code === '23505' || candidate?.driverError?.code === '23505'
  );
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(PasswordResetToken)
    private readonly resetTokens: Repository<PasswordResetToken>,
    @InjectRepository(Invitation)
    private readonly invitations: Repository<Invitation>,
    @InjectRepository(TwoFactorChallenge)
    private readonly challenges: Repository<TwoFactorChallenge>,
    @InjectRepository(Business)
    private readonly businesses: Repository<Business>,
    private readonly sessions: SessionService,
    private readonly passwords: PasswordService,
    private readonly twoFactor: TwoFactorService,
    private readonly audit: AuthAuditService,
    private readonly verification: VerificationService,
    @Inject(MAILER) private readonly mailer: Mailer,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Creates the account of a buyer and opens its session.
   *
   * The buyer signs up on their own: the staff of the business still joins by
   * invitation, but the customers are the ones the app is for. The account is
   * a `BUYER` of the default business, it is active, and it is not verified
   * yet: the mail of the verification is sent right away, and until it is
   * answered the buyer can browse the catalog but not order.
   */
  async register(
    dto: RegisterDto,
    meta: RequestMeta = {},
  ): Promise<{ user: PublicUser; token: string }> {
    const email = normalizeEmail(dto.email);

    const existing = await this.findUserByEmail(email);
    if (existing) {
      throw new ConflictException('Ese correo ya está registrado');
    }

    const business = await this.businesses.findOne({
      where: { slug: DEFAULT_BUSINESS_SLUG },
    });
    if (!business) {
      // The business comes from the migration and from the seed: without it
      // there is no tenant to attach the account to.
      throw new ServiceUnavailableException(
        'El negocio por defecto no está disponible',
      );
    }

    const passwordHash = await this.passwords.hash(dto.password);

    const user = this.users.create({
      name: dto.name,
      email,
      passwordHash,
      role: 'BUYER',
      businessId: business.id,
      tokenVersion: 1,
      isActive: true,
      emailVerifiedAt: null,
      phone: dto.phone ?? null,
      address: dto.address ?? null,
    });

    let saved: User;
    try {
      saved = await this.users.save(user);
    } catch (err) {
      // The unique index is on `lower(email)`: a row that arrived between
      // the check and the insert ends as a violation of the index. That is
      // a conflict the client understands, not a server error.
      if (isUniqueViolation(err)) {
        throw new ConflictException('Ese correo ya está registrado');
      }
      throw err;
    }

    const { token, sessionId } = await this.startSession(saved, meta);

    // The mail of the verification is best effort: the account exists either
    // way, and the buyer can ask for a new link if the mail did not arrive.
    try {
      await this.verification.sendVerificationEmail(saved);
    } catch (err) {
      this.logger.error(
        `Could not deliver the verification message: ${(err as Error).message}`,
      );
    }

    await this.recordAudit({
      userId: saved.id,
      email,
      event: AUTH_EVENTS.ACCOUNT_REGISTERED,
      ip: meta.ip ?? null,
      userAgent: meta.userAgent ?? null,
      metadata: { sessionId },
    });

    return { user: publicUserFields(saved), token };
  }

  /**
   * Confirms the email of the account of the session.
   *
   * The session is required: the link travels by mail, so anybody could have
   * it, and only the owner of the account can confirm it.
   */
  async verifyEmail(userId: string, token: string): Promise<void> {
    await this.verification.verify(userId, token);

    await this.recordAudit({
      userId,
      event: AUTH_EVENTS.EMAIL_VERIFIED,
    });
  }

  /**
   * Sends a new link of verification for the account of the session.
   *
   * The answer is always the same: it does not say whether the address was
   * confirmed already.
   */
  async resendVerification(userId: string): Promise<{ message: string }> {
    await this.verification.resend(userId);

    return { message: RESEND_VERIFICATION_MESSAGE };
  }

  /**
   * Exchanges an email and a password for a session.
   *
   * The password hash is loaded explicitly (`select: false` keeps it out of
   * every default query) and only the public fields of the user are
   * returned.
   */
  async login(
    dto: LoginDto,
    meta: RequestMeta = {},
  ): Promise<LoginResult> {
    const email = normalizeEmail(dto.email);
    // There is a single business today, so the email identifies the account
    // on its own. When the model becomes multi-tenant, the lookup has to
    // carry the business of the request: the unique index is already
    // (business_id, lower(email)).
    const user = await this.findUserByEmail(email, { withPassword: true });

    if (!user) {
      await this.passwords.verify(DUMMY_HASH, dto.password);
      await this.recordLoginFailure(email, meta);
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    const stored = user.passwordHash;
    const passwordMatches =
      !!stored && (await this.passwords.verify(stored, dto.password));

    if (!user.isActive || !passwordMatches) {
      await this.recordLoginFailure(email, meta, user.id);
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    // The password is only the first factor: when the account has the
    // second one active, no session is opened until the code arrives.
    if (user.twoFactorEnabled) {
      const challengeToken = await this.issueTwoFactorChallenge(user, meta);
      await this.recordAudit({
        userId: user.id,
        email,
        event: AUTH_EVENTS.TWO_FACTOR_CHALLENGE,
        ip: meta.ip ?? null,
        userAgent: meta.userAgent ?? null,
      });
      return {
        user: publicUserFields(user),
        token: null,
        mfaRequired: true,
        challengeToken,
      };
    }

    const { token, sessionId } = await this.startSession(user, meta);

    await this.users.update(
      { id: user.id },
      { lastLoginAt: new Date() },
    );

    // The stored parameters can be raised later; the hash is replaced the
    // next time the user logs in, without the user noticing anything.
    if (this.passwords.needsRehash(stored as string)) {
      const rehashed = await this.passwords.hash(dto.password);
      await this.users.update({ id: user.id }, { passwordHash: rehashed });
    }

    await this.recordAudit({
      userId: user.id,
      email,
      event: AUTH_EVENTS.LOGIN_SUCCESS,
      ip: meta.ip ?? null,
      userAgent: meta.userAgent ?? null,
      metadata: { sessionId },
    });

    return {
      user: publicUserFields(user),
      token,
      mfaRequired: false,
      challengeToken: null,
    };
  }

  /**
   * Starts the enrollment of the authenticator app.
   *
   * It returns the secret in clear and the URI that the app reads. The
   * secret is shown once: the stored copy is encrypted, and this is the
   * only moment in which the person can copy it.
   *
   * The setup alone does not activate anything: the second factor is active
   * only after the person proves that the app works, with `enableTwoFactor`.
   */
  async setupTwoFactor(
    userId: string,
    meta: RequestMeta = {},
  ): Promise<{ secret: string; otpauthUri: string }> {
    const user = await this.findUserWithTwoFactor(userId);
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }
    if (user.twoFactorEnabled) {
      throw new BadRequestException(
        'La verificación en dos pasos ya está activada',
      );
    }

    const secret = this.twoFactor.generateSecret();
    // The encryption needs the key of the environment. When it is missing,
    // the service refuses with a clear message instead of letting the
    // feature be quietly disabled.
    const encrypted = this.twoFactor.encryptSecret(secret);

    await this.users.update(
      { id: user.id },
      { twoFactorSecret: encrypted, twoFactorEnabled: false },
    );

    await this.recordAudit({
      userId: user.id,
      email: user.email,
      event: AUTH_EVENTS.TWO_FACTOR_SETUP,
      ip: meta.ip ?? null,
      userAgent: meta.userAgent ?? null,
    });

    return {
      secret,
      otpauthUri: this.twoFactor.buildOtpAuthUri({
        accountName: user.email ?? user.id,
        issuer: TWO_FACTOR_ISSUER,
        secret,
      }),
    };
  }

  /**
   * Activates the second factor: the person proves that the code of the
   * app matches the secret that was just generated.
   *
   * The password is required, the same way it is required to turn the
   * second factor off: a stolen session must not be able to attach a
   * secret of its own to the account.
   */
  async enableTwoFactor(
    userId: string,
    code: string,
    password: string,
  ): Promise<{ enabled: true }> {
    const user = await this.findUserWithTwoFactor(userId, {
      withPassword: true,
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }
    if (!user.twoFactorSecret) {
      throw new BadRequestException(
        'Primero genera el código de verificación en tu cuenta',
      );
    }

    const matches = user.passwordHash
      ? await this.passwords.verify(user.passwordHash, password)
      : false;
    if (!matches) {
      await this.recordAudit({
        userId: user.id,
        email: user.email,
        event: AUTH_EVENTS.TWO_FACTOR_FAILED,
        metadata: { action: 'enable', reason: 'password' },
      });
      throw new UnauthorizedException('La contraseña no es correcta');
    }

    const secret = this.decryptTwoFactorSecret(user);
    if (secret === null) {
      await this.recordAudit({
        userId: user.id,
        email: user.email,
        event: AUTH_EVENTS.TWO_FACTOR_FAILED,
        metadata: { action: 'enable' },
      });
      throw new UnauthorizedException(INVALID_TWO_FACTOR_MESSAGE);
    }
    if (!this.twoFactor.verifyCode(secret, code)) {
      await this.recordAudit({
        userId: user.id,
        email: user.email,
        event: AUTH_EVENTS.TWO_FACTOR_FAILED,
        metadata: { action: 'enable' },
      });
      throw new UnauthorizedException(INVALID_TWO_FACTOR_MESSAGE);
    }

    // The step of the code is not claimed here: the enrollment is not a
    // login. If it were, the login that follows with the same code would
    // be refused and the person would have to wait for the next code.
    await this.users.update({ id: user.id }, { twoFactorEnabled: true });

    await this.recordAudit({
      userId: user.id,
      email: user.email,
      event: AUTH_EVENTS.TWO_FACTOR_ENABLED,
    });

    return { enabled: true };
  }

  /**
   * Turns the second factor off.
   *
   * The password is required: a session alone is not enough, or somebody
   * who takes over a session would be able to leave the second factor
   * aside.
   */
  async disableTwoFactor(
    userId: string,
    password: string,
  ): Promise<{ enabled: false }> {
    const user = await this.findUserWithTwoFactor(userId, {
      withPassword: true,
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    if (!user.twoFactorEnabled && !user.twoFactorSecret) {
      return { enabled: false };
    }

    const matches = user.passwordHash
      ? await this.passwords.verify(user.passwordHash, password)
      : false;
    if (!matches) {
      throw new UnauthorizedException('La contraseña no es correcta');
    }

    await this.users.update(
      { id: user.id },
      { twoFactorEnabled: false, twoFactorSecret: null },
    );

    await this.recordAudit({
      userId: user.id,
      email: user.email,
      event: AUTH_EVENTS.TWO_FACTOR_DISABLED,
      metadata: { reason: 'password' },
    });

    return { enabled: false };
  }

  /** Whether the second factor of the account is active. */
  async twoFactorStatus(userId: string): Promise<{ enabled: boolean }> {
    const user = await this.findUserWithTwoFactor(userId);
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }
    return { enabled: user.twoFactorEnabled };
  }

  /**
   * Confirms the second factor of a pending login and opens the session.
   *
   * The challenge is consumed with a conditional update: only the request
   * that finds the row still unused wins, so the same code cannot open two
   * sessions.
   *
   * The step of the TOTP is claimed too, with a conditional update of its
   * own: a code of the app is valid for thirty seconds, and without the
   * claim the same code could be used twice inside that window.
   */
  async verifyTwoFactor(
    dto: { challengeToken: string; code: string },
    meta: RequestMeta = {},
  ): Promise<{ user: PublicUser; token: string }> {
    const challenge = await this.challenges.findOne({
      where: { tokenHash: hashSecret(dto.challengeToken) },
    });

    if (
      !challenge ||
      challenge.usedAt ||
      challenge.expiresAt.getTime() <= Date.now()
    ) {
      // An unknown, expired or already used challenge is the sign of
      // somebody who is guessing the codes: it has to be in the trail.
      await this.recordTwoFactorFailure(null, meta, 'challenge');
      throw new UnauthorizedException(INVALID_TWO_FACTOR_MESSAGE);
    }

    const user = await this.findUserWithTwoFactor(challenge.userId);
    if (
      !user ||
      !user.isActive ||
      !user.twoFactorEnabled ||
      !user.twoFactorSecret
    ) {
      await this.recordTwoFactorFailure(challenge.userId, meta, 'verify');
      throw new UnauthorizedException(INVALID_TWO_FACTOR_MESSAGE);
    }

    const secret = this.decryptTwoFactorSecret(user);
    if (secret === null) {
      await this.recordTwoFactorFailure(user.id, meta, 'verify', user.email);
      throw new UnauthorizedException(INVALID_TWO_FACTOR_MESSAGE);
    }
    // The step of the TOTP that the code belongs to: it is what makes the
    // code single-use.
    const step = this.twoFactor.matchStep(secret, dto.code);
    if (step === null) {
      await this.recordTwoFactorFailure(user.id, meta, 'verify', user.email);
      throw new UnauthorizedException(INVALID_TWO_FACTOR_MESSAGE);
    }

    // The step is claimed with a conditional update: only the request that
    // finds a newer step wins, so the same code is never accepted twice,
    // not even in parallel.
    const claimed = await this.claimTwoFactorStep(user.id, step);
    if (!claimed) {
      await this.recordTwoFactorFailure(user.id, meta, 'replay', user.email);
      throw new UnauthorizedException(INVALID_TWO_FACTOR_MESSAGE);
    }

    const consumed = await this.challenges.update(
      { id: challenge.id, usedAt: IsNull() },
      { usedAt: new Date() },
    );
    if (consumed.affected !== 1) {
      await this.recordTwoFactorFailure(user.id, meta, 'challenge', user.email);
      throw new UnauthorizedException(INVALID_TWO_FACTOR_MESSAGE);
    }
    challenge.usedAt = new Date();

    const { token, sessionId } = await this.startSession(user, meta);
    await this.users.update({ id: user.id }, { lastLoginAt: new Date() });

    await this.recordAudit({
      userId: user.id,
      email: user.email,
      event: AUTH_EVENTS.TWO_FACTOR_VERIFIED,
      ip: meta.ip ?? null,
      userAgent: meta.userAgent ?? null,
      metadata: { sessionId },
    });

    return { user: publicUserFields(user), token };
  }

  /**
   * Creates the pending step of a two-step login.
   *
   * Only the hash of the token is stored, so a leaked database row cannot
   * be turned into a working challenge.
   */
  private async issueTwoFactorChallenge(
    user: User,
    meta: RequestMeta,
  ): Promise<string> {
    const token = generateSecret();
    const challenge = this.challenges.create({
      userId: user.id,
      tokenHash: hashSecret(token),
      expiresAt: new Date(
        Date.now() + TWO_FACTOR_CHALLENGE_TTL_SECONDS * 1000,
      ),
      usedAt: null,
      ip: meta.ip ?? null,
      userAgent: meta.userAgent ?? null,
    });
    await this.challenges.save(challenge);
    return token;
  }

  /**
   * Looks a user up with the columns of the second factor.
   *
   * The secret is `select: false`, so it has to be asked for explicitly: a
   * default query would not bring it, and the code would read an undefined
   * secret instead of failing loudly.
   */
  private async findUserWithTwoFactor(
    userId: string,
    options: { withPassword?: boolean } = {},
  ): Promise<User | null> {
    const user = await this.users.findOne({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        businessId: true,
        tokenVersion: true,
        isActive: true,
        twoFactorSecret: true,
        twoFactorEnabled: true,
        // The confirmation of the email travels to the client: it is what
        // tells the frontend whether the notice has to be shown.
        emailVerifiedAt: true,
        ...(options.withPassword ? { passwordHash: true } : {}),
      },
    });
    return user ?? null;
  }

  /**
   * The secret of the user in clear, or null when it cannot be opened.
   *
   * A rotated key or a corrupted row is not a server error: it is the same
   * answer as a wrong code, so nothing leaks about the state of the
   * account. The missing key of the environment is a different thing: that
   * one is a configuration problem and keeps its own answer.
   */
  private decryptTwoFactorSecret(user: User): string | null {
    try {
      return this.twoFactor.decryptSecret(user.twoFactorSecret as string);
    } catch (err) {
      if (err instanceof ServiceUnavailableException) {
        throw err;
      }
      return null;
    }
  }

  /**
   * Claims the step of the TOTP that was accepted for a user.
   *
   * The update is conditional: it only wins when the step is newer than
   * the last one that was accepted, so the same code cannot be used twice,
   * not even in parallel.
   */
  private async claimTwoFactorStep(
    userId: string,
    step: number,
  ): Promise<boolean> {
    const claimed = await this.users
      .createQueryBuilder()
      .update(User)
      .set({ twoFactorLastStep: step })
      .where('id = :id', { id: userId })
      .andWhere('(twoFactorLastStep IS NULL OR twoFactorLastStep < :step)', {
        step,
      })
      .execute();

    return claimed.affected === 1;
  }

  /**
   * Writes the failure of a second factor in the audit trail.
   *
   * The user is unknown when the challenge itself was unknown: the trail
   * says that a second factor failed, and not who it was for.
   */
  private async recordTwoFactorFailure(
    userId: string | null,
    meta: RequestMeta,
    action: string,
    email?: string | null,
  ): Promise<void> {
    await this.recordAudit({
      userId: userId ?? null,
      email: email ?? null,
      event: AUTH_EVENTS.TWO_FACTOR_FAILED,
      ip: meta.ip ?? null,
      userAgent: meta.userAgent ?? null,
      metadata: { action },
    });
  }

  /**
   * Ends the session the request belongs to.
   */
  async logout(sessionId: string, userId?: string): Promise<void> {
    await this.sessions.revoke(sessionId);
    await this.recordAudit({
      userId: userId ?? null,
      event: AUTH_EVENTS.LOGOUT,
      metadata: { sessionId },
    });
  }

  /** Ends every session of a user at once. */
  async logoutAll(userId: string): Promise<void> {
    await this.sessions.revokeAllForUser(userId);
    await this.recordAudit({
      userId,
      event: AUTH_EVENTS.LOGOUT_ALL,
    });
  }

  /**
   * Looks a user up by email, whatever the case of the stored one.
   *
   * The comparison is `lower(email)` because that is the expression of the
   * unique index: an equality on the column would not use the index, and a
   * row whose email was written in mixed case (outside the application)
   * would not be found at all.
   */
  private async findUserByEmail(
    email: string,
    options: { withPassword?: boolean } = {},
  ): Promise<User | null> {
    const query = this.users.createQueryBuilder('user');
    if (options.withPassword) {
      query.addSelect('user.passwordHash');
    }
    const user = await query
      .where('lower(user.email) = :email', { email: normalizeEmail(email) })
      .getOne();
    return user ?? null;
  }

  /**
   * Writes an event of the audit trail.
   *
   * The trail is a trail, not a gate: a failure to write it is logged and
   * swallowed, so a broken audit table cannot deny a session to somebody
   * who authenticated correctly.
   */
  private async recordAudit(event: AuthAuditEvent): Promise<void> {
    try {
      await this.audit.record(event);
    } catch (err) {
      this.logger.error(
        `Could not write the auth audit event "${event.event}": ` +
          `${(err as Error).message}`,
      );
    }
  }

  /**
   * Starts the "I forgot my password" flow.
   *
   * The answer is always the same and never depends on whether the account
   * exists. A failure while sending the mail is swallowed on purpose: it
   * must not turn into a different answer, because that difference would
   * leak the existence of the account.
   */
  async forgotPassword(
    dto: ForgotPasswordDto,
    meta: RequestMeta = {},
  ): Promise<{ message: string }> {
    const email = normalizeEmail(dto.email);

    try {
      const user = await this.findUserByEmail(email);
      if (user && user.isActive && user.email) {
        await this.issuePasswordReset(user);
        await this.recordAudit({
          userId: user.id,
          email,
          event: AUTH_EVENTS.PASSWORD_RESET_REQUESTED,
          ip: meta.ip ?? null,
          userAgent: meta.userAgent ?? null,
        });
      }
    } catch (err) {
      this.logger.error(
        `Could not deliver the password reset message: ${(err as Error).message}`,
      );
    }

    return { message: GENERIC_FORGOT_PASSWORD_MESSAGE };
  }

  /**
   * Consumes a reset token: the password changes, every session of the user
   * ends, and a new one starts.
   */
  async resetPassword(
    dto: ResetPasswordDto,
    meta: RequestMeta = {},
  ): Promise<{ user: PublicUser; token: string }> {
    const resetToken = await this.resetTokens.findOne({
      where: { tokenHash: hashSecret(dto.token) },
    });

    if (
      !resetToken ||
      resetToken.usedAt ||
      resetToken.expiresAt.getTime() <= Date.now()
    ) {
      throw new BadRequestException(INVALID_RESET_TOKEN_MESSAGE);
    }

    const user = await this.users.findOne({
      where: { id: resetToken.userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        businessId: true,
        tokenVersion: true,
        isActive: true,
        twoFactorSecret: true,
        twoFactorEnabled: true,
        emailVerifiedAt: true,
      },
    });
    if (!user) {
      throw new BadRequestException(INVALID_RESET_TOKEN_MESSAGE);
    }

    // A deactivated account is refused the same way an invalid token is
    // refused: the answer must not tell that the account exists, and an
    // account that cannot log in must not get a session through the reset
    // either.
    if (!user.isActive) {
      throw new BadRequestException(INVALID_RESET_TOKEN_MESSAGE);
    }

    // The token is consumed with a conditional update: only the request that
    // finds the row still unused wins, so two parallel requests cannot both
    // change the password.
    const consumed = await this.resetTokens.update(
      { id: resetToken.id, usedAt: IsNull() },
      { usedAt: new Date() },
    );
    if (consumed.affected !== 1) {
      throw new BadRequestException(INVALID_RESET_TOKEN_MESSAGE);
    }
    resetToken.usedAt = new Date();

    const passwordHash = await this.passwords.hash(dto.password);
    // The active flag is not touched on purpose: a password reset is
    // something the account owner can do, and it must not be a way around
    // the owner deactivating an employee.
    await this.users.update({ id: user.id }, { passwordHash });
    user.passwordHash = passwordHash;

    // A password change ends every session: the old ones were opened with
    // the old password.
    await this.sessions.revokeAllForUser(user.id);

    // The reset is the way back in when the authenticator app is gone, so
    // it cannot leave the second factor active: whoever has the email can
    // take the account, and that is the same trust level as the reset
    // itself.
    if (user.twoFactorEnabled || user.twoFactorSecret) {
      await this.users.update(
        { id: user.id },
        { twoFactorEnabled: false, twoFactorSecret: null },
      );
      await this.recordAudit({
        userId: user.id,
        email: user.email,
        event: AUTH_EVENTS.TWO_FACTOR_DISABLED,
        metadata: { reason: 'password_reset' },
      });
    }

    const { token, sessionId } = await this.startSession(user, meta);
    await this.recordAudit({
      userId: user.id,
      email: user.email,
      event: AUTH_EVENTS.PASSWORD_RESET_COMPLETED,
      ip: meta.ip ?? null,
      userAgent: meta.userAgent ?? null,
      metadata: { sessionId },
    });
    return { user: publicUserFields(user), token };
  }

  /**
   * Invites somebody to the business. Staff only joins by invitation: there
   * is no public registration.
   */
  async createInvitation(
    inviter: Inviter,
    dto: CreateInvitationDto,
  ): Promise<{ invitation: PublicInvitation }> {
    if (inviter.role !== 'OWNER') {
      throw new ForbiddenException(
        'Solo el dueño del negocio puede invitar a otros usuarios',
      );
    }

    const email = normalizeEmail(dto.email);
    const existing = await this.findUserByEmail(email);
    if (existing) {
      throw new ConflictException('Ese correo ya está registrado');
    }

    const secret = generateSecret();
    const invitation = this.invitations.create({
      businessId: inviter.businessId,
      email,
      role: dto.role,
      tokenHash: hashSecret(secret),
      invitedById: inviter.id,
      expiresAt: new Date(
        Date.now() + this.invitationTtlSeconds() * 1000,
      ),
      acceptedAt: null,
    });
    const saved = await this.invitations.save(invitation);

    const link = this.buildLink(ACCEPT_INVITATION_PATH, secret);
    await this.mailer.send(
      email,
      'Te invitaron a Pedidos',
      `Hola, te invitaron a unirte al negocio.\n\n` +
        `Elige tu contraseña y acepta la invitación en este enlace:\n${link}\n\n` +
        `El enlace vence en ${Math.round(
          this.invitationTtlSeconds() / 3600,
        )} horas. Si no fuiste tú, ignora este mensaje.`,
    );

    await this.recordAudit({
      userId: inviter.id,
      email,
      event: AUTH_EVENTS.INVITATION_CREATED,
      metadata: { invitationId: saved.id, role: invitation.role },
    });

    return { invitation: withoutTokenHash(saved) };
  }

  /**
   * Accepts an invitation: the account is created with the invited role and
   * the invitation cannot be used again.
   */
  async acceptInvitation(
    dto: AcceptInvitationDto,
    meta: RequestMeta = {},
  ): Promise<{ user: PublicUser; token: string }> {
    const invitation = await this.invitations.findOne({
      where: { tokenHash: hashSecret(dto.token) },
    });

    if (
      !invitation ||
      invitation.acceptedAt ||
      invitation.expiresAt.getTime() <= Date.now()
    ) {
      throw new BadRequestException('La invitación no es válida o ya venció');
    }

    const existing = await this.findUserByEmail(invitation.email);
    if (existing) {
      throw new ConflictException('Ese correo ya está registrado');
    }

    const passwordHash = await this.passwords.hash(dto.password);

    // The invitation is consumed before the account is created: the
    // conditional update is what makes it single-use, and it cannot be
    // undone.
    const accepted = await this.invitations.update(
      { id: invitation.id, acceptedAt: IsNull() },
      { acceptedAt: new Date() },
    );
    if (accepted.affected !== 1) {
      throw new BadRequestException('La invitación no es válida o ya venció');
    }
    invitation.acceptedAt = new Date();

    const user = this.users.create({
      name: dto.name,
      email: invitation.email,
      passwordHash,
      role: invitation.role,
      businessId: invitation.businessId,
      tokenVersion: 1,
      isActive: true,
    });
    let saved: User;
    try {
      saved = await this.users.save(user);
    } catch (err) {
      // The unique index is on `lower(email)`: a row that arrived between
      // the check and the insert ends as a violation of the index. That is
      // a conflict the client understands, not a server error.
      if (isUniqueViolation(err)) {
        throw new ConflictException('Ese correo ya está registrado');
      }
      throw err;
    }

    const { token, sessionId } = await this.startSession(saved, meta);
    await this.recordAudit({
      userId: saved.id,
      email: invitation.email,
      event: AUTH_EVENTS.INVITATION_ACCEPTED,
      ip: meta.ip ?? null,
      userAgent: meta.userAgent ?? null,
      metadata: { invitationId: invitation.id, role: saved.role },
    });
    return { user: publicUserFields(saved), token };
  }

  /**
   * The context of the current user: who it is, which business it belongs
   * to and what it may do.
   *
   * The business is loaded with the user: it is part of the answer, and a
   * second query would only add a round trip.
   */
  async getMe(userId: string): Promise<AuthContext> {
    const user = await this.users.findOne({
      where: { id: userId },
      relations: { business: true },
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }
    if (!user.isActive) {
      throw new UnauthorizedException('La cuenta no está activa');
    }
    return buildAuthContext(user);
  }

  /**
   * The sessions of the user that are still alive, newest first.
   *
   * The revoked and the expired ones are not shown: they cannot be used and
   * they would only confuse the person looking at the screen.
   */
  async listSessions(
    userId: string,
    currentSessionId: string,
  ): Promise<SessionSummary[]> {
    const rows = await this.sessions.listActiveForUser(userId);
    return rows.map((session) => ({
      id: session.id,
      createdAt: session.createdAt,
      lastUsedAt: session.lastUsedAt,
      expiresAt: session.expiresAt,
      ip: session.ip,
      userAgent: session.userAgent,
      current: session.id === currentSessionId,
    }));
  }

  /**
   * Revokes one of the sessions of the user.
   *
   * A session of somebody else is not found, not forbidden: the answer must
   * not tell whether the id exists.
   */
  async revokeSession(userId: string, sessionId: string): Promise<void> {
    const revoked = await this.sessions.revokeOwned(userId, sessionId);
    if (!revoked) {
      throw new NotFoundException('La sesión no existe');
    }

    await this.recordAudit({
      userId,
      event: AUTH_EVENTS.SESSION_REVOKED,
      metadata: { sessionId },
    });
  }

  /**
   * Removes the session cookie. The flags have to match the ones the cookie
   * was set with, or the browser keeps the original one.
   */
  clearCookie(res: Response): void {
    const isProd = this.config.get<string>('NODE_ENV') === 'production';
    res.clearCookie(AUTH_COOKIE_NAME, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProd,
      path: '/',
    });
  }

  /**
   * Creates the session row and signs the token that points at it.
   *
   * The token is signed before the row is inserted, because the row stores
   * the digest of the very token the client will present. The session id is
   * therefore generated here instead of by the database.
   */
  private async startSession(
    user: User,
    meta: RequestMeta,
  ): Promise<{ token: string; sessionId: string }> {
    const sessionId = randomUUID();
    const payload: JwtPayload = {
      sub: user.id,
      role: user.role,
      businessId: user.businessId,
      sid: sessionId,
      tv: user.tokenVersion,
    };
    const token = await this.jwt.signAsync(payload);

    await this.sessions.create(user.id, {
      id: sessionId,
      token,
      ip: meta.ip ?? null,
      userAgent: meta.userAgent ?? null,
      ttlSeconds: this.sessionTtlSeconds(),
    });

    return { token, sessionId };
  }

  /**
   * The trail of a login that did not go through.
   *
   * The event keeps the email that was attempted, and the message is the
   * same one the client gets: the trail says what was told, and not which
   * part of the credential was wrong.
   */
  private async recordLoginFailure(
    email: string,
    meta: RequestMeta,
    userId?: string,
  ): Promise<void> {
    await this.recordAudit({
      userId: userId ?? null,
      email,
      event: AUTH_EVENTS.LOGIN_FAILURE,
      ip: meta.ip ?? null,
      userAgent: meta.userAgent ?? null,
      metadata: { message: INVALID_CREDENTIALS_MESSAGE },
    });
  }

  private async issuePasswordReset(user: User): Promise<void> {
    // The previous unused tokens stop working: only the newest link is valid.
    await this.resetTokens.update(
      { userId: user.id, usedAt: IsNull() },
      { expiresAt: new Date() },
    );

    const secret = generateSecret();
    const resetToken = this.resetTokens.create({
      userId: user.id,
      tokenHash: hashSecret(secret),
      expiresAt: new Date(
        Date.now() + this.passwordResetTtlSeconds() * 1000,
      ),
      usedAt: null,
    });
    await this.resetTokens.save(resetToken);

    const link = this.buildLink(RESET_PASSWORD_PATH, secret);
    await this.mailer.send(
      user.email as string,
      'Restablecer tu contraseña',
      `Hola, alguien (no podemos decirte quién) pidió restablecer la ` +
        `contraseña de tu cuenta.\n\n` +
        `Elige una contraseña nueva en este enlace:\n${link}\n\n` +
        `El enlace vence en ${Math.round(
          this.passwordResetTtlSeconds() / 60,
        )} minutos. Si no fuiste tú, puedes ignorar este mensaje.`,
    );
  }

  private buildLink(path: string, secret: string): string {
    const origin = this.config.get<string>('WEB_ORIGIN') ?? '';
    return `${origin}${path}?token=${encodeURIComponent(secret)}`;
  }

  private sessionTtlSeconds(): number {
    return this.numberEnv('SESSION_TTL_SECONDS', DEFAULT_SESSION_TTL_SECONDS);
  }

  private passwordResetTtlSeconds(): number {
    return this.numberEnv(
      'PASSWORD_RESET_TTL_SECONDS',
      DEFAULT_PASSWORD_RESET_TTL_SECONDS,
    );
  }

  private invitationTtlSeconds(): number {
    return this.numberEnv(
      'INVITATION_TTL_SECONDS',
      DEFAULT_INVITATION_TTL_SECONDS,
    );
  }

  private numberEnv(key: string, fallback: number): number {
    const raw = this.config.get<string>(key);
    const parsed = Number(raw);
    return raw !== undefined && Number.isFinite(parsed) && parsed > 0
      ? parsed
      : fallback;
  }
}
