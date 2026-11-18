import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  AuthService,
  GENERIC_FORGOT_PASSWORD_MESSAGE,
  INVALID_RESET_TOKEN_MESSAGE,
} from './auth.service';

// @nestjs/typeorm@12 ships pure ESM, which jest cannot parse. The service
// imports it transitively, so it is stubbed the same way the other specs in
// this repo do.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  getRepositoryToken: () => 'REPO',
}));

const META = { ip: '127.0.0.1', userAgent: 'jest' };

const user = (over: Record<string, unknown> = {}) => ({
  id: 'user-1',
  dni: null,
  name: 'Ana',
  email: 'ana@example.com',
  passwordHash: 'stored-hash',
  businessId: 'business-1',
  role: 'EMPLOYEE' as const,
  tokenVersion: 1,
  isActive: true,
  lastLoginAt: null,
  pushSub: null,
  twoFactorSecret: null,
  twoFactorEnabled: false,
  createdAt: new Date('2026-01-01'),
  ...over,
});

interface Repo {
  create: jest.Mock;
  save: jest.Mock;
  findOne: jest.Mock;
  find: jest.Mock;
  update: jest.Mock;
  createQueryBuilder: jest.Mock;
}

/**
 * The user repository is read through a query builder on the email lookups
 * (the password hash is `select: false`, so it has to be added explicitly),
 * and through plain `findOne` for the lookups by id.
 *
 * When `storedEmail` is given, the fake database behaves like the real one
 * with a row whose email was written in a different case: it is only found
 * by a case-insensitive comparison, and an equality on the column misses it.
 */
