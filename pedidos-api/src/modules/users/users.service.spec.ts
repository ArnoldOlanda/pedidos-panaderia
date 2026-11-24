import { BadRequestException, ConflictException } from '@nestjs/common';
import { PASSWORD_MIN_LENGTH } from '../auth/dto/password.dto';
import {
  DUPLICATE_EMAIL_MESSAGE,
  LAST_OWNER_MESSAGE,
  PASSWORD_POLICY_MESSAGE,
  SELF_DEACTIVATION_MESSAGE,
  UsersService,
} from './users.service';

// @nestjs/typeorm@12 ships pure ESM, which jest cannot parse. The service
// imports it transitively, so it is stubbed the same way the other specs in
// this repo do.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  getRepositoryToken: () => 'REPO',
}));

const OWNER = { id: 'owner-1', businessId: 'business-1' };

const userRow = (over: Record<string, unknown> = {}) => ({
  id: 'user-2',
  name: 'Ana',
  email: 'ana@example.com',
  passwordHash: 'stored-hash',
  businessId: 'business-1',
  role: 'EMPLOYEE',
  tokenVersion: 1,
  isActive: true,
  emailVerifiedAt: null,
  phone: null,
  address: null,
  lastLoginAt: null,
  twoFactorSecret: null,
  twoFactorEnabled: false,
  createdAt: new Date('2026-01-01'),
  ...over,
});

function makeService(
  options: {
    rows?: unknown[];
    found?: unknown;
    byEmail?: unknown;
    owners?: number;
  } = {},
) {
  const builder = {
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getOne: jest.fn().mockResolvedValue(options.byEmail ?? null),
  };
  const users = {
    find: jest.fn().mockResolvedValue(options.rows ?? []),
    findOne: jest.fn().mockResolvedValue(options.found ?? null),
    create: jest.fn((data: Record<string, unknown>) => ({
      ...data,
      id: 'user-new',
      createdAt: new Date('2026-02-02'),
    })),
    save: jest.fn(async (row: unknown) => row),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
    count: jest.fn().mockResolvedValue(options.owners ?? 2),
    createQueryBuilder: jest.fn(() => builder),
  };

  const passwords = { hash: jest.fn().mockResolvedValue('new-hash') };
  const sessions = { revokeAllForUser: jest.fn().mockResolvedValue(undefined) };
  const audit = { record: jest.fn().mockResolvedValue(undefined) };
  const mailer = { send: jest.fn().mockResolvedValue(undefined) };

  const service = new UsersService(
    users as never,
    passwords as never,
    sessions as never,
    audit as never,
    mailer as never,
  );

  return { service, users, passwords, sessions, audit, mailer, builder };
}

async function captureError(promise: Promise<unknown>): Promise<Error> {
  try {
    await promise;
  } catch (err) {
    return err as Error;
  }
  throw new Error('the call was expected to fail');
}

const NEW_USER = {
  name: 'Ana',
  email: 'ana@example.com',
  role: 'EMPLOYEE' as const,
  password: 'a-very-long-password',
};

describe('UsersService.list', () => {
  it('lists only the users of the business of the owner, ordered by name', async () => {
    const { service, users } = makeService({
      rows: [
        userRow({ id: 'u1', name: 'Ana' }),
        userRow({ id: 'u2', name: 'Beto' }),
      ],
    });

    const result = await service.list(OWNER.businessId);

    expect(users.find).toHaveBeenCalledWith({
      where: {
        businessId: 'business-1',
        role: expect.anything(),
      },
      order: { name: 'ASC' },
    });
    expect(result.map((row) => row.id)).toEqual(['u1', 'u2']);
  });

  it('lists only the staff: the buyers of the business are not on the panel', async () => {
    const { service, users } = makeService({
      rows: [userRow({ id: 'u1', name: 'Ana' })],
    });

    await service.list(OWNER.businessId);

    const where = (
      users.find.mock.calls[0][0] as { where: Record<string, unknown> }
    ).where;
    const role = where.role as { value?: string[] };
    expect(role.value).toEqual(['OWNER', 'EMPLOYEE']);
  });

  it('never returns the hash nor the secret of the second factor', async () => {
    const { service } = makeService({ rows: [userRow()] });

    const [view] = await service.list(OWNER.businessId);

    expect(view).not.toHaveProperty('passwordHash');
    expect(view).not.toHaveProperty('twoFactorSecret');
    expect(view).toEqual({
      id: 'user-2',
      name: 'Ana',
      email: 'ana@example.com',
      role: 'EMPLOYEE',
      phone: null,
      address: null,
      isActive: true,
      emailVerified: false,
      lastLoginAt: null,
      createdAt: new Date('2026-01-01'),
    });
  });
});

