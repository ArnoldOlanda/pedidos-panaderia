import { UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';

// @nestjs/typeorm@12 ships pure ESM, which jest cannot parse. The strategy
// imports it transitively, so it is stubbed the same way the other specs in
// this repo do.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  getRepositoryToken: () => 'REPO',
}));

import { JwtStrategy } from './jwt.strategy';

const HOUR_MS = 60 * 60 * 1000;

const user = (over: Record<string, unknown> = {}) => ({
  id: 'user-1',
  dni: null,
  name: 'Ana',
  email: 'ana@example.com',
  passwordHash: null,
  businessId: 'business-1',
  role: 'EMPLOYEE' as const,
  tokenVersion: 1,
  isActive: true,
  lastLoginAt: null,
  pushSub: null,
  createdAt: new Date('2026-01-01'),
  ...over,
});

const session = (over: Record<string, unknown> = {}) => ({
  id: 'session-1',
  userId: 'user-1',
  tokenHash: 'hash',
  createdAt: new Date('2026-01-01'),
  expiresAt: new Date(Date.now() + HOUR_MS),
  revokedAt: null,
  lastUsedAt: null,
  ip: '127.0.0.1',
  userAgent: 'jest',
  ...over,
});

const payload = (over: Record<string, unknown> = {}) => ({
  sub: 'user-1',
  role: 'EMPLOYEE' as const,
  businessId: 'business-1',
  sid: 'session-1',
  tv: 1,
  ...over,
});

interface Fakes {
  strategy: JwtStrategy;
  sessions: { findOne: jest.Mock; update: jest.Mock };
  users: { findOne: jest.Mock };
}

function makeStrategy(options: {
  session?: Record<string, unknown> | null;
  user?: Record<string, unknown> | null;
} = {}): Fakes {
  const sessions = {
    findOne: jest.fn().mockResolvedValue(
      options.session === undefined ? session() : options.session,
    ),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
  };
  const users = {
    findOne: jest.fn().mockResolvedValue(
      options.user === undefined ? user() : options.user,
    ),
  };
  const config = {
    getOrThrow: jest.fn().mockReturnValue('a-secret'),
  } as unknown as ConfigService;

  return {
    strategy: new JwtStrategy(sessions as never, users as never, config),
    sessions,
    users,
  };
}

async function captureError(promise: Promise<unknown>): Promise<Error> {
  try {
    await promise;
  } catch (err) {
    return err as Error;
  }
  throw new Error('the call was expected to fail');
}

describe('JwtStrategy', () => {
  it('accepts a live session of an active user with a matching token version', async () => {
    const { strategy } = makeStrategy();

    const result = await strategy.validate(payload());

    expect(result).toMatchObject({
      id: 'user-1',
      sid: 'session-1',
      role: 'EMPLOYEE',
      businessId: 'business-1',
      tv: 1,
    });
  });

  it('takes the role from the user row, not from the token claims', async () => {
    // The token was signed when the user was an employee; the row says
    // something else now, and the row is the truth.
    const { strategy } = makeStrategy({ user: user({ role: 'OWNER' }) });

    const result = await strategy.validate(payload({ role: 'EMPLOYEE' }));

    expect(result.role).toBe('OWNER');
  });

  it('rejects a revoked session', async () => {
    const { strategy } = makeStrategy({
      session: session({ revokedAt: new Date('2026-01-02') }),
    });

    const err = await captureError(strategy.validate(payload()));

    expect(err).toBeInstanceOf(UnauthorizedException);
  });

  it('rejects an expired session', async () => {
    const { strategy } = makeStrategy({
      session: session({ expiresAt: new Date(Date.now() - 1000) }),
    });

    const err = await captureError(strategy.validate(payload()));

    expect(err).toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a session that does not exist', async () => {
    const { strategy } = makeStrategy({ session: null });

    const err = await captureError(strategy.validate(payload()));

    expect(err).toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a session that belongs to somebody else', async () => {
    const { strategy } = makeStrategy({ session: session({ userId: 'other' }) });

    const err = await captureError(strategy.validate(payload()));

    expect(err).toBeInstanceOf(UnauthorizedException);
  });

  it('rejects an inactive user', async () => {
    const { strategy } = makeStrategy({ user: user({ isActive: false }) });

    const err = await captureError(strategy.validate(payload()));

    expect(err).toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a user that does not exist anymore', async () => {
    const { strategy } = makeStrategy({ user: null });

    const err = await captureError(strategy.validate(payload()));

    expect(err).toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a token version that does not match the row', async () => {
    // This is what "close all sessions" does: the row moves forward and
    // every token signed with the old version stops working.
    const { strategy } = makeStrategy({ user: user({ tokenVersion: 2 }) });

    const err = await captureError(strategy.validate(payload({ tv: 1 })));

    expect(err).toBeInstanceOf(UnauthorizedException);
  });

  it('marks the session as used, but not on every request', async () => {
    const { strategy, sessions } = makeStrategy({
      session: session({ lastUsedAt: new Date(Date.now() - 10 * 60 * 1000) }),
    });

    await strategy.validate(payload());

    expect(sessions.update).toHaveBeenCalledTimes(1);
    const [criteria, patch] = sessions.update.mock.calls[0];
    expect(criteria).toEqual({ id: 'session-1' });
    expect(patch.lastUsedAt).toBeInstanceOf(Date);
  });

  it('does not write when the session was used less than five minutes ago', async () => {
    const { strategy, sessions } = makeStrategy({
      session: session({ lastUsedAt: new Date(Date.now() - 60 * 1000) }),
    });

    await strategy.validate(payload());

    expect(sessions.update).not.toHaveBeenCalled();
  });

  it('marks a session that was never used yet', async () => {
    const { strategy, sessions } = makeStrategy({
      session: session({ lastUsedAt: null }),
    });

    await strategy.validate(payload());

    expect(sessions.update).toHaveBeenCalledTimes(1);
  });
});
