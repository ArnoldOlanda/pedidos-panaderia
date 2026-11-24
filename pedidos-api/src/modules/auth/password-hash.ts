import * as argon2 from 'argon2';

/**
 * The hashing parameters of the moment. They follow the OWASP recommendation
 * for argon2id: 19 MiB of memory, two iterations, one lane.
 *
 * They are part of the stored hash, so they can be raised later without
 * invalidating the existing passwords: a hash made with older parameters is
 * detected by `needsRehash` and replaced transparently on the next login.
 */
export const ARGON2_OPTIONS = {
  // The runtime of argon2 expects the numeric algorithm constant, while the
  // published typings describe the same field with the algorithm name. The
  // cast bridges the two; the encoded digest always says "argon2id".
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as unknown as argon2.HashOptions;

/**
 * The encoded form of an argon2 digest:
 * `$argon2id$v=19$m=19456,t=2,p=1$<salt>$<digest>`.
 */
const ENCODED_HASH =
  /^\$(argon2id|argon2i|argon2d)\$v=(\d+)\$m=(\d+),t=(\d+),p=(\d+)\$/;

/** The algorithm this application stores. */
const ALGORITHM = 'argon2id';

interface ParsedHash {
  algorithm: string;
  memoryCost: number;
  timeCost: number;
  parallelism: number;
}

function parseEncodedHash(hash: string): ParsedHash | null {
  const match = ENCODED_HASH.exec(hash);
  if (!match) return null;
  return {
    algorithm: match[1],
    memoryCost: Number(match[3]),
    timeCost: Number(match[4]),
    parallelism: Number(match[5]),
  };
}

/**
 * The hashing of passwords, with no dependency on Nest.
 *
 * The seed is a plain script: it has to hash the password of the owner the
 * same way the login verifies it, and it cannot reach an injected provider.
 * The functions live here so both paths share one implementation, and
 * `PasswordService` is a thin wrapper around them.
 */
export async function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, ARGON2_OPTIONS);
}

/**
 * The verification is delegated to argon2 on purpose: comparing the digests
 * by hand is where timing leaks come from, and argon2's `verify` is the
 * constant-time-safe path.
 */
export async function verifyPassword(
  hash: string,
  plain: string,
): Promise<boolean> {
  if (!hash) return false;
  try {
    return await argon2.verify(hash, plain);
  } catch {
    // A stored value that is not a readable digest can never match. It is
    // a failed verification, not a server error.
    return false;
  }
}

/**
 * True when the stored digest was made with another algorithm or with
 * parameters that are not the current ones, so it has to be replaced.
 */
export function needsRehash(hash: string): boolean {
  const parsed = parseEncodedHash(hash);
  if (!parsed) return true;
  return (
    parsed.algorithm !== ALGORITHM ||
    parsed.memoryCost !== ARGON2_OPTIONS.memoryCost ||
    parsed.timeCost !== ARGON2_OPTIONS.timeCost ||
    parsed.parallelism !== ARGON2_OPTIONS.parallelism
  );
}