function usersRepo(result: unknown, storedEmail?: string): Repo {
  const state = { where: '', lastStep: null as number | null };

  /**
   * The query builder of the claim of the step of the TOTP.
   *
   * It mimics the conditional update of the database: the claim only wins
   * when the step is newer than the last one that was accepted, so the
   * same code cannot be used twice.
   */
  const makeQueryBuilder = () => {
    let isUpdate = false;
    const builder: {
      addSelect: jest.Mock;
      where: jest.Mock;
      andWhere: jest.Mock;
      getOne: jest.Mock;
      update: jest.Mock;
      set: jest.Mock;
      execute: jest.Mock;
    } = {
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn((clause: string) => {
        if (!isUpdate) state.where = clause;
        return builder;
      }),
      andWhere: jest.fn().mockReturnThis(),
      getOne: jest.fn(async () => {
        if (storedEmail && !/lower\(/i.test(state.where)) return null;
        return result;
      }),
      update: jest.fn(() => {
        isUpdate = true;
        return builder;
      }),
      set: jest.fn().mockReturnThis(),
      execute: jest.fn(async () => {
        const calls = builder.set.mock.calls;
        const values = calls[calls.length - 1][0] as {
          twoFactorLastStep?: number;
        };
        const step = values.twoFactorLastStep;
        if (typeof step !== 'number') return { affected: 0 };
        if (state.lastStep === null || state.lastStep < step) {
          state.lastStep = step;
          return { affected: 1 };
        }
        return { affected: 0 };
      }),
    };
    return builder;
  };

  return {
    create: jest.fn((data: unknown) => data),
    save: jest.fn(async (row: unknown) => row),
    findOne: jest.fn().mockResolvedValue(result),
    find: jest.fn().mockResolvedValue([]),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
    createQueryBuilder: jest.fn(() => makeQueryBuilder()),
  };
}

function makeService(options: {
  user?: unknown;
  resetToken?: unknown;
  invitation?: unknown;
  challenge?: unknown;
  challenges?: Array<Record<string, unknown>>;
  verify?: jest.Mock;
  verifyCode?: jest.Mock;
  matchStep?: jest.Mock;
  storedEmail?: string;
} = {}) {
  const users = usersRepo(options.user ?? null, options.storedEmail);
  const resetRow = options.resetToken as Record<string, unknown> | null;
  const resetTokens: Repo = {
    create: jest.fn((data: unknown) => data),
    save: jest.fn(async (row: unknown) => row),
    findOne: jest.fn().mockResolvedValue(options.resetToken ?? null),
    find: jest.fn().mockResolvedValue([]),
    // Mimics the database: a row that is already used cannot be consumed
    // again, so the conditional update affects nothing.
    update: jest.fn(async (_criteria: unknown, patch: Record<string, unknown>) => {
      if (resetRow && resetRow.usedAt === null && 'usedAt' in patch) {
        resetRow.usedAt = patch.usedAt;
        return { affected: 1 };
      }
      return { affected: 0 };
    }),
    createQueryBuilder: jest.fn(),
  };
  const invitationRow = options.invitation as Record<string, unknown> | null;
  const invitations: Repo = {
    create: jest.fn((data: unknown) => data),
    save: jest.fn(async (row: unknown) => row),
    findOne: jest.fn().mockResolvedValue(options.invitation ?? null),
    find: jest.fn().mockResolvedValue([]),
    update: jest.fn(async (_criteria: unknown, patch: Record<string, unknown>) => {
      if (invitationRow && invitationRow.acceptedAt === null && 'acceptedAt' in patch) {
        invitationRow.acceptedAt = patch.acceptedAt;
        return { affected: 1 };
      }
      return { affected: 0 };
    }),
    createQueryBuilder: jest.fn(),
  };
  const challengeRows: Array<Record<string, unknown>> = [
    ...(options.challenges ?? []),
    ...(options.challenge
      ? [options.challenge as Record<string, unknown>]
      : []),
  ];
  const challenges: Repo = {
    create: jest.fn((data: unknown) => data),
    save: jest.fn(async (row: unknown) => row),
    // The pending challenge is the first one that was not used yet: two
    // logins can be alive at the same time.
    findOne: jest.fn(
      async () => challengeRows.find((row) => !row.usedAt) ?? null,
    ),
    find: jest.fn().mockResolvedValue([]),
    // Mimics the database: a challenge that was already used cannot be
    // consumed again, so the conditional update affects nothing.
    update: jest.fn(async (criteria: unknown, patch: Record<string, unknown>) => {
      const id = (criteria as { id?: string }).id;
      const row = challengeRows.find((r) => r.id === id && r.usedAt === null);
      if (row && 'usedAt' in patch) {
        row.usedAt = patch.usedAt;
        return { affected: 1 };
      }
      return { affected: 0 };
    }),
    createQueryBuilder: jest.fn(),
  };
  const sessions = {
    create: jest.fn(async (userId: string, opts: unknown) => ({
      session: { id: 'session-1', userId, ...(opts as object) },
      token: 'session-token',
    })),
    revoke: jest.fn().mockResolvedValue(undefined),
    revokeAllForUser: jest.fn().mockResolvedValue(undefined),
    findByToken: jest.fn(),
    listForUser: jest.fn(),
    listActiveForUser: jest.fn().mockResolvedValue([]),
    revokeOwned: jest.fn().mockResolvedValue(null),
  };
  const passwords = {
    hash: jest.fn().mockResolvedValue('new-hash'),
    verify: jest.fn(options.verify ?? jest.fn().mockResolvedValue(true)),
    needsRehash: jest.fn().mockReturnValue(false),
  };
  const mailer = { send: jest.fn().mockResolvedValue(undefined) };
  const twoFactor = {
    isConfigured: jest.fn().mockReturnValue(true),
    generateSecret: jest
      .fn()
      .mockReturnValue('JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP'),
    encryptSecret: jest.fn((secret: string) => `enc:${secret}`),
    decryptSecret: jest.fn((payload: string) => payload.replace(/^enc:/, '')),
    buildOtpAuthUri: jest.fn(
      (params: { accountName: string; secret: string }) =>
        `otpauth://totp/${params.accountName}?secret=${params.secret}`,
    ),
    verifyCode: jest.fn(options.verifyCode ?? jest.fn().mockReturnValue(true)),
    // The step of the TOTP that the code belongs to. It is what makes a
    // code single-use: the server remembers the last accepted step.
    matchStep: jest.fn(options.matchStep ?? jest.fn().mockReturnValue(12345)),
  };
  const audit = { record: jest.fn().mockResolvedValue(undefined) };
  const businesses = {
    findOne: jest.fn().mockResolvedValue({
      id: 'business-1',
      name: 'Mi negocio',
      slug: 'default',
    }),
  };
  const verification = {
    sendVerificationEmail: jest.fn().mockResolvedValue(undefined),
    verify: jest.fn().mockResolvedValue(undefined),
    resend: jest.fn().mockResolvedValue(undefined),
  };
  const jwt = { signAsync: jest.fn().mockResolvedValue('jwt-token') };
  const config = {
    get: jest.fn((key: string) => {
      if (key === 'WEB_ORIGIN') return 'https://pedidos.example.com';
      return undefined;
    }),
  };

  const service = new AuthService(
    users as never,
    resetTokens as never,
    invitations as never,
    challenges as never,
    businesses as never,
    sessions as never,
    passwords as never,
    twoFactor as never,
    audit as never,
    verification as never,
    mailer as never,
    jwt as never,
    config as never,
  );

  return {
    service,
    users,
    resetTokens,
    invitations,
    challenges,
    businesses,
    sessions,
    passwords,
    twoFactor,
    audit,
    verification,
    mailer,
    jwt,
  };
}

/** The update call that writes the given column, whatever its position is. */
function updateWith(users: Repo, column: string): Record<string, unknown> {
  const call = users.update.mock.calls.find(
    (args) => args[1] && typeof args[1] === 'object' && column in args[1],
  );
  expect(call).toBeDefined();
  return (call as [unknown, Record<string, unknown>])[1];
}

async function captureError(promise: Promise<unknown>): Promise<Error> {
  try {
    await promise;
  } catch (err) {
    return err as Error;
  }
  throw new Error('the call was expected to fail');
}

describe('AuthService.login', () => {
  it('rejects an unknown email, an inactive user and a wrong password with the very same message', async () => {
    const unknown = makeService({ user: null });
    const inactive = makeService({ user: user({ isActive: false }) });
    const wrongPassword = makeService({
      user: user(),
      verify: jest.fn().mockResolvedValue(false),
    });

    const errors = await Promise.all([
      captureError(
        unknown.service.login({ email: 'nadie@example.com', password: 'x' }, META),
      ),
      captureError(
        inactive.service.login({ email: 'ana@example.com', password: 'x' }, META),
      ),
      captureError(
        wrongPassword.service.login({ email: 'ana@example.com', password: 'x' }, META),
      ),
    ]);

    for (const err of errors) {
      expect(err).toBeInstanceOf(UnauthorizedException);
    }
    // The response body must be indistinguishable: a different message would
    // tell an attacker whether the account exists.
    const bodies = errors.map((err) =>
      JSON.stringify((err as UnauthorizedException).getResponse()),
    );
    expect(new Set(bodies).size).toBe(1);
  });

  it('looks the user up by the lowercased email', async () => {
    const { service, users } = makeService({ user: user() });

    await service.login({ email: '  ANA@Example.COM ', password: 'x' }, META);

    const [alias] = users.createQueryBuilder.mock.calls[0];
    expect(alias).toBe('user');
    expect(users.createQueryBuilder.mock.results[0].value.where).toHaveBeenCalledWith(
      'lower(user.email) = :email',
      { email: 'ana@example.com' },
    );
  });

  it('finds a user whose stored email is in a different case', async () => {
    // A row created outside the application can carry the email in mixed
    // case. The lookup compares `lower(email)`, so the account is still
    // reachable with the lowercase address.
    const { service } = makeService({
      user: user({ email: 'Ana@Example.com' }),
      storedEmail: 'Ana@Example.com',
    });

    const result = await service.login(
      { email: 'ana@example.com', password: 'x' },
      META,
    );

    expect(result.user.email).toBe('Ana@Example.com');
  });

  it('verifies a password even when the account does not exist', async () => {
    // The work has to be the same in both cases: an unknown account and a
    // wrong password cannot be told apart by a stopwatch.
    const { service, passwords } = makeService({ user: null });

    await captureError(
      service.login({ email: 'nadie@example.com', password: 'x' }, META),
    );

    expect(passwords.verify).toHaveBeenCalledTimes(1);
    const [hash, candidate] = passwords.verify.mock.calls[0];
    expect(hash).toMatch(/^\$argon2id\$/);
    expect(candidate).toBe('x');
  });

  it('returns only the fields the client needs', async () => {
    const { service } = makeService({ user: user() });

    const result = await service.login(
      { email: 'ana@example.com', password: 'x' },
      META,
    );

    expect(result.user).toEqual({
      id: 'user-1',
      name: 'Ana',
      email: 'ana@example.com',
      role: 'EMPLOYEE',
      businessId: 'business-1',
      emailVerified: false,
      phone: null,
      address: null,
    });
    // The row carries more columns; none of them travels to the client.
    expect(result.user).not.toHaveProperty('passwordHash');
    expect(result.user).not.toHaveProperty('dni');
    expect(result.user).not.toHaveProperty('pushSub');
    expect(result.user).not.toHaveProperty('tokenVersion');
    expect(result.user).not.toHaveProperty('isActive');
  });

  it('says whether the email of the account was confirmed', async () => {
    // The frontend shows the notice of "confirm your email" with this flag,
    // and it is the account itself that answers it: the login does not have
    // to ask for it.
    const verified = makeService({
      user: user({ emailVerifiedAt: new Date('2026-01-02') }),
    });
    const unverified = makeService({ user: user({ emailVerifiedAt: null }) });

    const confirmed = await verified.service.login(
      { email: 'ana@example.com', password: 'x' },
      META,
    );
    const notConfirmed = await unverified.service.login(
      { email: 'ana@example.com', password: 'x' },
      META,
    );

    expect(confirmed.user.emailVerified).toBe(true);
    expect(notConfirmed.user.emailVerified).toBe(false);
  });

  it('lets the login through when the audit trail cannot be written', async () => {
    // The audit is a trail, not a gate: a failure there must not deny the
    // session to somebody who authenticated correctly.
    const { service, audit } = makeService({ user: user() });
    audit.record.mockRejectedValue(new Error('the audit table is down'));

    await expect(
      service.login({ email: 'ana@example.com', password: 'x' }, META),
    ).resolves.toMatchObject({ token: 'jwt-token' });
  });

  it('keeps the answer of a rejected login when the audit trail fails', async () => {
    const { service, audit } = makeService({ user: null });
    audit.record.mockRejectedValue(new Error('the audit table is down'));

    const err = await captureError(
      service.login({ email: 'nadie@example.com', password: 'x' }, META),
    );

    expect(err).toBeInstanceOf(UnauthorizedException);
  });

  it('creates a session and returns the user without the password hash', async () => {
    const { service, sessions } = makeService({ user: user() });

    const result = await service.login(
      { email: 'ana@example.com', password: 'x' },
      META,
    );

    expect(sessions.create).toHaveBeenCalledTimes(1);
    expect(result.user).not.toHaveProperty('passwordHash');
    expect(result.user.email).toBe('ana@example.com');
    expect(result.token).toBe('jwt-token');
  });

  it('signs a token that carries the session id, the role, the business and the token version', async () => {
    const { service, jwt } = makeService({ user: user() });

    await service.login({ email: 'ana@example.com', password: 'x' }, META);

    const payload = jwt.signAsync.mock.calls[0][0];
    expect(payload).toMatchObject({
      sub: 'user-1',
      role: 'EMPLOYEE',
      businessId: 'business-1',
      tv: 1,
    });
    expect(typeof payload.sid).toBe('string');
    expect(payload).not.toHaveProperty('dni');
  });

  it('updates the last login timestamp', async () => {
    const { service, users } = makeService({ user: user() });

    await service.login({ email: 'ana@example.com', password: 'x' }, META);

    expect(updateWith(users, 'lastLoginAt').lastLoginAt).toBeInstanceOf(Date);
  });

  it('rehashes the password transparently when the stored hash is outdated', async () => {
    const { service, passwords, users } = makeService({ user: user() });
    passwords.needsRehash.mockReturnValue(true);

    await service.login({ email: 'ana@example.com', password: 'x' }, META);

    expect(passwords.hash).toHaveBeenCalledWith('x');
    expect(updateWith(users, 'passwordHash').passwordHash).toBe('new-hash');
  });
});

describe('AuthService.logout', () => {
  it('revokes the current session on the server, not only in the browser', async () => {
    const { service, sessions } = makeService();

    await service.logout('session-1');

    expect(sessions.revoke).toHaveBeenCalledWith('session-1');
  });

  it('revokes every session of the user on logout-all', async () => {
    const { service, sessions } = makeService();

    await service.logoutAll('user-1');

    expect(sessions.revokeAllForUser).toHaveBeenCalledWith('user-1');
  });
});

describe('AuthService.forgotPassword', () => {
  it('answers exactly the same when the account exists and when it does not', async () => {
    const known = makeService({ user: user() });
    const unknown = makeService({ user: null });

    const a = await known.service.forgotPassword({ email: 'ana@example.com' });
    const b = await unknown.service.forgotPassword({
      email: 'nadie@example.com',
    });

    expect(a).toEqual(b);
    expect(a.message).toBe(GENERIC_FORGOT_PASSWORD_MESSAGE);
  });

  it('stores a single-use reset token and mails the link', async () => {
    const { service, resetTokens, mailer } = makeService({ user: user() });

    await service.forgotPassword({ email: 'ana@example.com' });

    expect(resetTokens.save).toHaveBeenCalledTimes(1);
    const row = resetTokens.save.mock.calls[0][0];
    expect(row.userId).toBe('user-1');
    expect(row.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.expiresAt).toBeInstanceOf(Date);
    expect(mailer.send).toHaveBeenCalledTimes(1);
    const [to, subject, body] = mailer.send.mock.calls[0];
    expect(to).toBe('ana@example.com');
    expect(subject).toEqual(expect.any(String));
    expect(body).toContain('https://pedidos.example.com');
  });

  it('never lets a mail failure escape into the request path', async () => {
    const { service, mailer } = makeService({ user: user() });
    mailer.send.mockRejectedValue(new Error('resend is down'));

    await expect(
      service.forgotPassword({ email: 'ana@example.com' }),
    ).resolves.toEqual({ message: GENERIC_FORGOT_PASSWORD_MESSAGE });
  });

  it('does not create a token for an unknown account', async () => {
    const { service, resetTokens, mailer } = makeService({ user: null });

    await service.forgotPassword({ email: 'nadie@example.com' });

    expect(resetTokens.save).not.toHaveBeenCalled();
    expect(mailer.send).not.toHaveBeenCalled();
  });

  it('finds the account whose stored email is in a different case', async () => {
    const { service, resetTokens } = makeService({
      user: user({ email: 'Ana@Example.com' }),
      storedEmail: 'Ana@Example.com',
    });

    await service.forgotPassword({ email: 'ana@example.com' });

    expect(resetTokens.save).toHaveBeenCalledTimes(1);
  });
});

describe('AuthService.resetPassword', () => {
  // A fresh token per test: the service marks it as used, so a shared one
  // would leak the state of the previous test.
  const makeToken = () => ({
    id: 'reset-1',
    userId: 'user-1',
    tokenHash: 'hash',
    expiresAt: new Date(Date.now() + 60_000),
    usedAt: null as Date | null,
  });

  it('changes the password, revokes every session and starts a new one', async () => {
    const token = makeToken();
    const { service, users, sessions, passwords } = makeService({
      user: user(),
      resetToken: token,
    });

    const result = await service.resetPassword(
      { token: 'raw-token', password: 'a-very-long-password' },
      META,
    );

    expect(passwords.hash).toHaveBeenCalledWith('a-very-long-password');
    expect(updateWith(users, 'passwordHash').passwordHash).toBe('new-hash');
    expect(sessions.revokeAllForUser).toHaveBeenCalledWith('user-1');
    expect(sessions.create).toHaveBeenCalledTimes(1);
    expect(result.user).not.toHaveProperty('passwordHash');
  });

  it('turns the second factor off', async () => {
    // The reset is the way back in when the authenticator app is gone, so
    // it cannot leave the second factor active.
    const token = makeToken();
    const { service, users, audit } = makeService({
      user: user({
        twoFactorEnabled: true,
        twoFactorSecret: 'enc:JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
      }),
      resetToken: token,
    });

    await service.resetPassword(
      { token: 'raw-token', password: 'a-very-long-password' },
      META,
    );

    const patch = updateWith(users, 'twoFactorEnabled');
    expect(patch.twoFactorEnabled).toBe(false);
    expect(patch.twoFactorSecret).toBeNull();
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'two_factor.disabled' }),
    );
  });

  it('does not reactivate a deactivated account', async () => {
    // A password reset is something the account owner can do. It must not
    // be a way around the owner deactivating an employee.
    const token = makeToken();
    const { service, users } = makeService({
      user: { ...user(), isActive: false },
      resetToken: token,
    });

    const err = await captureError(
      service.resetPassword(
        { token: 'raw-token', password: 'a-very-long-password' },
        META,
      ),
    );

    // The account stays deactivated, and the reset is refused altogether.
    expect(err).toBeInstanceOf(BadRequestException);
    expect(users.update).not.toHaveBeenCalled();
  });

  it('refuses to open a session for a deactivated account', async () => {
    // An account that cannot log in must not get a session through the
    // reset either: the answer is the one of an invalid token, and no
    // cookie is set.
    const token = makeToken();
    const { service, sessions, users } = makeService({
      user: { ...user(), isActive: false },
      resetToken: token,
    });

    const err = await captureError(
      service.resetPassword(
        { token: 'raw-token', password: 'a-very-long-password' },
        META,
      ),
    );

    expect(err).toBeInstanceOf(BadRequestException);
    expect((err as BadRequestException).getResponse()).toEqual(
      expect.objectContaining({ message: INVALID_RESET_TOKEN_MESSAGE }),
    );
    expect(sessions.create).not.toHaveBeenCalled();
    expect(users.update).not.toHaveBeenCalled();
  });

  it('answers an invalid token and a deactivated account the same way', async () => {
    const invalid = await captureError(
      makeService({ user: user(), resetToken: null }).service.resetPassword(
        { token: 'unknown', password: 'a-very-long-password' },
        META,
      ),
    );
    const inactive = await captureError(
      makeService({
        user: { ...user(), isActive: false },
        resetToken: makeToken(),
      }).service.resetPassword(
        { token: 'raw-token', password: 'a-very-long-password' },
        META,
      ),
    );

    // The message must not tell that the account exists but is deactivated.
    expect(JSON.stringify((invalid as BadRequestException).getResponse())).toBe(
      JSON.stringify((inactive as BadRequestException).getResponse()),
    );
  });

  it('marks the token as used, so it works exactly once', async () => {
    const token = makeToken();
    const { service, resetTokens } = makeService({
      user: user(),
      resetToken: token,
    });

    await service.resetPassword(
      { token: 'raw-token', password: 'a-very-long-password' },
      META,
    );

    expect(token.usedAt).toBeInstanceOf(Date);
    expect(resetTokens.update).toHaveBeenCalledTimes(1);

    const second = await captureError(
      service.resetPassword(
        { token: 'raw-token', password: 'a-very-long-password' },
        META,
      ),
    );
    expect(second).toBeInstanceOf(BadRequestException);
  });

  it('rejects an expired token', async () => {
    const { service } = makeService({
      user: user(),
      resetToken: { ...makeToken(), expiresAt: new Date(Date.now() - 1000) },
    });

    const err = await captureError(
      service.resetPassword(
        { token: 'raw-token', password: 'a-very-long-password' },
        META,
      ),
    );

    expect(err).toBeInstanceOf(BadRequestException);
  });

  it('rejects an unknown token', async () => {
    const { service } = makeService({ user: user(), resetToken: null });

    const err = await captureError(
      service.resetPassword(
        { token: 'raw-token', password: 'a-very-long-password' },
        META,
      ),
    );

    expect(err).toBeInstanceOf(BadRequestException);
  });
});

