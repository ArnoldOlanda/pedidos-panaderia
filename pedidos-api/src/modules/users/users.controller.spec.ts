import { ConflictException } from '@nestjs/common';
import { HTTP_CODE_METADATA } from '@nestjs/common/constants';
import type { JwtUser } from '../auth/strategies/jwt.strategy';
import { UsersController } from './users.controller';

// @nestjs/typeorm@12 ships pure ESM, which jest cannot parse. The service
// imports it transitively, so it is stubbed the same way the other specs in
// this repo do.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  getRepositoryToken: () => 'REPO',
}));

const OWNER: JwtUser = {
  id: 'owner-1',
  role: 'OWNER',
  businessId: 'business-1',
  sid: 'session-1',
  tv: 1,
  emailVerified: true,
};

const request = { user: OWNER } as never;

const VIEW = {
  id: 'user-2',
  name: 'Ana',
  email: 'ana@example.com',
  role: 'EMPLOYEE',
  phone: null,
  address: null,
  isActive: true,
  emailVerified: true,
  lastLoginAt: null,
  createdAt: new Date('2026-01-01'),
};

function makeController(overrides: Record<string, unknown> = {}) {
  const service = {
    list: jest.fn().mockResolvedValue([VIEW]),
    create: jest
      .fn()
      .mockResolvedValue({ user: VIEW, password: 'a-very-long-password' }),
    update: jest.fn().mockResolvedValue(VIEW),
    sendCredentials: jest
      .fn()
      .mockResolvedValue({ password: 'another-long-password' }),
    setPassword: jest
      .fn()
      .mockResolvedValue({ password: 'the-password-of-the-owner' }),
    ...overrides,
  };
  const controller = new UsersController(service as never);
  return { controller, service };
}

describe('UsersController.list', () => {
  it('lists the team of the business of the owner', async () => {
    const { controller, service } = makeController();

    const result = await controller.list(request);

    expect(service.list).toHaveBeenCalledWith('business-1');
    expect(result).toEqual([VIEW]);
  });
});

describe('UsersController.create', () => {
  it('creates the account of the team and answers with the user and the password', async () => {
    const { controller, service } = makeController();

    const result = await controller.create(
      {
        name: 'Ana',
        email: 'ana@example.com',
        role: 'EMPLOYEE',
      } as never,
      request,
    );

    expect(service.create).toHaveBeenCalledWith(
      { id: 'owner-1', businessId: 'business-1' },
      expect.objectContaining({ email: 'ana@example.com' }),
    );
    expect(result).toEqual({
      user: VIEW,
      password: 'a-very-long-password',
    });
  });

  it('answers 201', () => {
    expect(
      Reflect.getMetadata(HTTP_CODE_METADATA, UsersController.prototype.create),
    ).toBe(201);
  });

  it('passes the conflict of a repeated email through', async () => {
    const { controller } = makeController({
      create: jest
        .fn()
        .mockRejectedValue(
          new ConflictException(
            'Ese correo ya está registrado en este negocio',
          ),
        ),
    });

    await expect(
      controller.create(
        { name: 'Ana', email: 'ana@example.com', role: 'EMPLOYEE' } as never,
        request,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('UsersController.update', () => {
  it('changes a member of the team', async () => {
    const { controller, service } = makeController();

    const result = await controller.update(
      'user-2',
      { isActive: false } as never,
      request,
    );

    expect(service.update).toHaveBeenCalledWith(
      { id: 'owner-1', businessId: 'business-1' },
      'user-2',
      { isActive: false },
    );
    expect(result).toEqual(VIEW);
  });

  it('answers 200', () => {
    expect(
      Reflect.getMetadata(HTTP_CODE_METADATA, UsersController.prototype.update),
    ).toBe(200);
  });
});

describe('UsersController.sendCredentials', () => {
  it('asks for new credentials and answers with the new password', async () => {
    const { controller, service } = makeController();

    const result = await controller.sendCredentials('user-2', request);

    expect(service.sendCredentials).toHaveBeenCalledWith(
      { id: 'owner-1', businessId: 'business-1' },
      'user-2',
    );
    expect(result).toEqual({ password: 'another-long-password' });
  });

  it('answers 202', () => {
    expect(
      Reflect.getMetadata(
        HTTP_CODE_METADATA,
        UsersController.prototype.sendCredentials,
      ),
    ).toBe(202);
  });
});

describe('UsersController.setPassword', () => {
  it('sets the password of a member of the team and answers with it', async () => {
    const { controller, service } = makeController();

    const result = await controller.setPassword('user-2', {
      password: 'the-password-of-the-owner',
    }, request);

    expect(service.setPassword).toHaveBeenCalledWith(
      { id: 'owner-1', businessId: 'business-1' },
      'user-2',
      { password: 'the-password-of-the-owner' },
    );
    expect(result).toEqual({ password: 'the-password-of-the-owner' });
  });

  it('answers 200', () => {
    expect(
      Reflect.getMetadata(
        HTTP_CODE_METADATA,
        UsersController.prototype.setPassword,
      ),
    ).toBe(200);
  });
});
