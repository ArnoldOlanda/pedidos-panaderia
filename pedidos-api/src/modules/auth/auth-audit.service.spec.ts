import { Logger } from '@nestjs/common';
import { AuthAuditService } from './auth-audit.service';

// @nestjs/typeorm@12 ships pure ESM, which jest cannot parse. The service
// imports it transitively, so it is stubbed the same way the other specs in
// this repo do.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  getRepositoryToken: () => 'REPO',
}));

interface Repo {
  create: jest.Mock;
  save: jest.Mock;
}

function makeRepo(overrides: Partial<Repo> = {}): Repo {
  return {
    create: jest.fn((data: unknown) => ({ ...(data as object) })),
    save: jest.fn(async (row: unknown) => row),
    ...overrides,
  };
}

describe('AuthAuditService', () => {
  it('records the event', async () => {
    const repo = makeRepo();
    const service = new AuthAuditService(repo as never);

    await service.record({
      userId: 'user-1',
      email: 'ana@example.com',
      event: 'login.success',
      ip: '127.0.0.1',
      userAgent: 'jest',
      metadata: { sessionId: 'session-1' },
    });

    expect(repo.save).toHaveBeenCalledTimes(1);
    expect(repo.create).toHaveBeenCalledWith({
      userId: 'user-1',
      email: 'ana@example.com',
      event: 'login.success',
      ip: '127.0.0.1',
      userAgent: 'jest',
      metadata: { sessionId: 'session-1' },
    });
  });

  it('records the null fields as null, so the columns keep their shape', async () => {
    const repo = makeRepo();
    const service = new AuthAuditService(repo as never);

    await service.record({ event: 'login.failure', email: 'nadie@example.com' });

    expect(repo.create).toHaveBeenCalledWith({
      userId: null,
      email: 'nadie@example.com',
      event: 'login.failure',
      ip: null,
      userAgent: null,
      metadata: null,
    });
  });

  it('never throws when the repository fails', async () => {
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const repo = makeRepo({
      save: jest.fn().mockRejectedValue(new Error('the database is down')),
    });
    const service = new AuthAuditService(repo as never);

    await expect(
      service.record({ event: 'login.success', userId: 'user-1' }),
    ).resolves.toBeUndefined();

    // The failure is reported, not hidden.
    expect(error).toHaveBeenCalled();
    expect(String(error.mock.calls[0][0])).toContain('login.success');
  });

  it('never writes the code, the challenge or the secret of the second factor', async () => {
    const repo = makeRepo();
    const service = new AuthAuditService(repo as never);

    await service.record({
      event: 'two_factor.failed',
      metadata: {
        code: '123456',
        challengeToken: 'challenge-token',
        twoFactorSecret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
        otpauth: 'otpauth://totp/x',
        totpSecret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
      },
    });

    const written = repo.create.mock.calls[0][0] as {
      metadata: Record<string, unknown>;
    };
    const serialized = JSON.stringify(written.metadata);

    expect(serialized).not.toContain('123456');
    expect(serialized).not.toContain('challenge-token');
    expect(serialized).not.toContain('JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP');
    expect(serialized).not.toContain('otpauth://totp/x');
  });

  it('never writes a password, a hash or a token, whatever the caller passes', async () => {
    const repo = makeRepo();
    const service = new AuthAuditService(repo as never);

    await service.record({
      event: 'login.failure',
      metadata: {
        password: 'correct horse battery staple',
        passwordHash: '$argon2id$v=19$m=19456,t=2,p=1$salt$digest',
        token: 'reset-token',
        sessionId: 'session-1',
        nested: { secret: 'shh' },
      },
    });

    const written = repo.create.mock.calls[0][0] as {
      metadata: Record<string, unknown>;
    };
    const serialized = JSON.stringify(written.metadata);

    expect(serialized).not.toContain('correct horse battery staple');
    expect(serialized).not.toContain('$argon2id');
    expect(serialized).not.toContain('reset-token');
    expect(serialized).not.toContain('shh');
    // The context that is not a secret is still there.
    expect(written.metadata.sessionId).toBe('session-1');
  });
});