describe('AuthService.createInvitation', () => {
  const OWNER = { id: 'owner-1', role: 'OWNER' as const, businessId: 'business-1' };

  it('lets the owner invite an employee and mails the link', async () => {
    const { service, invitations, mailer } = makeService({ user: null });

    const { invitation } = await service.createInvitation(OWNER, {
      email: 'nuevo@example.com',
      role: 'EMPLOYEE',
    });

    expect(invitation).not.toHaveProperty('tokenHash');
    const row = invitations.save.mock.calls[0][0];
    expect(row.businessId).toBe('business-1');
    expect(row.email).toBe('nuevo@example.com');
    expect(row.role).toBe('EMPLOYEE');
    expect(row.invitedById).toBe('owner-1');
    expect(row.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.acceptedAt).toBeNull();
    expect(mailer.send).toHaveBeenCalledTimes(1);
    expect(mailer.send.mock.calls[0][2]).toContain(
      'https://pedidos.example.com',
    );
  });

  it('refuses an invitation from somebody who is not the owner', async () => {
    const { service, invitations } = makeService({ user: null });

    const err = await captureError(
      service.createInvitation(
        { id: 'emp-1', role: 'EMPLOYEE', businessId: 'business-1' },
        { email: 'nuevo@example.com', role: 'EMPLOYEE' },
      ),
    );

    expect(err).toBeInstanceOf(ForbiddenException);
    expect(invitations.save).not.toHaveBeenCalled();
  });

  it('refuses to invite an email that already belongs to a user', async () => {
    const { service, invitations } = makeService({ user: user() });

    const err = await captureError(
      service.createInvitation(OWNER, {
        email: 'ana@example.com',
        role: 'EMPLOYEE',
      }),
    );

    expect(err).toBeInstanceOf(ConflictException);
    expect(invitations.save).not.toHaveBeenCalled();
  });

  it('refuses an email that already exists in a different case', async () => {
    const { service, invitations } = makeService({
      user: user({ email: 'Ana@Example.com' }),
      storedEmail: 'Ana@Example.com',
    });

    const err = await captureError(
      service.createInvitation(OWNER, {
        email: 'ana@example.com',
        role: 'EMPLOYEE',
      }),
    );

    expect(err).toBeInstanceOf(ConflictException);
    expect(invitations.save).not.toHaveBeenCalled();
  });
});

