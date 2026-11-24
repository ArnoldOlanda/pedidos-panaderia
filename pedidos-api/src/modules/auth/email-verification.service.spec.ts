import { BadRequestException } from '@nestjs/common';
import {
  INVALID_VERIFICATION_MESSAGE,
  VerificationService,
} from './email-verification.service';
import { hashSecret } from './secret';

// @nestjs/typeorm@12 ships pure ESM, which jest cannot parse. The service
// imports it transitively, so it is stubbed the same way the other specs in
// this repo do.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  getRepositoryToken: () => 'REPO',
}));

const USER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_USER_ID = '22222222-2222-4222-8222-222222222222';
const WEB_ORIGIN = 'https://pedidos.example.com';

const buyer = (over: Record<string, unknown> = {}) => ({
  id: USER_ID,
  name: 'Ana',
  email: 'ana@example.com',
  role: 'BUYER' as const,
  businessId: 'business-1',
  isActive: true,
  tokenVersion: 1,
  emailVerifiedAt: null,
  ...over,
});

const verificationRow = (
  over: Record<string, unknown> = {},
): Record<string, unknown> => ({
  id: 'verification-1',
  userId: USER_ID,
  email: 'ana@example.com',
  tokenHash: hashSecret('the-token'),
  createdAt: new Date('2026-01-01'),
  expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  usedAt: null,
  ...over,
});

/**
 * The fake repositories of the service.
 *
 * The `update` of the verifications mimics the database on the two paths the
 * service uses: invalidating the previous links (a patch on `expiresAt`) and
 * consuming a link (a patch on `usedAt` that only wins while the row is
 * unused).
 */
function makeService(options: { row?: Record<string, unknown> | null } = {}) {
  const row = options.row === undefined ? null : options.row;
  const verifications = {
    create: jest.fn((data: unknown) => data),
    save: jest.fn(async (saved: unknown) => saved),
    findOne: jest.fn(async () => row),
    update: jest.fn(
      async (criteria: unknown, patch: Record<string, unknown>) => {
        if (!row) return { affected: 0 };
        const wanted = (criteria as { id?: string }).id;
        if (wanted && wanted !== row.id) return { affected: 0 };
        if ('usedAt' in patch) {
          // A row that was already used cannot be consumed twice.
          if (row.usedAt !== null) return { affected: 0 };
          row.usedAt = patch.usedAt;
          return { affected: 1 };
        }
        if ('expiresAt' in patch) {
          row.expiresAt = patch.expiresAt;
          return { affected: 1 };
        }
        return { affected: 0 };
      },
    ),
  };

  const users = {
    findOne: jest.fn(async () => buyer()),
    update: jest.fn(async () => ({ affected: 1 })),
  };

  const mailer = { send: jest.fn().mockResolvedValue(undefined) };

  const config = {
    get: jest.fn((key: string) =>
      key === 'WEB_ORIGIN' ? WEB_ORIGIN : undefined,
    ),
  };

  const service = new VerificationService(
    verifications as never,
    users as never,
    mailer as never,
    config as never,
  );

  return { service, verifications, users, mailer };
}

/** The token of the link that was sent by mail. */
function sentToken(mailer: { send: jest.Mock }): string {
  const text = mailer.send.mock.calls[0][2] as string;
  const match = /\/verify-email\?token=([^\s]+)/.exec(text);
  expect(match).not.toBeNull();
  return (match as RegExpExecArray)[1];
}

