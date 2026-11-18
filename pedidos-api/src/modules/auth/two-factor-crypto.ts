import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'crypto';

/**
 * The crypto of the second factor, without any Nest dependency.
 *
 * The TOTP implementation follows RFC 6238 (the algorithm every
 * authenticator app speaks) and the secrets travel in base32 (RFC 4648),
 * which is what the `otpauth://` URI expects.
 */

/** The length of a TOTP secret in bytes: 160 bits, the RFC 4226 default. */
const SECRET_BYTES = 20;

/** The length of the code, in digits. */
const CODE_DIGITS = 6;

/** The length of a step, in seconds. */
const STEP_SECONDS = 30;

/** The size of the key of AES-256, in bytes. */
const KEY_BYTES = 32;

/** The size of the initialization vector of AES-GCM, in bytes. */
const IV_BYTES = 12;

/** The size of the authentication tag of AES-GCM, in bytes. */
const TAG_BYTES = 16;

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/**
 * Encodes bytes in base32, without padding.
 *
 * The authenticator apps read the secret of the `otpauth://` URI as base32,
 * and the padding is never part of it.
 */
export function base32Encode(data: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';

  for (const byte of data) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

/**
 * Decodes a base32 string, ignoring the case, the spaces and the padding.
 */
export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[\s=]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (const char of clean) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index === -1) {
      throw new Error(`Invalid base32 character: ${char}`);
    }
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/**
 * A fresh TOTP secret, in base32.
 */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(SECRET_BYTES));
}

/**
 * The TOTP code of a secret at a given moment.
 *
 * The counter is the number of steps since the epoch, and the digest is
 * truncated dynamically, exactly as RFC 4226 describes.
 */
export function generateTotpCode(
  secret: string,
  timestamp: number = Date.now(),
): string {
  const key = base32Decode(secret);
  const counter = Math.floor(timestamp / 1000 / STEP_SECONDS);

  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(BigInt(counter));

  const digest = createHmac('sha1', key).update(buffer).digest();
  const offset = digest[digest.length - 1] & 0x0f;

  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);

  return String(binary % 10 ** CODE_DIGITS).padStart(CODE_DIGITS, '0');
}

/**
 * The step of the TOTP that a code belongs to.
 *
 * The step is the counter of the RFC 4226 that the code was computed with:
 * the number of periods of thirty seconds since the epoch. It is what
 * makes a code single-use: the server remembers the last step it accepted
 * and refuses to accept the same one again.
 *
 * The comparison is constant time, and the window covers the neighbouring
 * steps: the clock of a phone drifts, and a person typing the code at the
 * boundary of a step would otherwise be told that the code is wrong.
 *
 * The three steps of the window are always calculated and compared, with
 * no early return: the time of the answer must not tell which step
 * matched. When more than one step produces the same code (it is
 * practically impossible, but it does happen), the oldest one wins, so a
 * phone whose clock is ahead does not have to wait for the next code.
 *
 * The secret is expected in base32 and the code in digits; anything else is
 * a wrong code, never an error.
 */
export function matchTotpStep(
  secret: string,
  code: string,
  options: { window?: number; timestamp?: number } = {},
): number | null {
  const window = options.window ?? 1;
  const timestamp = options.timestamp ?? Date.now();

  const normalized = String(code ?? '').replace(/[\s-]/g, '');
  if (!/^\d{6}$/.test(normalized)) {
    return null;
  }

  let key: Buffer;
  try {
    key = base32Decode(secret);
  } catch {
    return null;
  }
  if (key.length === 0) {
    return null;
  }

  const step = Math.floor(timestamp / 1000 / STEP_SECONDS);
  const expected = Buffer.from(normalized, 'utf8');
  let matched: number | null = null;

  for (let offset = -window; offset <= window; offset += 1) {
    const counter = step + offset;
    const buffer = Buffer.alloc(8);
    buffer.writeBigUInt64BE(BigInt(counter));

    const digest = createHmac('sha1', key).update(buffer).digest();
    const index = digest[digest.length - 1] & 0x0f;
    const binary =
      ((digest[index] & 0x7f) << 24) |
      ((digest[index + 1] & 0xff) << 16) |
      ((digest[index + 2] & 0xff) << 8) |
      (digest[index + 3] & 0xff);
    const candidate = Buffer.from(
      String(binary % 10 ** CODE_DIGITS).padStart(CODE_DIGITS, '0'),
      'utf8',
    );

    if (
      candidate.length === expected.length &&
      timingSafeEqual(candidate, expected) &&
      (matched === null || counter < matched)
    ) {
      matched = counter;
    }
  }

  return matched;
}

/**
 * Whether a code matches the secret.
 *
 * It is the wrapper of `matchTotpStep`: the step is what the service
 * needs to make the code single-use, and the boolean is what the callers
 * that only ask "is it right?" need.
 */
export function verifyTotpCode(
  secret: string,
  code: string,
  options: { window?: number; timestamp?: number } = {},
): boolean {
  return matchTotpStep(secret, code, options) !== null;
}

/**
 * Encrypts a secret with AES-256-GCM.
 *
 * The result is `base64(iv || tag || ciphertext)`: the initialization vector
 * is random per call, so encrypting the same secret twice gives two
 * different results, and the authentication tag is what makes a tampered
 * ciphertext fail to decrypt.
 */
export function encryptSecret(plain: string, key: Buffer): string {
  if (key.length !== KEY_BYTES) {
    throw new Error(
      `The two factor encryption key must be ${KEY_BYTES} bytes long`,
    );
  }
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plain, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString('base64');
}

/**
 * Decrypts what `encryptSecret` produced.
 *
 * A wrong key, a tampered ciphertext or a truncated payload all throw: the
 * secret is never used half-decrypted.
 */
export function decryptSecret(payload: string, key: Buffer): string {
  if (key.length !== KEY_BYTES) {
    throw new Error(
      `The two factor encryption key must be ${KEY_BYTES} bytes long`,
    );
  }
  const raw = Buffer.from(payload, 'base64');
  if (raw.length <= IV_BYTES + TAG_BYTES) {
    throw new Error('The encrypted two factor secret is malformed');
  }
  const iv = raw.subarray(0, IV_BYTES);
  const tag = raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
  const encrypted = raw.subarray(IV_BYTES + TAG_BYTES);

  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString(
    'utf8',
  );
}
