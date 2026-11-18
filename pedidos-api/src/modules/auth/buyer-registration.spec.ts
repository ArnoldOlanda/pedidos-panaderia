import { ConflictException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { AuthService } from './auth.service';
import { PasswordService } from './password.service';

// @nestjs/typeorm@12 ships pure ESM, which jest cannot parse. The service
// imports it transitively, so it is stubbed the same way the other specs in
// this repo do.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  getRepositoryToken: () => 'REPO',
}));

const BUSINESS_ID = '00000000-0000-4000-8000-000000000001';
const PASSWORD = 'a-very-long-password';

const REGISTER_DTO = {
  name: 'Ana Compradora',
  email: 'Ana@Example.com',
  password: PASSWORD,
  phone: '999888777',
  address: 'Av. Siempre Viva 742',
};

/**
 * The user repository.
 *
 * The email lookup goes through a query builder (the comparison is on
 * `lower(email)`, the expression of the unique index), so the fake has one.
 */
function usersRepo(existing: unknown) {
  const builder = {
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getOne: jest.fn(async () => existing),
    update: jest.fn().mockReturnThis(),
    set: jest.fn().mockReturnThis(),
    execute: jest.fn(async () => ({ affected: 1 })),
  };
  return {
    create: jest.fn((data: unknown) => ({
      id: 'user-1',
      ...(data as Record<string, unknown>),
    })),
    save: jest.fn(async (row: unknown) => row),
    findOne: jest.fn().mockResolvedValue(null),
    find: jest.fn().mockResolvedValue([]),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
    createQueryBuilder: jest.fn(() => builder),
  };
}

function makeService(options: { existing?: unknown } = {}) {
  const users = usersRepo(options.existing ?? null);

  const businesses = {
    findOne: jest.fn(async () => ({
      id: BUSINESS_ID,
      name: 'Mi negocio',
      slug: 'default',
    })),
  };

  const sessions = {
    create: jest.fn(async (userId: string, opts: unknown) => ({
      session: { id: 'session-1', userId, ...(opts as object) },
      token: 'session-token',
    })),
    revoke: jest.fn(),
    revokeAllForUser: jest.fn(),
    findByToken: jest.fn(),
    listForUser: jest.fn(),
    listActiveForUser: jest.fn().mockResolvedValue([]),
    revokeOwned: jest.fn(),
  };

  // The real password service: the hash of the registration has to be the
  // very same argon2id digest that the login verifies.
  const passwords = new PasswordService();

  const twoFactor = {
    isConfigured: jest.fn().mockReturnValue(false),
    generateSecret: jest.fn(),
    encryptSecret: jest.fn(),
    decryptSecret: jest.fn(),
    buildOtpAuthUri: jest.fn(),
    verifyCode: jest.fn(),
    matchStep: jest.fn(),
  };

  const audit = { record: jest.fn().mockResolvedValue(undefined) };

  const verification = {
    sendVerificationEmail: jest.fn().mockResolvedValue(undefined),
    verify: jest.fn().mockResolvedValue(undefined),
    resend: jest.fn().mockResolvedValue(undefined),
  };

  const mailer = { send: jest.fn().mockResolvedValue(undefined) };
  const jwt = { signAsync: jest.fn().mockResolvedValue('jwt-token') };
  const config = {
    get: jest.fn((key: string) =>
      key === 'WEB_ORIGIN' ? 'https://pedidos.example.com' : undefined,
    ),
  };

  const service = new AuthService(
    users as never,
    { findOne: jest.fn(), update: jest.fn() } as never,
    { findOne: jest.fn(), update: jest.fn() } as never,
    { findOne: jest.fn(), update: jest.fn() } as never,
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

  return { service, users, businesses, sessions, verification, audit };
}

describe('AuthService.register', () => {
  it('creates a buyer of the default business and opens the session', async () => {
    const { service, users, sessions } = makeService();

    const result = await service.register(REGISTER_DTO);

    expect(users.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: REGISTER_DTO.name,
        email: 'ana@example.com',
        role: 'BUYER',
        businessId: BUSINESS_ID,
        isActive: true,
        tokenVersion: 1,
        emailVerifiedAt: null,
      }),
    );
    expect(sessions.create).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({ id: expect.any(String) }),
    );
    expect(result.token).toBe('jwt-token');
    expect(result.user).toEqual(
      expect.objectContaining({
        id: 'user-1',
        email: 'ana@example.com',
        role: 'BUYER',
        emailVerified: false,
      }),
    );
  });

  it('keeps the phone and the address of the buyer in the account', async () => {
    // The registration form asks for them: a form that collects data and
    // throws it away is a form that lies. The order still carries its own
    // snapshot of what the buyer typed that day (D8).
    const { service, users } = makeService();

    await service.register(REGISTER_DTO);

    expect(users.create).toHaveBeenCalledWith(
      expect.objectContaining({
        phone: REGISTER_DTO.phone,
        address: REGISTER_DTO.address,
      }),
    );
  });

  it('hashes the password with argon2id and never stores it in clear', async () => {
    const { service, users } = makeService();

    await service.register(REGISTER_DTO);

    const created = users.create.mock.calls[0][0] as Record<string, unknown>;
    const hash = created.passwordHash as string;
    expect(hash).toMatch(/^\$argon2id\$/);
    expect(hash).not.toContain(PASSWORD);
    await expect(argon2.verify(hash, PASSWORD)).resolves.toBe(true);
  });

  it('normalizes the email to lower case', async () => {
    const { service, users } = makeService();

    await service.register(REGISTER_DTO);

    const created = users.create.mock.calls[0][0] as Record<string, unknown>;
    expect(created.email).toBe('ana@example.com');
  });

  it('refuses an email that is already registered', async () => {
    const { service, users } = makeService({
      existing: { id: 'user-9', email: 'ana@example.com' },
    });

    await expect(service.register(REGISTER_DTO)).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(service.register(REGISTER_DTO)).rejects.toThrow(
      'Ese correo ya está registrado',
    );
    expect(users.save).not.toHaveBeenCalled();
  });

  it('sends the verification email of the new account', async () => {
    const { service, verification } = makeService();

    await service.register(REGISTER_DTO);

    expect(verification.sendVerificationEmail).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'user-1', email: 'ana@example.com' }),
    );
  });

  it('creates the account even when the verification email cannot be sent', async () => {
    const { service, verification } = makeService();
    verification.sendVerificationEmail.mockRejectedValue(
      new Error('Resend is down'),
    );

    const result = await service.register(REGISTER_DTO);

    expect(result.user.id).toBe('user-1');
  });
});
