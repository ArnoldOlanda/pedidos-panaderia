import { PasswordService } from './password.service';

describe('PasswordService', () => {
  const service = new PasswordService();

  it('hashes with argon2id and never twice to the same string', async () => {
    const first = await service.hash('correct horse battery staple');
    const second = await service.hash('correct horse battery staple');

    expect(first).toMatch(/^\$argon2id\$/);
    expect(second).toMatch(/^\$argon2id\$/);
    expect(first).not.toBe(second);
  });

  it('accepts the right password and rejects a wrong one', async () => {
    const hash = await service.hash('correct horse battery staple');

    await expect(service.verify(hash, 'correct horse battery staple')).resolves.toBe(true);
    await expect(service.verify(hash, 'wrong password')).resolves.toBe(false);
  });

  it('treats a malformed stored hash as a failed verification, not a crash', async () => {
    await expect(service.verify('not-a-hash', 'whatever')).resolves.toBe(false);
  });

  it('does not need a rehash for a freshly created hash', async () => {
    const hash = await service.hash('correct horse battery staple');

    expect(service.needsRehash(hash)).toBe(false);
  });

  it('needs a rehash when the stored hash uses another algorithm', () => {
    // Same shape as an argon2id digest, but the algorithm segment says argon2i.
    const argon2i =
      '$argon2i$v=19$m=19456,t=2,p=1$c29tZXNhbHRzb21lc2FsdA$0oJ8YQ0h0h0h0h0h0h0h0h0h0h0h0h0h0h0h0h0h0h0';

    expect(service.needsRehash(argon2i)).toBe(true);
  });

  it('needs a rehash when the stored hash uses older parameters', () => {
    const cheap =
      '$argon2id$v=19$m=4096,t=1,p=1$c29tZXNhbHRzb21lc2FsdA$0oJ8YQ0h0h0h0h0h0h0h0h0h0h0h0h0h0h0h0h0h0h0';

    expect(service.needsRehash(cheap)).toBe(true);
  });

  it('needs a rehash when there is no stored hash at all', () => {
    expect(service.needsRehash('')).toBe(true);
    expect(service.needsRehash('not-a-hash')).toBe(true);
  });
});
