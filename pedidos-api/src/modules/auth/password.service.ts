import { Injectable } from '@nestjs/common';
import {
  ARGON2_OPTIONS,
  hashPassword,
  needsRehash,
  verifyPassword,
} from './password-hash';

/**
 * Password hashing.
 *
 * The implementation lives in `password-hash.ts`, which has no dependency on
 * Nest: the seed is a plain script and it has to hash exactly the way the
 * login verifies. This service only exposes it to the Nest container.
 */
@Injectable()
export class PasswordService {
  async hash(plain: string): Promise<string> {
    return hashPassword(plain);
  }

  async verify(hash: string, plain: string): Promise<boolean> {
    return verifyPassword(hash, plain);
  }

  /**
   * True when the stored digest was made with another algorithm or with
   * parameters that are not the current ones, so it has to be replaced.
   */
  needsRehash(hash: string): boolean {
    return needsRehash(hash);
  }
}

// Re-exported for the callers that imported the parameters from here.
export { ARGON2_OPTIONS };