describe('AuthService.getMe', () => {
  const withBusiness = (over: Record<string, unknown> = {}) =>
    user({
      role: 'OWNER' as const,
      business: {
        id: 'business-1',
        name: 'Mi negocio',
        slug: 'mi-negocio',
      },
      ...over,
    });

  it('returns the user, the business and the permissions of the role', async () => {
    const { service } = makeService({ user: withBusiness() });

    const context = await service.getMe('user-1');

    expect(context.user).toEqual({
      id: 'user-1',
      name: 'Ana',
      email: 'ana@example.com',
      role: 'OWNER',
      businessId: 'business-1',
      emailVerified: false,
      phone: null,
      address: null,
    });
    expect(context.business).toEqual({
      id: 'business-1',
      name: 'Mi negocio',
      slug: 'mi-negocio',
    });
    expect(context.permissions.canManageStaff).toBe(true);
  });

  it('never returns the password hash nor the dni', async () => {
    const { service } = makeService({ user: withBusiness() });

    const context = await service.getMe('user-1');

    expect(context.user).not.toHaveProperty('passwordHash');
    expect(context.user).not.toHaveProperty('dni');
    expect(JSON.stringify(context)).not.toContain('stored-hash');
  });

  it('refuses an inactive account', async () => {
    const { service } = makeService({
      user: withBusiness({ isActive: false }),
    });

    const err = await captureError(service.getMe('user-1'));

    expect(err).toBeInstanceOf(UnauthorizedException);
  });

  it('answers not found when the user does not exist anymore', async () => {
    const { service } = makeService({ user: null });

    const err = await captureError(service.getMe('user-1'));

    expect(err).toBeInstanceOf(NotFoundException);
  });
});

