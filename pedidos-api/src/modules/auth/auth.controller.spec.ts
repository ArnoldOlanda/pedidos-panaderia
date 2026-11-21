import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthController } from './auth.controller';
import { RESEND_VERIFICATION_MESSAGE } from './auth.service';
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
  emailVerified: true,
};

const request = { user: USER } as never;

/** The same request, with the address and the agent of the browser. */
const withIp = (req: unknown): never =>
  ({
    ...(req as { user: JwtUser }),
    ip: '127.0.0.1',
    headers: { 'user-agent': 'jest-agent' },
  }) as never;

function makeController(overrides: Record<string, unknown> = {}) {
  const auth = {
    getMe: jest.fn().mockResolvedValue({ user: { id: 'user-1' } }),
    changePassword: jest.fn().mockResolvedValue(undefined),
    listSessions: jest.fn().mockResolvedValue([]),
    revokeSession: jest.fn().mockResolvedValue(undefined),
    clearCookie: jest.fn(),
    login: jest.fn().mockResolvedValue({
      user: { id: 'user-1' },
      token: 'jwt-token',
      mfaRequired: false,
      challengeToken: null,
    }),
    setupTwoFactor: jest.fn().mockResolvedValue({
      secret: 'ABC',
      otpauthUri: 'otpauth://totp/x',
    }),
    enableTwoFactor: jest.fn().mockResolvedValue({ enabled: true }),
    disableTwoFactor: jest.fn().mockResolvedValue({ enabled: false }),
    twoFactorStatus: jest.fn().mockResolvedValue({ enabled: true }),
    verifyTwoFactor: jest.fn().mockResolvedValue({
      user: { id: 'user-1' },
      token: 'jwt-token',
    }),
    register: jest.fn().mockResolvedValue({
      user: { id: 'user-1' },
      token: 'jwt-token',
    }),
    verifyEmail: jest.fn().mockResolvedValue(undefined),
    resendVerification: jest
      .fn()
      .mockResolvedValue({ message: RESEND_VERIFICATION_MESSAGE }),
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

describe('AuthController.register', () => {
  it('opens the session of the new buyer and answers with the account', async () => {
    const { controller, auth } = makeController({
      register: jest.fn().mockResolvedValue({
        user: { id: 'user-1', emailVerified: false },
        token: 'jwt-token',
      }),
    });
    const res = { cookie: jest.fn(), clearCookie: jest.fn() };

    const result = await controller.register(
      {
        name: 'Ana',
        email: 'ana@example.com',
        password: 'a-very-long-password',
        phone: '999888777',
        address: 'Av. Siempre Viva 742',
      } as never,
      { headers: {} } as never,
      res as never,
    );

    expect(res.cookie).toHaveBeenCalled();
    expect(result).toEqual({ user: { id: 'user-1', emailVerified: false } });
  });

  it('does not open a session when the registration is refused', async () => {
    const { controller } = makeController({
      register: jest
        .fn()
        .mockRejectedValue(new ConflictException('Ese correo ya está registrado')),
    });
    const res = { cookie: jest.fn(), clearCookie: jest.fn() };

    await expect(
      controller.register(
        {
          name: 'Ana',
          email: 'ana@example.com',
          password: 'a-very-long-password',
          phone: '999888777',
          address: 'Av. Siempre Viva 742',
        } as never,
        { headers: {} } as never,
        res as never,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(res.cookie).not.toHaveBeenCalled();
  });
});

describe('AuthController.verifyEmail', () => {
  it('consumes the token of the account of the session', async () => {
    const { controller, auth } = makeController({
      verifyEmail: jest.fn().mockResolvedValue(undefined),
    });

    await controller.verifyEmail(request, { token: 'the-token' } as never);

    expect(auth.verifyEmail).toHaveBeenCalledWith('user-1', 'the-token');
  });
});

describe('AuthController.resendVerification', () => {
  it('asks for a new link and answers with the same message', async () => {
    const { controller, auth } = makeController({
      resendVerification: jest
        .fn()
        .mockResolvedValue({ message: RESEND_VERIFICATION_MESSAGE }),
    });

    const result = await controller.resendVerification(request);

    expect(auth.resendVerification).toHaveBeenCalledWith('user-1');
    expect(result).toEqual({ message: RESEND_VERIFICATION_MESSAGE });
  });
});

describe('AuthController.login', () => {
  it('opens the session when the account does not have the second factor', async () => {
    const { controller } = makeController({
      login: jest.fn().mockResolvedValue({
        user: { id: 'user-1' },
        token: 'jwt-token',
        mfaRequired: false,
        challengeToken: null,
      }),
    });
    const res = { cookie: jest.fn(), clearCookie: jest.fn() };

    const result = await controller.login(
      { email: 'ana@example.com', password: 'x' } as never,
      { headers: {} } as never,
      res as never,
    );

    expect(res.cookie).toHaveBeenCalled();
    expect(result).toEqual({ user: { id: 'user-1' } });
  });

  it('does not open a session when the second factor has to be confirmed', async () => {
    const { controller } = makeController({
      login: jest.fn().mockResolvedValue({
        user: { id: 'user-1' },
        token: null,
        mfaRequired: true,
        challengeToken: 'challenge-token',
      }),
    });
    const res = { cookie: jest.fn(), clearCookie: jest.fn() };

    const result = await controller.login(
      { email: 'ana@example.com', password: 'x' } as never,
      { headers: {} } as never,
      res as never,
    );

    expect(res.cookie).not.toHaveBeenCalled();
    expect(result).toEqual({
      mfaRequired: true,
      challengeToken: 'challenge-token',
    });
  });
});

describe('AuthController.twoFactor', () => {
  it('starts the setup of the second factor for the user of the request', async () => {
    const { controller, auth } = makeController({
      setupTwoFactor: jest
        .fn()
        .mockResolvedValue({ secret: 'ABC', otpauthUri: 'otpauth://totp/x' }),
    });

    const result = await controller.setupTwoFactor(withIp(request));

    expect(auth.setupTwoFactor).toHaveBeenCalledWith('user-1', {
      ip: '127.0.0.1',
      userAgent: 'jest-agent',
    });
    expect(result).toEqual({ secret: 'ABC', otpauthUri: 'otpauth://totp/x' });
  });

  it('activates the second factor with the code and the password', async () => {
    const { controller, auth } = makeController({
      enableTwoFactor: jest.fn().mockResolvedValue({ enabled: true }),
    });

    await controller.enableTwoFactor(request, {
      code: '123456',
      password: 'x',
    } as never);

    expect(auth.enableTwoFactor).toHaveBeenCalledWith('user-1', '123456', 'x');
  });

  it('deactivates the second factor with the password', async () => {
    const { controller, auth } = makeController({
      disableTwoFactor: jest.fn().mockResolvedValue({ enabled: false }),
    });

    await controller.disableTwoFactor(request, { password: 'x' } as never);

    expect(auth.disableTwoFactor).toHaveBeenCalledWith('user-1', 'x');
  });

  it('says whether the second factor is active', async () => {
    const { controller, auth } = makeController({
      twoFactorStatus: jest.fn().mockResolvedValue({ enabled: true }),
    });

    await expect(controller.twoFactorStatus(request)).resolves.toEqual({
      enabled: true,
    });
    expect(auth.twoFactorStatus).toHaveBeenCalledWith('user-1');
  });

  it('opens the session when the code is confirmed', async () => {
    const { controller } = makeController({
      verifyTwoFactor: jest.fn().mockResolvedValue({
        user: { id: 'user-1' },
        token: 'jwt-token',
      }),
    });
    const res = { cookie: jest.fn(), clearCookie: jest.fn() };

    const result = await controller.verifyTwoFactor(
      { challengeToken: 'token', code: '123456' } as never,
      { headers: {} } as never,
      res as never,
    );

    expect(res.cookie).toHaveBeenCalled();
    expect(result).toEqual({ user: { id: 'user-1' } });
  });

  it('does not open a session when the code is refused', async () => {
    const { controller } = makeController({
      verifyTwoFactor: jest
        .fn()
        .mockRejectedValue(new UnauthorizedException('El código no es válido')),
    });
    const res = { cookie: jest.fn(), clearCookie: jest.fn() };

    await expect(
      controller.verifyTwoFactor(
        { challengeToken: 'token', code: '000000' } as never,
        { headers: {} } as never,
        res as never,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(res.cookie).not.toHaveBeenCalled();
  });
});

describe('AuthController.changePassword', () => {
  it('changes the password of the user of the request', async () => {
    const { controller, auth } = makeController();

    await controller.changePassword(
      { newPassword: 'una-clave-nueva-larga' },
      { user: { id: 'user-1', sid: 'session-1' } } as never,
    );

    expect(auth.changePassword).toHaveBeenCalledWith(
      'user-1',
      'session-1',
      { newPassword: 'una-clave-nueva-larga' },
    );
  });
});
