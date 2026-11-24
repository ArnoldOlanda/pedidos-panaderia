import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { generateTotpCode } from './two-factor-crypto';
import { TwoFactorService } from './two-factor.service';

const KEY = Buffer.alloc(32, 3).toString('base64');

function config(values: Record<string, string | undefined>): ConfigService {
  return {
    get: jest.fn((key: string) => values[key]),
  } as unknown as ConfigService;
}

describe('the two factor service', () => {
  it('says it is not configured when the encryption key is missing', () => {
    const service = new TwoFactorService(config({}));

    expect(service.isConfigured()).toBe(false);
  });

  it('says it is not configured when the encryption key is not 32 bytes', () => {
    const service = new TwoFactorService(
      config({ TWO_FACTOR_ENCRYPTION_KEY: Buffer.alloc(16).toString('base64') }),
    );

    expect(service.isConfigured()).toBe(false);
  });

  it('refuses to work with a clear message when the key is missing', () => {
    const service = new TwoFactorService(config({}));

    expect(() => service.encryptSecret('secret')).toThrow(
      ServiceUnavailableException,
    );
    expect(() => service.encryptSecret('secret')).toThrow(
      /verificación en dos pasos/i,
    );
  });

  it('encrypts a secret and gives it back', () => {
    const service = new TwoFactorService(
      config({ TWO_FACTOR_ENCRYPTION_KEY: KEY }),
    );
    const secret = service.generateSecret();

    const payload = service.encryptSecret(secret);
    expect(payload).not.toContain(secret);
    expect(service.decryptSecret(payload)).toBe(secret);
  });

  it('generates a secret that an authenticator app can read', () => {
    const service = new TwoFactorService(
      config({ TWO_FACTOR_ENCRYPTION_KEY: KEY }),
    );

    expect(service.generateSecret()).toMatch(/^[A-Z2-7]{32}$/);
  });

  it('builds the URI that the authenticator app reads', () => {
    const service = new TwoFactorService(
      config({ TWO_FACTOR_ENCRYPTION_KEY: KEY }),
    );
    const uri = service.buildOtpAuthUri({
      accountName: 'ana@example.com',
      issuer: 'Pedidos',
      secret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
    });

    expect(uri.startsWith('otpauth://totp/')).toBe(true);
    expect(uri).toContain('secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP');
    expect(uri).toContain('issuer=Pedidos');
    expect(uri).toContain('algorithm=SHA1');
    expect(uri).toContain('digits=6');
    expect(uri).toContain('period=30');
  });

  it('escapes the parts of the URI that are not safe', () => {
    const service = new TwoFactorService(
      config({ TWO_FACTOR_ENCRYPTION_KEY: KEY }),
    );
    const uri = service.buildOtpAuthUri({
      accountName: 'ana@example.com',
      issuer: 'Panadería del Barrio',
      secret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
    });

    expect(uri).not.toContain(' ');
    expect(uri).toContain('issuer=Panader%C3%ADa');
  });

  it('verifies a code against the secret in clear', () => {
    const service = new TwoFactorService(
      config({ TWO_FACTOR_ENCRYPTION_KEY: KEY }),
    );
    const secret = service.generateSecret();
    const payload = service.encryptSecret(secret);
    const clear = service.decryptSecret(payload);

    const code = generateTotpCode(clear);
    expect(service.verifyCode(clear, code)).toBe(true);
    expect(service.verifyCode(clear, '000000')).toBe(false);
  });

  it('says which step of the TOTP a code belongs to', () => {
    // The step is what makes the code single-use: the server remembers the
    // last accepted step and refuses to accept the same one again.
    const service = new TwoFactorService(
      config({ TWO_FACTOR_ENCRYPTION_KEY: KEY }),
    );
    const secret = service.generateSecret();
    const now = Date.now();
    const code = generateTotpCode(secret, now);

    expect(service.matchStep(secret, code)).toBe(Math.floor(now / 1000 / 30));
  });

  it('has no step for a code that does not match', () => {
    const service = new TwoFactorService(
      config({ TWO_FACTOR_ENCRYPTION_KEY: KEY }),
    );
    const secret = service.generateSecret();

    expect(service.matchStep(secret, '000000')).toBeNull();
  });
});