describe('UsersService.create', () => {
  it('creates the account with the password the owner wrote', async () => {
    const { service, passwords } = makeService();

    const result = await service.create(OWNER, NEW_USER);

    expect(passwords.hash).toHaveBeenCalledWith('a-very-long-password');
    expect(result.password).toBe('a-very-long-password');
    expect(result.user.email).toBe('ana@example.com');
    expect(result.user.isActive).toBe(true);
    expect(result.user.emailVerified).toBe(true);
  });

  it('stores the email in lowercase', async () => {
    const { service, users } = makeService();

    await service.create(OWNER, { ...NEW_USER, email: 'ANA@Example.com' });

    expect(users.create.mock.calls[0][0].email).toBe('ana@example.com');
  });

  it('generates a strong password when the owner does not write one', async () => {
    const { service } = makeService();

    const result = await service.create(OWNER, {
      name: 'Ana',
      email: 'ana@example.com',
      role: 'EMPLOYEE',
    });

    expect(result.password.length).toBeGreaterThanOrEqual(PASSWORD_MIN_LENGTH);
    expect(result.password).toMatch(/[A-Z]/);
    expect(result.password).toMatch(/[a-z]/);
    expect(result.password).toMatch(/[0-9]/);
    expect(result.password).toMatch(/[^A-Za-z0-9]/);
  });

  it('mails the credentials when the account is created', async () => {
    const { service, mailer } = makeService();

    await service.create(OWNER, NEW_USER);

    expect(mailer.send).toHaveBeenCalledTimes(1);
    const [to, subject, body] = mailer.send.mock.calls[0];
    expect(to).toBe('ana@example.com');
    expect(subject).toBe('Tu acceso a Pedidos Panadería');
    expect(body).toContain('a-very-long-password');
    expect(body).toContain('/admin/login');
  });

  it('does not mail the credentials when the owner asks not to', async () => {
    const { service, mailer } = makeService();

    const result = await service.create(OWNER, {
      ...NEW_USER,
      sendEmail: false,
    });

    expect(mailer.send).not.toHaveBeenCalled();
    // The password is still in the answer: the owner copies it.
    expect(result.password).toBe('a-very-long-password');
  });

  it('refuses an email that is already in use in the business', async () => {
    const { service, mailer } = makeService({ byEmail: userRow() });

    const err = await captureError(service.create(OWNER, NEW_USER));

    expect(err).toBeInstanceOf(ConflictException);
    expect((err as ConflictException).getResponse()).toEqual(
      expect.objectContaining({ message: DUPLICATE_EMAIL_MESSAGE }),
    );
    expect(mailer.send).not.toHaveBeenCalled();
  });

  it('refuses a password that does not pass the policy', async () => {
    const { service, users } = makeService();

    const err = await captureError(
      service.create(OWNER, { ...NEW_USER, password: 'corta' }),
    );

    expect(err).toBeInstanceOf(BadRequestException);
    expect((err as BadRequestException).getResponse()).toEqual(
      expect.objectContaining({ message: PASSWORD_POLICY_MESSAGE }),
    );
    expect(users.create).not.toHaveBeenCalled();
  });
});

