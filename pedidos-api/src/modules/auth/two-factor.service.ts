import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  decryptSecret,
  encryptSecret,
  generateTotpSecret,
  matchTotpStep,
  verifyTotpCode,
} from './two-factor-crypto';

/** The length of the key of AES-256, in bytes. */
const KEY_BYTES = 32;

/** The window of tolerance, in steps of 30 seconds, on each side. */
const CODE_WINDOW = 1;

/**
 * The second factor.
 *
 * The secret of the authenticator app is stored encrypted (AES-256-GCM) and
 * never in clear: a TOTP secret cannot be hashed the way a password is,
 * because verifying a code needs it readable. The key of the encryption
 * comes from the environment, and when it is missing the service refuses to
 * work with a clear message instead of quietly letting anybody in.
 */
@Injectable()
export class TwoFactorService {
  constructor(private readonly config: ConfigService) {}

  /**
   * Whether the server can encrypt and verify second factors.
   *
   * The key is optional at boot (so a deployment without it keeps running
   * for the accounts that do not use it), but the activation of the second
   * factor fails with a clear message when it is missing.
   */
  isConfigured(): boolean {
    return this.encryptionKey() !== null;
  }

  /** A fresh secret, in base32. */
  generateSecret(): string {
    return generateTotpSecret();
  }

  /** Encrypts a secret with the key of the environment. */
  encryptSecret(secret: string): string {
    return encryptSecret(secret, this.requireKey());
  }

  /** Decrypts what `encryptSecret` produced. */
  decryptSecret(payload: string): string {
    return decryptSecret(payload, this.requireKey());
  }

  /**
   * The URI that an authenticator app reads to enroll.
   *
   * The issuer is the name of the application and the account is the email
   * of the user: the app shows both, so the person can tell which entry is
   * theirs.
   */
  buildOtpAuthUri(params: {
    accountName: string;
    issuer: string;
    secret: string;
  }): string {
    const label = `${params.issuer}:${params.accountName}`;
    const query = new URLSearchParams({
      secret: params.secret,
      issuer: params.issuer,
      algorithm: 'SHA1',
      digits: '6',
      period: '30',
    });
    return `otpauth://totp/${encodeURIComponent(label)}?${query.toString()}`;
  }

  /**
   * Whether a code matches a secret in clear.
   *
   * The window of one step on each side absorbs the drift of the clock of
   * the phone.
   */
  verifyCode(secret: string, code: string): boolean {
    return verifyTotpCode(secret, code, { window: CODE_WINDOW });
  }

  /**
   * The step of the TOTP that a code belongs to, or null when the code
   * does not match.
   *
   * The step is what makes the code single-use: the login remembers the
   * last step it accepted for the user and refuses to accept it again.
   */
  matchStep(secret: string, code: string): number | null {
    return matchTotpStep(secret, code, { window: CODE_WINDOW });
  }

  /**
   * The key of the environment, or null when it is missing or malformed.
   */
  private encryptionKey(): Buffer | null {
    const raw = this.config.get<string>('TWO_FACTOR_ENCRYPTION_KEY');
    if (!raw) return null;
    const key = Buffer.from(raw, 'base64');
    return key.length === KEY_BYTES ? key : null;
  }

  private requireKey(): Buffer {
    const key = this.encryptionKey();
    if (!key) {
      throw new ServiceUnavailableException(
        'La verificación en dos pasos no está configurada en este servidor',
      );
    }
    return key;
  }
}
