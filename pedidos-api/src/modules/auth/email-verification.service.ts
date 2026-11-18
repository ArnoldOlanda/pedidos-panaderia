import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { MAILER, Mailer } from '../mail/mailer';
import { User } from '../users/user.entity';
import { EmailVerification } from './email-verification.entity';
import { generateSecret, hashSecret } from './secret';

/**
 * The lifetime of a verification link, in seconds: a day.
 *
 * The link is not a credential of the account (the session is), it only
 * confirms that the address of the account belongs to the person who signed
 * up. A day is long enough to receive the mail and use it, and short enough
 * for a link that leaked to a mailbox to be useless soon.
 */
export const EMAIL_VERIFICATION_TTL_SECONDS = 24 * 60 * 60;

/**
 * The answer of every refused verification.
 *
 * It is the same one for an unknown link, an expired one, an already used
 * one and a link that belongs to another account: a different message would
 * tell an attacker which of them he got right.
 */
export const INVALID_VERIFICATION_MESSAGE =
  'El enlace de verificación no es válido o ya venció';

/** Where the buyer is sent to confirm the email. */
const VERIFY_EMAIL_PATH = '/verify-email';

/**
 * The confirmation of the email of an account.
 *
 * The token is random and only its hash is stored, the same way the reset
 * and the invitation tokens work: a leaked database row cannot be turned
 * back into a working link.
 */
@Injectable()
export class VerificationService {
  private readonly logger = new Logger(VerificationService.name);

  constructor(
    @InjectRepository(EmailVerification)
    private readonly verifications: Repository<EmailVerification>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @Inject(MAILER) private readonly mailer: Mailer,
    private readonly config: ConfigService,
  ) {}

  /**
   * Issues a link for the account and sends it by mail.
   *
   * The previous links stop working: only the newest one is valid, so a mail
   * that was sent twice does not leave two ways in.
   */
  async sendVerificationEmail(user: User): Promise<void> {
    const email = user.email;
    if (!email) {
      throw new BadRequestException(
        'La cuenta no tiene un correo para confirmar',
      );
    }

    // The previous unused links expire: the newest one is the valid one.
    await this.verifications.update(
      { userId: user.id, usedAt: IsNull() },
      { expiresAt: new Date() },
    );

    const token = generateSecret();
    await this.verifications.save(
      this.verifications.create({
        userId: user.id,
        email,
        // Only the hash of the token is stored.
        tokenHash: hashSecret(token),
        expiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TTL_SECONDS * 1000),
        usedAt: null,
      }),
    );

    await this.mailer.send(
      email,
      'Confirma tu correo',
      `Hola, gracias por crear tu cuenta en Pedidos.\n\n` +
        `Confirma tu correo con este enlace:\n${this.buildLink(token)}\n\n` +
        `El enlace vence en ${Math.round(
          EMAIL_VERIFICATION_TTL_SECONDS / 3600,
        )} horas. Si no fuiste tú, ignora este mensaje.`,
    );
  }

  /**
   * Consumes the link and marks the email of the account as confirmed.
   *
   * The link is consumed with a conditional update: only the request that
   * finds the row still unused wins, so the same link cannot confirm the
   * account twice, not even in parallel.
   *
   * The account of the session is the one that has to match: the link
   * travels by mail, so anybody could have it, and only the owner of the
   * account can confirm it.
   */
  async verify(userId: string, token: string): Promise<void> {
    const verification = await this.verifications.findOne({
      where: { tokenHash: hashSecret(token) },
    });

    if (
      !verification ||
      verification.usedAt ||
      verification.expiresAt.getTime() <= Date.now() ||
      verification.userId !== userId
    ) {
      throw new BadRequestException(INVALID_VERIFICATION_MESSAGE);
    }

    const consumed = await this.verifications.update(
      { id: verification.id, usedAt: IsNull() },
      { usedAt: new Date() },
    );
    if (consumed.affected !== 1) {
      throw new BadRequestException(INVALID_VERIFICATION_MESSAGE);
    }

    await this.users.update({ id: userId }, { emailVerifiedAt: new Date() });
  }

  /**
   * Sends a new link for the account of the session.
   *
   * A delivery failure is logged and swallowed: the answer of the resend is
   * always the same, and a broken mailer must not turn it into a different
   * one.
   */
  async resend(userId: string): Promise<void> {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('La cuenta no existe');
    }

    try {
      await this.sendVerificationEmail(user);
    } catch (err) {
      this.logger.error(
        `Could not deliver the verification message: ${(err as Error).message}`,
      );
    }
  }

  private buildLink(token: string): string {
    const origin = this.config.get<string>('WEB_ORIGIN') ?? '';
    return `${origin}${VERIFY_EMAIL_PATH}?token=${encodeURIComponent(token)}`;
  }
}
