import { createHash, randomBytes } from 'crypto';

/**
 * One-off secrets (session tokens, reset tokens, invitation tokens) are
 * random and long enough to be unguessable.
 */
export function generateSecret(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

/**
 * Only the digest of a secret is stored, so a leaked database row cannot be
 * turned back into a working token.
 */
export function hashSecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}