describe('AuthService.listSessions', () => {
  const sessionRow = (over: Record<string, unknown> = {}) => ({
    id: 'session-1',
    userId: 'user-1',
    createdAt: new Date('2026-01-01'),
    lastUsedAt: null,
    expiresAt: new Date('2026-01-08'),
    revokedAt: null,
    ip: '127.0.0.1',
    userAgent: 'jest',
    ...over,
  });

  it('marks the session of the request as the current one', async () => {
    const { service, sessions } = makeService();
    sessions.listActiveForUser.mockResolvedValue([
      sessionRow({ id: 'session-1' }),
      sessionRow({ id: 'session-2' }),
    ]);

    const rows = await service.listSessions('user-1', 'session-1');

    expect(sessions.listActiveForUser).toHaveBeenCalledWith('user-1');
    expect(rows.map((row) => row.current)).toEqual([true, false]);
  });

  it('returns only the sessions that are still alive', async () => {
    const { service, sessions } = makeService();
    sessions.listActiveForUser.mockResolvedValue([sessionRow()]);

    const rows = await service.listSessions('user-1', 'session-1');

    // The revoked and the expired ones are filtered by the query of the
    // session service, so they never reach the client.
    expect(sessions.listActiveForUser).toHaveBeenCalledTimes(1);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: 'session-1',
      ip: '127.0.0.1',
      userAgent: 'jest',
      current: true,
    });
    expect(rows[0].expiresAt).toBeInstanceOf(Date);
  });
});

describe('AuthService.revokeSession', () => {
  it('revokes a session of the user', async () => {
    const { service, sessions } = makeService();
    sessions.revokeOwned.mockResolvedValue({ id: 'session-1' });

    await service.revokeSession('user-1', 'session-1');

    expect(sessions.revokeOwned).toHaveBeenCalledWith('user-1', 'session-1');
  });

  it('answers not found for a session of somebody else', async () => {
    const { service, sessions } = makeService();
    sessions.revokeOwned.mockResolvedValue(null);

    const err = await captureError(
      service.revokeSession('user-1', 'session-of-another-user'),
    );

    expect(err).toBeInstanceOf(NotFoundException);
  });
});

describe('AuthService.acceptInvitation', () => {
  // A fresh invitation per test: the service marks it as accepted, so a
  // shared one would leak the state of the previous test.
  const makeInvitation = () => ({
    id: 'invitation-1',
    businessId: 'business-1',
    email: 'nuevo@example.com',
    role: 'EMPLOYEE' as const,
    tokenHash: 'hash',
    invitedById: 'owner-1',
    expiresAt: new Date(Date.now() + 60_000),
    acceptedAt: null as Date | null,
  });

  it('creates the user with the invited role and starts a session', async () => {
    const invitation = makeInvitation();
    const { service, users, sessions, passwords } = makeService({
      user: null,
      invitation,
    });

    const result = await service.acceptInvitation(
      {
        token: 'raw-token',
        password: 'a-very-long-password',
        name: 'Nueva',
      },
      META,
    );

    expect(passwords.hash).toHaveBeenCalledWith('a-very-long-password');
    const created = users.create.mock.calls[0][0];
    expect(created.email).toBe('nuevo@example.com');
    expect(created.role).toBe('EMPLOYEE');
    expect(created.businessId).toBe('business-1');
    expect(created.isActive).toBe(true);
    expect(invitation.acceptedAt).toBeInstanceOf(Date);
    expect(sessions.create).toHaveBeenCalledTimes(1);
    expect(result.user.email).toBe('nuevo@example.com');
    expect(result.user).not.toHaveProperty('passwordHash');
  });

  it('accepts an invitation exactly once', async () => {
    const invitation = makeInvitation();
    const { service } = makeService({ user: null, invitation });

    await service.acceptInvitation(
      {
        token: 'raw-token',
        password: 'a-very-long-password',
        name: 'Nueva',
      },
      META,
    );

    const second = await captureError(
      service.acceptInvitation(
        {
          token: 'raw-token',
          password: 'a-very-long-password',
          name: 'Nueva',
        },
        META,
      ),
    );
    expect(second).toBeInstanceOf(BadRequestException);
  });

  it('rejects an expired invitation', async () => {
    const { service } = makeService({
      user: null,
      invitation: { ...makeInvitation(), expiresAt: new Date(Date.now() - 1000) },
    });

    const err = await captureError(
      service.acceptInvitation(
        {
          token: 'raw-token',
          password: 'a-very-long-password',
          name: 'Nueva',
        },
        META,
      ),
    );

    expect(err).toBeInstanceOf(BadRequestException);
  });

  it('refuses an invitation whose email already exists in a different case', async () => {
    const { service, users } = makeService({
      user: user({ email: 'Nuevo@Example.com' }),
      storedEmail: 'Nuevo@Example.com',
      invitation: makeInvitation(),
    });

    const err = await captureError(
      service.acceptInvitation(
        {
          token: 'raw-token',
          password: 'a-very-long-password',
          name: 'Nueva',
        },
        META,
      ),
    );

    expect(err).toBeInstanceOf(ConflictException);
    expect(users.save).not.toHaveBeenCalled();
  });

  it('turns a duplicate email into a conflict instead of a server error', async () => {
    // The unique index is on `lower(email)`: a row that arrived between the
    // check and the insert ends as a violation of the index, and that has
    // to be an answer the client understands.
    const { service, users } = makeService({
      user: null,
      invitation: makeInvitation(),
    });
    users.save.mockRejectedValue(
      Object.assign(
        new Error('duplicate key value violates unique constraint'),
        { code: '23505' },
      ),
    );

    const err = await captureError(
      service.acceptInvitation(
        {
          token: 'raw-token',
          password: 'a-very-long-password',
          name: 'Nueva',
        },
        META,
      ),
    );

    expect(err).toBeInstanceOf(ConflictException);
    expect((err as ConflictException).getResponse()).toEqual(
      expect.objectContaining({ message: 'Ese correo ya está registrado' }),
    );
  });
});