describe('VerificationService.sendVerificationEmail', () => {
  it('sends the link with the token to the address of the account', async () => {
    const { service, mailer } = makeService();

    await service.sendVerificationEmail(buyer() as never);

    expect(mailer.send).toHaveBeenCalledTimes(1);
    const [to, subject, text] = mailer.send.mock.calls[0] as [
      string,
      string,
      string,
    ];
    expect(to).toBe('ana@example.com');
    expect(subject).toContain('correo');
    expect(text).toContain(`${WEB_ORIGIN}/verify-email?token=`);
  });

  it('stores the hash of the token, never the token itself', async () => {
    const { service, verifications, mailer } = makeService();

    await service.sendVerificationEmail(buyer() as never);

    const saved = verifications.save.mock.calls[0][0] as Record<
      string,
      unknown
    >;
    const token = sentToken(mailer);
    expect(saved.tokenHash).toBe(hashSecret(token));
    expect(saved.tokenHash).not.toBe(token);
    expect(JSON.stringify(saved)).not.toContain(token);
    expect(saved.userId).toBe(USER_ID);
    expect(saved.email).toBe('ana@example.com');
    expect(saved.usedAt).toBeNull();
  });

  it('gives the link a day to be used', async () => {
    const { service, verifications } = makeService();

    await service.sendVerificationEmail(buyer() as never);

    const saved = verifications.save.mock.calls[0][0] as Record<
      string,
      unknown
    >;
    const expiresAt = saved.expiresAt as Date;
    const inHours = (expiresAt.getTime() - Date.now()) / (60 * 60 * 1000);
    expect(inHours).toBeGreaterThan(23.9);
    expect(inHours).toBeLessThan(24.1);
  });

  it('invalidates the previous links when a new one is sent', async () => {
    const { service, verifications } = makeService({
      row: verificationRow(),
    });

    await service.sendVerificationEmail(buyer() as never);

    expect(verifications.update).toHaveBeenCalledWith(
      expect.objectContaining({ userId: USER_ID }),
      { expiresAt: expect.any(Date) },
    );
  });
});

describe('VerificationService.verify', () => {
  it('marks the email of the account as verified and consumes the link', async () => {
    const row = verificationRow();
    const { service, users } = makeService({ row });

    await service.verify(USER_ID, 'the-token');

    expect(users.update).toHaveBeenCalledWith(
      { id: USER_ID },
      { emailVerifiedAt: expect.any(Date) },
    );
    expect(row.usedAt).not.toBeNull();
  });

  it('refuses an unknown link with the same message of an expired one', async () => {
    const unknown = makeService({ row: null });
    const expired = makeService({
      row: verificationRow({
        expiresAt: new Date(Date.now() - 1000),
      }),
    });
    const used = makeService({ row: verificationRow({ usedAt: new Date() }) });

    for (const svc of [unknown, expired, used]) {
      await expect(
        svc.service.verify(USER_ID, 'the-token'),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(svc.service.verify(USER_ID, 'the-token')).rejects.toThrow(
        INVALID_VERIFICATION_MESSAGE,
      );
    }
  });

  it('refuses a link that belongs to another account', async () => {
    // The link travels by mail, so anybody could have it: only the session of
    // the owner of the account can consume it.
    const { service, users } = makeService({
      row: verificationRow({ userId: OTHER_USER_ID }),
    });

    await expect(service.verify(USER_ID, 'the-token')).rejects.toThrow(
      INVALID_VERIFICATION_MESSAGE,
    );
    expect(users.update).not.toHaveBeenCalled();
  });

  it('does not verify the account when the link was consumed by somebody else', async () => {
    // Two parallel requests with the same link: the second one finds the row
    // unused, but the conditional update affects nothing.
    const row = verificationRow();
    const { service, users } = makeService({ row });
    row.usedAt = new Date();

    await expect(service.verify(USER_ID, 'the-token')).rejects.toThrow(
      INVALID_VERIFICATION_MESSAGE,
    );
    expect(users.update).not.toHaveBeenCalled();
  });
});

describe('VerificationService.resend', () => {
  it('sends a new link for the account of the session', async () => {
    const { service, mailer } = makeService();

    await service.resend(USER_ID);

    expect(mailer.send).toHaveBeenCalledTimes(1);
  });

  it('answers the same way when the mail cannot be delivered', async () => {
    // A broken mailer must not turn the answer of the resend into a
    // different one: the client only learns that a link was asked for.
    const { service, mailer } = makeService();
    mailer.send.mockRejectedValue(new Error('Resend is down'));

    await expect(service.resend(USER_ID)).resolves.toBeUndefined();
  });
});
