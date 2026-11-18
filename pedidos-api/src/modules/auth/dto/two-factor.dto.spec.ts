import { BadRequestException, ValidationPipe } from '@nestjs/common';
import {
  DisableTwoFactorDto,
  EnableTwoFactorDto,
  VerifyTwoFactorDto,
} from './two-factor.dto';

// Mirrors the global pipe of src/main.ts, so this spec proves what the
// client sees: the body of the enrollment has to carry the code of the app
// and the password of the account.
const pipe = new ValidationPipe({ whitelist: true, transform: true });

const transform = (payload: unknown, metatype: unknown) =>
  pipe.transform(payload, { type: 'body', metatype } as never);

describe('the body of the enrollment of the second factor', () => {
  it('passes with the code and the password', async () => {
    const result = await transform(
      { code: '123456', password: 'a-very-long-password' },
      EnableTwoFactorDto,
    );

    expect(result).toBeInstanceOf(EnableTwoFactorDto);
    expect(result.code).toBe('123456');
    expect(result.password).toBe('a-very-long-password');
  });

  it('refuses an enrollment without the password', async () => {
    // A stolen session must not be able to enroll a secret of its own: the
    // password is what proves that the person is there.
    await expect(
      transform({ code: '123456' }, EnableTwoFactorDto),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses an enrollment without the code', async () => {
    await expect(
      transform({ password: 'a-very-long-password' }, EnableTwoFactorDto),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses a code that is not six digits', async () => {
    await expect(
      transform({ code: '12345', password: 'x' }, EnableTwoFactorDto),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('the body of the deactivation of the second factor', () => {
  it('passes with the password', async () => {
    const result = await transform({ password: 'x' }, DisableTwoFactorDto);

    expect(result).toBeInstanceOf(DisableTwoFactorDto);
    expect(result.password).toBe('x');
  });

  it('refuses an empty password', async () => {
    await expect(
      transform({ password: '' }, DisableTwoFactorDto),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('the body of the verification of the code', () => {
  it('passes with the token and the code', async () => {
    const result = await transform(
      { challengeToken: 'a'.repeat(30), code: '123456' },
      VerifyTwoFactorDto,
    );

    expect(result).toBeInstanceOf(VerifyTwoFactorDto);
  });

  it('refuses a body without the token of the challenge', async () => {
    await expect(
      transform({ code: '123456' }, VerifyTwoFactorDto),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