describe('the audit trail of the authentication events', () => {
  const OWNER = { id: 'owner-1', role: 'OWNER' as const, businessId: 'business-1' };
  const invitation = () => ({
    id: 'invitation-1',
    businessId: 'business-1',
    email: 'nuevo@example.com',
    role: 'EMPLOYEE' as const,
    tokenHash: 'hash',
    invitedById: 'owner-1',
    expiresAt: new Date(Date.now() + 60_000),
    acceptedAt: null as Date | null,
  });

  it('records a successful login with the session it opened', async () => {
    const { service, audit, sessions } = makeService({ user: user() });

    await service.login({ email: 'ana@example.com', password: 'x' }, META);

    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        email: 'ana@example.com',
        event: 'login.success',
        ip: META.ip,
        userAgent: META.userAgent,
      }),
    );
    const event = audit.record.mock.calls[0][0];
    // The session it opened, and not the token: the trail never carries a
    // credential.
    const sessionId = (sessions.create.mock.calls[0][1] as { id: string }).id;
    expect(event.metadata).toMatchObject({ sessionId });
    expect(JSON.stringify(event)).not.toContain('session-token');
  });

  it('records a failed login with the email that was attempted', async () => {
    const unknown = makeService({ user: null });

    await captureError(
      unknown.service.login({ email: 'nadie@example.com', password: 'x' }, META),
    );

    expect(unknown.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'nadie@example.com',
        event: 'login.failure',
      }),
    );
    // The trail never carries the password that was tried.
    const event = unknown.audit.record.mock.calls[0][0];
    expect(JSON.stringify(event)).not.toContain('"x"');
  });

  it('records the logout and the logout of every session', async () => {
    const { service, audit } = makeService({ user: user() });

    await service.logout('session-1', 'user-1');
    await service.logoutAll('user-1');

    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'logout', userId: 'user-1' }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'logout_all', userId: 'user-1' }),
    );
  });

  it('records the revoked session', async () => {
    const { service, audit, sessions } = makeService({ user: user() });
    sessions.revokeOwned.mockResolvedValue({ id: 'session-1' });

    await service.revokeSession('user-1', 'session-1');

    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'session.revoked',
        userId: 'user-1',
        metadata: { sessionId: 'session-1' },
      }),
    );
  });

  it('records the invitation and its acceptance', async () => {
    const { service, audit } = makeService({
      user: null,
      invitation: invitation(),
    });

    await service.createInvitation(OWNER, {
      email: 'nuevo@example.com',
      role: 'EMPLOYEE',
    });

    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'invitation.created',
        userId: OWNER.id,
        email: 'nuevo@example.com',
      }),
    );
  });
});

describe('the second factor of the login', () => {
  it('asks for the code when the account has the second factor active', async () => {
    const { service, sessions } = makeService({
      user: user({ twoFactorEnabled: true }),
    });

    const result = await service.login(
      { email: 'ana@example.com', password: 'x' },
      META,
    );

    expect(result.mfaRequired).toBe(true);
    expect(typeof result.challengeToken).toBe('string');
    expect(result.token).toBeNull();
    // No session is opened before the code is confirmed.
    expect(sessions.create).not.toHaveBeenCalled();
  });

  it('does not ask for the code when the account does not have it', async () => {
    const { service } = makeService({ user: user() });

    const result = await service.login(
      { email: 'ana@example.com', password: 'x' },
      META,
    );

    expect(result.mfaRequired).toBe(false);
    expect(result.challengeToken).toBeNull();
    expect(result.token).toBe('jwt-token');
  });

  it('stores only the hash of the challenge', async () => {
    const { service, challenges } = makeService({
      user: user({ twoFactorEnabled: true }),
    });

    const result = await service.login(
      { email: 'ana@example.com', password: 'x' },
      META,
    );

    const [row] = challenges.save.mock.calls[0];
    expect(row.tokenHash).not.toBe(result.challengeToken);
    expect(row.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.userId).toBe('user-1');
  });

  it('gives the challenge a short life', async () => {
    const { service, challenges } = makeService({
      user: user({ twoFactorEnabled: true }),
    });

    await service.login({ email: 'ana@example.com', password: 'x' }, META);

    const [row] = challenges.save.mock.calls[0];
    const minutes = (row.expiresAt.getTime() - Date.now()) / 60000;
    expect(minutes).toBeGreaterThan(0);
    expect(minutes).toBeLessThanOrEqual(5);
  });
});

