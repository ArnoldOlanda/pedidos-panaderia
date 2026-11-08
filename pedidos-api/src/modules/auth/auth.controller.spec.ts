import {
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthController } from './auth.controller';
import type { JwtUser } from './strategies/jwt.strategy';

// @nestjs/typeorm@12 ships pure ESM, which jest cannot parse. The service
// imports it transitively, so it is stubbed the same way the other specs in
// this repo do.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  getRepositoryToken: () => 'REPO',
}));

const USER: JwtUser = {
  id: 'user-1',
  role: 'OWNER',
  businessId: 'business-1',
  sid: 'session-1',
  tv: 1,
};

const request = { user: USER } as never;

function makeController(overrides: Record<string, unknown> = {}) {
  const auth = {
    getMe: jest.fn().mockResolvedValue({ user: { id: 'user-1' } }),
    listSessions: jest.fn().mockResolvedValue([]),
    revokeSession: jest.fn().mockResolvedValue(undefined),
    clearCookie: jest.fn(),
    ...overrides,
  };
  const config = { get: jest.fn().mockReturnValue(undefined) };
  const controller = new AuthController(auth as never, config as never);
  return { controller, auth };
}

const response = () =>
  ({ cookie: jest.fn(), clearCookie: jest.fn() }) as never;

describe('AuthController.sessions', () => {
  it('lists the sessions of the user of the request', async () => {
    const { controller, auth } = makeController();

    await controller.sessions(request);

    expect(auth.listSessions).toHaveBeenCalledWith('user-1', 'session-1');
  });

  it('revokes a session of the user of the request', async () => {
    const { controller, auth } = makeController();

    await controller.revokeSession(
      request,
      '11111111-1111-4111-8111-111111111111',
    );

    expect(auth.revokeSession).toHaveBeenCalledWith(
      'user-1',
      '11111111-1111-4111-8111-111111111111',
    );
  });

});

describe('AuthController.resetPassword', () => {
  it('does not set a session cookie when the reset is refused', async () => {
    const { controller } = makeController({
      resetPassword: jest
        .fn()
        .mockRejectedValue(
          new BadRequestException(
            'El enlace de restablecimiento no es válido o ya venció',
          ),
        ),
    });
    const res = { cookie: jest.fn(), clearCookie: jest.fn() };

    await expect(
      controller.resetPassword(
        { token: 'raw-token', password: 'a-very-long-password' },
        { headers: {} } as never,
        res as never,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(res.cookie).not.toHaveBeenCalled();
  });
});

describe('AuthController.me', () => {
  it('returns the context of the current user', async () => {
    const { controller, auth } = makeController();

    const context = await controller.me(request, response());

    expect(auth.getMe).toHaveBeenCalledWith('user-1');
    expect(context).toEqual({ user: { id: 'user-1' } });
  });

  it('drops the stale cookie when the user does not exist anymore', async () => {
    const { controller, auth } = makeController({
      getMe: jest.fn().mockRejectedValue(new NotFoundException('nope')),
    });
    const res = { cookie: jest.fn(), clearCookie: jest.fn() };

    await expect(controller.me(request, res as never)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(auth.clearCookie).toHaveBeenCalledWith(res);
  });
});
