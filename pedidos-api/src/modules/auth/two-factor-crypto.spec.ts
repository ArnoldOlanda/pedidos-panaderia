import { randomBytes } from 'crypto';
import {
  base32Decode,
  base32Encode,
  decryptSecret,
  encryptSecret,
  generateTotpCode,
  generateTotpSecret,
  verifyTotpCode,
} from './two-factor-crypto';

/**
 * The TOTP implementation is checked against the test vectors of RFC 6238
 * (appendix B): the same secret and the same moments have to produce the
 * same codes that the standard publishes. A home-made implementation that
 * agrees with the vectors agrees with the authenticator apps.
 */
const RFC_SECRET_ASCII = '12345678901234567890';
const RFC_SECRET = base32Encode(Buffer.from(RFC_SECRET_ASCII, 'ascii'));

const KEY = Buffer.alloc(32, 7);

describe('base32', () => {
  it('encodes without padding, as the authenticator apps expect', () => {
    expect(base32Encode(Buffer.from('foobar', 'ascii'))).toBe('MZXW6YTBOI');
    expect(base32Encode(Buffer.from('f', 'ascii'))).toBe('MY');
  });

  it('decodes what it encoded, ignoring the case and the padding', () => {
    const data = randomBytes(20);
    expect(base32Decode(base32Encode(data)).equals(data)).toBe(true);
    expect(base32Decode(base32Encode(data).toLowerCase()).equals(data)).toBe(
      true,
    );
  });

  it('refuses a character that is not base32', () => {
    expect(() => base32Decode('MZXW6YTB1')).toThrow();
  });
});

describe('the TOTP codes', () => {
  const vectors: Array<[number, string]> = [
    [59, '287082'],
    [1111111109, '081804'],
    [1111111111, '050471'],
    [1234567890, '005924'],
    [2000000000, '279037'],
    [20000000000, '353130'],
  ];

  it.each(vectors)(
    'matches the vector of RFC 6238 at %i seconds',
    (seconds, expected) => {
      expect(generateTotpCode(RFC_SECRET, seconds * 1000)).toBe(expected);
    },
  );

  it('generates a secret of 32 base32 characters', () => {
    const secret = generateTotpSecret();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
  });

  it('generates a different secret every time', () => {
    expect(generateTotpSecret()).not.toBe(generateTotpSecret());
  });
});

describe('the verification of a code', () => {
  const now = 1_700_000_000_000;

  it('accepts the code of the current step', () => {
    const code = generateTotpCode(RFC_SECRET, now);
    expect(verifyTotpCode(RFC_SECRET, code, { timestamp: now })).toBe(true);
  });

  it('accepts the code of the previous and of the next step', () => {
    const previous = generateTotpCode(RFC_SECRET, now - 30_000);
    const next = generateTotpCode(RFC_SECRET, now + 30_000);

    expect(verifyTotpCode(RFC_SECRET, previous, { timestamp: now })).toBe(true);
    expect(verifyTotpCode(RFC_SECRET, next, { timestamp: now })).toBe(true);
  });

  it('refuses the code of a step outside the window', () => {
    const old = generateTotpCode(RFC_SECRET, now - 90_000);

    expect(verifyTotpCode(RFC_SECRET, old, { timestamp: now })).toBe(false);
  });

  it('refuses a code that is not six digits', () => {
    expect(verifyTotpCode(RFC_SECRET, '12345', { timestamp: now })).toBe(false);
    expect(verifyTotpCode(RFC_SECRET, 'abcdef', { timestamp: now })).toBe(false);
    expect(verifyTotpCode(RFC_SECRET, '', { timestamp: now })).toBe(false);
  });

  it('ignores the spaces and the dashes of a copied code', () => {
    const code = generateTotpCode(RFC_SECRET, now);
    const spaced = `${code.slice(0, 3)} ${code.slice(3)}`;

    expect(verifyTotpCode(RFC_SECRET, spaced, { timestamp: now })).toBe(true);
  });

  it('refuses a code of another secret', () => {
    const code = generateTotpCode(generateTotpSecret(), now);
    expect(verifyTotpCode(RFC_SECRET, code, { timestamp: now })).toBe(false);
  });
});

describe('the encryption of the secret', () => {
  it('gives back what it encrypted', () => {
    const secret = generateTotpSecret();
    const payload = encryptSecret(secret, KEY);

    expect(decryptSecret(payload, KEY)).toBe(secret);
  });

  it('does not put the secret in the payload', () => {
    const secret = generateTotpSecret();
    const payload = encryptSecret(secret, KEY);

    expect(payload).not.toContain(secret);
    expect(Buffer.from(payload, 'base64').toString('utf8')).not.toContain(
      secret,
    );
  });

  it('gives a different payload every time', () => {
    const secret = generateTotpSecret();

    expect(encryptSecret(secret, KEY)).not.toBe(encryptSecret(secret, KEY));
  });

  it('refuses a payload that was tampered with', () => {
    const payload = encryptSecret('secret', KEY);
    const raw = Buffer.from(payload, 'base64');
    raw[raw.length - 1] ^= 0xff;

    expect(() => decryptSecret(raw.toString('base64'), KEY)).toThrow();
  });

  it('refuses a payload that was encrypted with another key', () => {
    const payload = encryptSecret('secret', KEY);
    const otherKey = Buffer.alloc(32, 9);

    expect(() => decryptSecret(payload, otherKey)).toThrow();
  });

  it('refuses a key that is not 32 bytes long', () => {
    expect(() => encryptSecret('secret', Buffer.alloc(16))).toThrow();
    expect(() => decryptSecret('whatever', Buffer.alloc(16))).toThrow();
  });
});