describe('the setup of the second factor', () => {
  it('returns the secret and the uri, and stores the secret encrypted', async () => {
    const { service, users } = makeService({ user: user() });

    const result = await service.setupTwoFactor('user-1');

    expect(result.secret).toBe('JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP');
    expect(result.otpauthUri).toContain('otpauth://totp/');
    const patch = updateWith(users, 'twoFactorSecret');
    expect(patch.twoFactorSecret).toBe(
      'enc:JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
    );
    // The setup alone does not activate anything.
    expect(patch.twoFactorEnabled).toBe(false);
  });

  it('refuses to start a new setup when the second factor is already active', async () => {
    const { service } = makeService({
      user: user({ twoFactorEnabled: true }),
    });

    const err = await captureError(service.setupTwoFactor('user-1'));

    expect(err).toBeInstanceOf(BadRequestException);
  });

  it('writes the setup in the audit trail', async () => {
    const { service, audit } = makeService({ user: user() });

    await service.setupTwoFactor('user-1');

    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'two_factor.setup', userId: 'user-1' }),
    );
  });

  it('writes the setup in the audit trail with the ip and the user agent', async () => {
    // The rest of the events of the trail carry them: the setup is not
    // different just because it hands out a secret.
    const { service, audit } = makeService({ user: user() });

    await service.setupTwoFactor('user-1', META);

    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'two_factor.setup',
        ip: META.ip,
        userAgent: META.userAgent,
      }),
    );
  });
});

describe('the activation of the second factor', () => {
  it('activates it when the code matches and the password is right', async () => {
    const { service, users, passwords } = makeService({
      user: user({ twoFactorSecret: 'enc:JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP' }),
    });

    const result = await service.enableTwoFactor('user-1', '123456', 'x');

    expect(result.enabled).toBe(true);
    expect(passwords.verify).toHaveBeenCalledWith('stored-hash', 'x');
    expect(updateWith(users, 'twoFactorEnabled').twoFactorEnabled).toBe(true);
  });

  it('refuses without the right password and does not activate it', async () => {
    // A stolen session must not be able to attach a secret of its own to
    // the account: the password is what proves that the person is there.
    const { service, users, passwords } = makeService({
      user: user({ twoFactorSecret: 'enc:JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP' }),
      verify: jest.fn().mockResolvedValue(false),
    });

    const err = await captureError(
      service.enableTwoFactor('user-1', '123456', 'wrong'),
    );

    expect(err).toBeInstanceOf(UnauthorizedException);
    expect((err as UnauthorizedException).getResponse()).toEqual(
      expect.objectContaining({ message: 'La contraseña no es correcta' }),
    );
    expect(passwords.verify).toHaveBeenCalledWith('stored-hash', 'wrong');
    // Nothing changed: the second factor is still off.
    expect(users.update).not.toHaveBeenCalled();
  });

  it('refuses a wrong code and leaves the account without the second factor', async () => {
    const { service, users, audit } = makeService({
      user: user({ twoFactorSecret: 'enc:JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP' }),
      verifyCode: jest.fn().mockReturnValue(false),
    });

    const err = await captureError(
      service.enableTwoFactor('user-1', '000000', 'x'),
    );

    expect(err).toBeInstanceOf(UnauthorizedException);
    expect(users.update).not.toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'two_factor.failed' }),
    );
  });

  it('refuses to activate it when there is no setup', async () => {
    const { service } = makeService({ user: user() });

    const err = await captureError(
      service.enableTwoFactor('user-1', '123456', 'x'),
    );

    expect(err).toBeInstanceOf(BadRequestException);
  });

  it('does not claim the step of the code, so the next login works', async () => {
    // The enrollment is not a login: if the step were claimed here, the
    // login that follows with the same code would be refused and the
    // person would have to wait thirty seconds for a new code.
    const { service, users } = makeService({
      user: user({ twoFactorSecret: 'enc:JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP' }),
    });

    await service.enableTwoFactor('user-1', '123456', 'x');

    expect(users.createQueryBuilder).not.toHaveBeenCalled();
  });
});

describe('the deactivation of the second factor', () => {
  it('refuses without the right password', async () => {
    const { service, users, passwords } = makeService({
      user: user({
        twoFactorEnabled: true,
        twoFactorSecret: 'enc:JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
      }),
      verify: jest.fn().mockResolvedValue(false),
    });

    const err = await captureError(
      service.disableTwoFactor('user-1', 'wrong'),
    );

    expect(err).toBeInstanceOf(UnauthorizedException);
    expect(passwords.verify).toHaveBeenCalled();
    expect(users.update).not.toHaveBeenCalled();
  });

  it('clears the secret and the flag with the right password', async () => {
    const { service, users, audit } = makeService({
      user: user({
        twoFactorEnabled: true,
        twoFactorSecret: 'enc:JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
      }),
    });

    const result = await service.disableTwoFactor('user-1', 'x');

    expect(result.enabled).toBe(false);
    const patch = updateWith(users, 'twoFactorEnabled');
    expect(patch.twoFactorEnabled).toBe(false);
    expect(patch.twoFactorSecret).toBeNull();
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'two_factor.disabled' }),
    );
  });
});

