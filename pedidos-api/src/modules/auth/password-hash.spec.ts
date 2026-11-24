import {
  ARGON2_OPTIONS,
  hashPassword,
  needsRehash,
  verifyPassword,
} from './password-hash';

describe('the password hashing', () => {
  it('hashes with argon2id and never twice to the same string', async () => {
    const first = await hashPassword('correct horse battery staple');
    const second = await hashPassword('correct horse battery staple');

    expect(first).toMatch(/^\$argon2id\$/);
    expect(second).toMatch(/^\$argon2id\$/);
    expect(first).not.toBe(second);
  });

  it('accepts the right password and rejects a wrong one', async () => {
    const hash = await hashPassword('correct horse battery staple');

    await expect(
      verifyPassword(hash, 'correct horse battery staple'),
    ).resolves.toBe(true);
    await expect(verifyPassword(hash, 'wrong password')).resolves.toBe(false);
  });

  it('treats a malformed stored hash as a failed verification, not a crash', async () => {
    await expect(verifyPassword('not-a-hash', 'whatever')).resolves.toBe(false);
    await expect(verifyPassword('', 'whatever')).resolves.toBe(false);
  });

  it('does not need a rehash for a freshly created hash', async () => {
    const hash = await hashPassword('correct horse battery staple');

    expect(needsRehash(hash)).toBe(false);
  });

  it('needs a rehash when the stored hash uses older parameters', () => {
    const cheap =
      '$argon2id$v=19$m=4096,t=1,p=1$c29tZXNhbHRzb21lc2FsdA$0oJ8YQ0h0h0h0h0h0h0h0h0h0h0h0h0h0h0h0h0h0h0h0';

    expect(needsRehash(cheap)).toBe(true);
    expect(needsRehash('')).toBe(true);
  });

  it('stores the parameters it hashes with, so they can be raised later', () => {
    expect(ARGON2_OPTIONS.memoryCost).toBe(19456);
    expect(ARGON2_OPTIONS.timeCost).toBe(2);
    expect(ARGON2_OPTIONS.parallelism).toBe(1);
  });
});
