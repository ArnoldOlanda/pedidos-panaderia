import { IsNull } from 'typeorm';
import { SessionService } from './session.service';

// @nestjs/typeorm@12 ships pure ESM, which jest cannot parse. The service
// imports it transitively, so it is stubbed the same way the other specs in
// this repo do.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  getRepositoryToken: () => 'SESSIONS_REPO',
}));

const sha256 = (value: string): string =>
  require('crypto').createHash('sha256').update(value).digest('hex');

describe('SessionService', () => {
  let repo: {
    create: jest.Mock;
    save: jest.Mock;
    findOne: jest.Mock;
    find: jest.Mock;
    update: jest.Mock;
  };
  let service: SessionService;

  beforeEach(() => {
    repo = {
      create: jest.fn((data: unknown) => data),
      save: jest.fn(async (row: unknown) => row),
      findOne: jest.fn(),
      find: jest.fn(),
      update: jest.fn(),
    };
    service = new SessionService(repo as never);
  });

  it('stores only the hash of the token, never the token itself', async () => {
    const { session, token } = await service.create('user-1', {
      ip: '127.0.0.1',
      userAgent: 'jest',
      ttlSeconds: 60,
    });

    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(session.tokenHash).not.toBe(token);
    expect(session.tokenHash).toBe(sha256(token));
    expect(session.userId).toBe('user-1');
    expect(session.revokedAt).toBeNull();
    expect(session.ip).toBe('127.0.0.1');
    expect(session.userAgent).toBe('jest');
  });

  it('sets the expiry from the requested ttl', async () => {
    const before = Date.now();
    const { session } = await service.create('user-1', { ttlSeconds: 60 });

    const expiresIn = session.expiresAt.getTime() - before;
    expect(expiresIn).toBeGreaterThanOrEqual(59_000);
    expect(expiresIn).toBeLessThanOrEqual(61_000);
  });

  it('resolves the row from the raw token', async () => {
    const row = { id: 'session-1', tokenHash: sha256('raw-token') };
    repo.findOne.mockResolvedValue(row);

    await expect(service.findByToken('raw-token')).resolves.toBe(row);
    expect(repo.findOne).toHaveBeenCalledWith({
      where: { tokenHash: sha256('raw-token') },
    });
  });

  it('never looks up a session for an empty token', async () => {
    await expect(service.findByToken('')).resolves.toBeNull();
    expect(repo.findOne).not.toHaveBeenCalled();
  });

  it('marks the session as revoked', async () => {
    const row = { id: 'session-1', revokedAt: null };
    repo.findOne.mockResolvedValue(row);

    await service.revoke('session-1');

    expect(row.revokedAt).toBeInstanceOf(Date);
    expect(repo.save).toHaveBeenCalledWith(row);
  });

  it('does nothing when the session does not exist', async () => {
    repo.findOne.mockResolvedValue(null);

    await service.revoke('missing');

    expect(repo.save).not.toHaveBeenCalled();
  });

  it('revokes every live session of a user', async () => {
    await service.revokeAllForUser('user-1');

    expect(repo.update).toHaveBeenCalledTimes(1);
    const [criteria, patch] = repo.update.mock.calls[0];
    expect(criteria.userId).toBe('user-1');
    expect(patch.revokedAt).toBeInstanceOf(Date);
  });

  it('lists the sessions of a user, newest first', async () => {
    const rows = [{ id: 'session-1' }];
    repo.find.mockResolvedValue(rows);

    await expect(service.listForUser('user-1')).resolves.toBe(rows);
    expect(repo.find).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
      order: { createdAt: 'DESC' },
    });
  });

  it('asks only for the sessions that are still alive', async () => {
    repo.find.mockResolvedValue([]);
    const before = Date.now();

    await service.listActiveForUser('user-1');

    const [query] = repo.find.mock.calls[0];
    expect(query.where.userId).toBe('user-1');
    expect(query.where.revokedAt).toEqual(IsNull());
    expect(query.where.expiresAt.value.getTime()).toBeGreaterThanOrEqual(before);
    expect(query.order).toEqual({ createdAt: 'DESC' });
  });

  it('revokes a session of the user that owns it', async () => {
    const row = {
      id: '11111111-1111-4111-8111-111111111111',
      userId: 'user-1',
      revokedAt: null,
    };
    repo.findOne.mockResolvedValue(row);

    await expect(
      service.revokeOwned('user-1', '11111111-1111-4111-8111-111111111111'),
    ).resolves.toBe(row);

    expect(repo.findOne).toHaveBeenCalledWith({
      where: { id: '11111111-1111-4111-8111-111111111111', userId: 'user-1' },
    });
    expect(row.revokedAt).toBeInstanceOf(Date);
    expect(repo.save).toHaveBeenCalledWith(row);
  });

  it('does not touch a session of somebody else', async () => {
    // The ownership is part of the query: a session of another user has to
    // look exactly like a session that does not exist.
    repo.findOne.mockResolvedValue(null);

    await expect(
      service.revokeOwned('user-1', 'session-of-another-user'),
    ).resolves.toBeNull();

    expect(repo.save).not.toHaveBeenCalled();
  });

  it('does not look up a session id that is not an uuid', async () => {
    await expect(service.revokeOwned('user-1', 'not-an-uuid')).resolves.toBeNull();

    expect(repo.findOne).not.toHaveBeenCalled();
  });
});