describe('UsersService.update', () => {
  it('refuses to take the role away from the owner himself', async () => {
    const { service, users } = makeService({
      found: userRow({ id: OWNER.id, role: 'OWNER' }),
      owners: 2,
    });

    const error = await captureError(
      service.update(OWNER, OWNER.id, { role: 'EMPLOYEE' }),
    );

    expect(error).toBeInstanceOf(BadRequestException);
    expect(error.message).toContain('tu propio rol');
    expect(users.save).not.toHaveBeenCalled();
  });

  it('stores an empty phone as a null, not as an empty text', async () => {
    const { service, users } = makeService({
      found: userRow({ id: 'user-2' }),
    });

    await service.update(OWNER, 'user-2', { phone: '   ', address: '' });

    expect(users.save).toHaveBeenCalledWith(
      expect.objectContaining({ phone: null, address: null }),
    );
  });

  it('refuses to deactivate the account of the owner himself', async () => {
    const { service, sessions } = makeService({
      found: userRow({ id: OWNER.id, role: 'OWNER' }),
    });

    const err = await captureError(
      service.update(OWNER, OWNER.id, { isActive: false }),
    );

    expect(err).toBeInstanceOf(BadRequestException);
    expect((err as BadRequestException).getResponse()).toEqual(
      expect.objectContaining({ message: SELF_DEACTIVATION_MESSAGE }),
    );
    expect(sessions.revokeAllForUser).not.toHaveBeenCalled();
  });

  it('refuses to deactivate the last active owner of the business', async () => {
    const { service, sessions } = makeService({
      found: userRow({ id: 'owner-2', role: 'OWNER' }),
      owners: 1,
    });

    const err = await captureError(
      service.update(OWNER, 'owner-2', { isActive: false }),
    );

    expect(err).toBeInstanceOf(BadRequestException);
    expect((err as BadRequestException).getResponse()).toEqual(
      expect.objectContaining({ message: LAST_OWNER_MESSAGE }),
    );
    expect(sessions.revokeAllForUser).not.toHaveBeenCalled();
  });

  it('deactivates the account and ends its open sessions', async () => {
    const { service, sessions, users, audit } = makeService({
      found: userRow({ id: 'user-2' }),
    });

    const view = await service.update(OWNER, 'user-2', { isActive: false });

    expect(view.isActive).toBe(false);
    expect(sessions.revokeAllForUser).toHaveBeenCalledWith('user-2');
    expect(users.save.mock.calls[0][0]).toMatchObject({ isActive: false });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'user.deactivated' }),
    );
  });

  it('reactivates the account and writes it in the audit trail', async () => {
    const { service, audit } = makeService({
      found: userRow({ id: 'user-2', isActive: false }),
    });

    const view = await service.update(OWNER, 'user-2', { isActive: true });

    expect(view.isActive).toBe(true);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'user.reactivated' }),
    );
  });

  it('never changes the password', async () => {
    const { service, users } = makeService({
      found: userRow({ id: 'user-2' }),
    });

    await service.update(OWNER, 'user-2', { name: 'Ana Luz' });

    expect(users.update).not.toHaveBeenCalled();
    // The hash that was in use is still the one of the row.
    expect(users.save.mock.calls[0][0]).toMatchObject({
      name: 'Ana Luz',
      passwordHash: 'stored-hash',
    });
  });

  it('does not find an account of another business', async () => {
    const { service, users } = makeService({ found: null });

    const err = await captureError(
      service.update(OWNER, 'user-2', { isActive: false }),
    );

    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toContain('no existe');
    const where = (
      users.findOne.mock.calls[0][0] as { where: Record<string, unknown> }
    ).where;
    expect(where.businessId).toBe('business-1');
    expect((where.role as { value?: string[] }).value).toEqual([
      'OWNER',
      'EMPLOYEE',
    ]);
  });
});