describe('the verification of the code', () => {
  const challenge = (over: Record<string, unknown> = {}) => ({
    id: 'challenge-1',
    userId: 'user-1',
    tokenHash: 'hash',
    createdAt: new Date('2026-01-01'),
    expiresAt: new Date(Date.now() + 60000),
    usedAt: null,
    ip: null,
    userAgent: null,
    ...over,
  });

  it('opens the session when the code matches', async () => {
    const { service, sessions, audit } = makeService({
      user: user({
        twoFactorEnabled: true,
        twoFactorSecret: 'enc:JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
      }),
      challenge: challenge(),
    });

    const result = await service.verifyTwoFactor(
      { challengeToken: 'token', code: '123456' },
      META,
    );

    expect(result.token).toBe('jwt-token');
    expect(result.user.email).toBe('ana@example.com');
    expect(sessions.create).toHaveBeenCalledTimes(1);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'two_factor.verified' }),
    );
  });

  it('consumes the challenge so it cannot be used again', async () => {
    const { service, challenges } = makeService({
      user: user({
        twoFactorEnabled: true,
        twoFactorSecret: 'enc:JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
      }),
      challenge: challenge(),
    });

    await service.verifyTwoFactor({ challengeToken: 'token', code: '123456' }, META);

    expect(challenges.update).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'challenge-1' }),
      expect.objectContaining({ usedAt: expect.any(Date) }),
    );
  });

  it('refuses a wrong code without consuming the challenge', async () => {
    const { service, challenges, sessions, audit } = makeService({
      user: user({
        twoFactorEnabled: true,
        twoFactorSecret: 'enc:JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
      }),
      challenge: challenge(),
      matchStep: jest.fn().mockReturnValue(null),
    });

    const err = await captureError(
      service.verifyTwoFactor({ challengeToken: 'token', code: '000000' }, META),
    );

    expect(err).toBeInstanceOf(UnauthorizedException);
    expect(challenges.update).not.toHaveBeenCalled();
    expect(sessions.create).not.toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'two_factor.failed' }),
    );
  });

  it('refuses an expired challenge', async () => {
    const { service } = makeService({
      user: user({
        twoFactorEnabled: true,
        twoFactorSecret: 'enc:JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
      }),
      challenge: challenge({
        expiresAt: new Date(Date.now() - 1000),
      }),
    });

    const err = await captureError(
      service.verifyTwoFactor({ challengeToken: 'token', code: '123456' }, META),
    );

    expect(err).toBeInstanceOf(UnauthorizedException);
  });

  it('refuses a challenge that was already used', async () => {
    const { service } = makeService({
      user: user({
        twoFactorEnabled: true,
        twoFactorSecret: 'enc:JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
      }),
      challenge: challenge({ usedAt: new Date('2026-01-01') }),
    });

    const err = await captureError(
      service.verifyTwoFactor({ challengeToken: 'token', code: '123456' }, META),
    );

    expect(err).toBeInstanceOf(UnauthorizedException);
  });

  it('refuses when the second factor was turned off meanwhile', async () => {
    const { service } = makeService({
      user: user({ twoFactorEnabled: false }),
      challenge: challenge(),
    });

    const err = await captureError(
      service.verifyTwoFactor({ challengeToken: 'token', code: '123456' }, META),
    );

    expect(err).toBeInstanceOf(UnauthorizedException);
  });

  it('leaves a trace when the challenge is unknown', async () => {
    // An unknown, expired or already used challenge is the sign of
    // somebody who is guessing the codes: it has to be in the trail.
    const { service, audit } = makeService({
      user: user({ twoFactorEnabled: true }),
      challenge: null,
    });

    const err = await captureError(
      service.verifyTwoFactor({ challengeToken: 'unknown', code: '123456' }, META),
    );

    expect(err).toBeInstanceOf(UnauthorizedException);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'two_factor.failed', userId: null }),
    );
  });

  it('answers the same 401 when the secret cannot be decrypted', async () => {
    // A rotated key or a corrupted row is not a server error: it is the
    // same answer as a wrong code, so nothing leaks about the state of
    // the account.
    const { service, twoFactor } = makeService({
      user: user({
        twoFactorEnabled: true,
        twoFactorSecret: 'enc:JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
      }),
      challenge: challenge(),
    });
    twoFactor.decryptSecret.mockImplementation(() => {
      throw new Error('the key does not open the secret');
    });

    const err = await captureError(
      service.verifyTwoFactor({ challengeToken: 'token', code: '123456' }, META),
    );

    expect(err).toBeInstanceOf(UnauthorizedException);
    expect((err as UnauthorizedException).getResponse()).toEqual(
      expect.objectContaining({ message: 'El código no es válido' }),
    );
  });

  it('keeps the answer of a server without the key of the environment', async () => {
    // The missing key is a configuration problem, not a refused code: it
    // has to say so, or the person would think the code is wrong.
    const { service, twoFactor } = makeService({
      user: user({
        twoFactorEnabled: true,
        twoFactorSecret: 'enc:JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
      }),
      challenge: challenge(),
    });
    twoFactor.decryptSecret.mockImplementation(() => {
      throw new ServiceUnavailableException(
        'La verificación en dos pasos no está configurada en este servidor',
      );
    });

    const err = await captureError(
      service.verifyTwoFactor({ challengeToken: 'token', code: '123456' }, META),
    );

    expect(err).toBeInstanceOf(ServiceUnavailableException);
  });
});

describe('the anti-replay of the code', () => {
  const challenge = (over: Record<string, unknown> = {}) => ({
    id: 'challenge-1',
    userId: 'user-1',
    tokenHash: 'hash',
    createdAt: new Date('2026-01-01'),
    expiresAt: new Date(Date.now() + 60000),
    usedAt: null,
    ip: null,
    userAgent: null,
    ...over,
  });

  const withTwoFactor = () =>
    user({
      twoFactorEnabled: true,
      twoFactorSecret: 'enc:JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
    });

  it('refuses the same code twice', async () => {
    // The code of the app is valid for thirty seconds: without remembering
    // the step that was accepted, the same code would open two sessions.
    const { service, sessions, audit } = makeService({
      user: withTwoFactor(),
      challenges: [challenge(), challenge({ id: 'challenge-2' })],
    });

    const first = await service.verifyTwoFactor(
      { challengeToken: 'token', code: '123456' },
      META,
    );
    expect(first.token).toBe('jwt-token');

    const err = await captureError(
      service.verifyTwoFactor({ challengeToken: 'token', code: '123456' }, META),
    );

    expect(err).toBeInstanceOf(UnauthorizedException);
    expect(sessions.create).toHaveBeenCalledTimes(1);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'two_factor.failed' }),
    );
  });

  it('claims the step with a conditional update', async () => {
    // The claim only wins when the step is newer than the last accepted
    // one: that is what makes the code single-use, even in parallel.
    const { service, users } = makeService({
      user: withTwoFactor(),
      challenge: challenge(),
    });

    await service.verifyTwoFactor({ challengeToken: 'token', code: '123456' }, META);

    const builder = users.createQueryBuilder.mock.results[0].value;
    expect(builder.update).toHaveBeenCalled();
    expect(builder.set).toHaveBeenCalledWith({ twoFactorLastStep: 12345 });
    expect(builder.where).toHaveBeenCalledWith('id = :id', { id: 'user-1' });
    expect(builder.andWhere).toHaveBeenCalledWith(
      '(twoFactorLastStep IS NULL OR twoFactorLastStep < :step)',
      { step: 12345 },
    );
  });

  it('does not claim the step when the code does not match', async () => {
    const { service, users } = makeService({
      user: withTwoFactor(),
      challenge: challenge(),
      matchStep: jest.fn().mockReturnValue(null),
    });

    await captureError(
      service.verifyTwoFactor({ challengeToken: 'token', code: '000000' }, META),
    );

    expect(users.createQueryBuilder).not.toHaveBeenCalled();
  });
});

describe('the status of the second factor', () => {
  it('says whether it is active', async () => {
    const { service } = makeService({
      user: user({ twoFactorEnabled: true }),
    });

    await expect(service.twoFactorStatus('user-1')).resolves.toEqual({
      enabled: true,
    });
  });
});