describe('UsersService.sendCredentials', () => {
  it('generates a new password, stores its hash and mails it', async () => {
    const { service, users, passwords, mailer } = makeService({
      found: userRow({ id: 'user-2' }),
    });

    const result = await service.sendCredentials(OWNER, 'user-2');

    expect(result.password.length).toBeGreaterThanOrEqual(PASSWORD_MIN_LENGTH);
    expect(passwords.hash).toHaveBeenCalledWith(result.password);
    expect(users.update).toHaveBeenCalledWith(
      { id: 'user-2' },
      { passwordHash: 'new-hash' },
    );
    expect(mailer.send).toHaveBeenCalledTimes(1);
    const [to, , body] = mailer.send.mock.calls[0];
    expect(to).toBe('ana@example.com');
    expect(body).toContain(result.password);
  });

  it('ends the open sessions of the account: the old password stops working', async () => {
    const { service, sessions } = makeService({
      found: userRow({ id: 'user-2' }),
    });

    await service.sendCredentials(OWNER, 'user-2');

    expect(sessions.revokeAllForUser).toHaveBeenCalledWith('user-2');
  });

  it('sets the password the owner wrote and ends the sessions of the account', async () => {
    const { service, users, passwords, sessions, mailer } = makeService({
      found: userRow({ id: 'user-2' }),
    });

    const result = await service.setPassword(OWNER, 'user-2', {
      password: 'una-clave-que-escribio-el-dueno',
    });

    expect(result.password).toBe('una-clave-que-escribio-el-dueno');
    expect(passwords.hash).toHaveBeenCalledWith(
      'una-clave-que-escribio-el-dueno',
    );
    expect(users.update).toHaveBeenCalledWith(
      { id: 'user-2' },
      { passwordHash: 'new-hash' },
    );
    // The password that was in use stops working: its sessions end.
    expect(sessions.revokeAllForUser).toHaveBeenCalledWith('user-2');
    expect(mailer.send).toHaveBeenCalledTimes(1);
  });

  it('generates the password when the owner does not write one', async () => {
    const { service, passwords } = makeService({
      found: userRow({ id: 'user-2' }),
    });

    const result = await service.setPassword(OWNER, 'user-2', {});

    expect(result.password.length).toBeGreaterThanOrEqual(PASSWORD_MIN_LENGTH);
    expect(passwords.hash).toHaveBeenCalledWith(result.password);
  });

  it('does not mail the new password when the owner asks not to', async () => {
    const { service, mailer } = makeService({
      found: userRow({ id: 'user-2' }),
    });

    await service.setPassword(OWNER, 'user-2', {
      password: 'una-clave-que-escribio-el-dueno',
      sendEmail: false,
    });

    expect(mailer.send).not.toHaveBeenCalled();
  });

  it('refuses a password that does not pass the policy', async () => {
    const { service, users } = makeService({
      found: userRow({ id: 'user-2' }),
    });

    const error = await captureError(
      service.setPassword(OWNER, 'user-2', { password: 'corta' }),
    );

    expect(error).toBeInstanceOf(BadRequestException);
    expect(error.message).toContain('12 caracteres');
    expect(users.update).not.toHaveBeenCalled();
  });

  it('refuses to change the password of the owner through the team screen', async () => {
    // The owner changes his own password with his own route, where the
    // session that is changing it survives.
    const { service, users } = makeService({
      found: userRow({ id: OWNER.id, role: 'OWNER' }),
      owners: 2,
    });

    const error = await captureError(
      service.setPassword(OWNER, OWNER.id, {
        password: 'una-clave-que-escribio-el-dueno',
      }),
    );

    expect(error).toBeInstanceOf(BadRequestException);
    expect(error.message).toContain('tu perfil');
    expect(users.update).not.toHaveBeenCalled();
  });

  it('never sends the password that was in use', async () => {
    // Only the hash is stored: the old password cannot be sent again.
    const { service, mailer } = makeService({
      found: userRow({ id: 'user-2', passwordHash: 'old-hash' }),
    });

    const result = await service.sendCredentials(OWNER, 'user-2');

    const body = mailer.send.mock.calls[0][2] as string;
    expect(body).not.toContain('old-hash');
    expect(result.password).not.toBe('old-hash');
  });

  it('writes the resend in the audit trail', async () => {
    const { service, audit } = makeService({
      found: userRow({ id: 'user-2' }),
    });

    await service.sendCredentials(OWNER, 'user-2');

    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'user.credentials_sent' }),
    );
  });
});
