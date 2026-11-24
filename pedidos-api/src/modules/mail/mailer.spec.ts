import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createMailer } from './mail.module';
import { NoopMailer } from './noop.mailer';
import { ResendMailer } from './resend.mailer';

interface FetchCall {
  url: string;
  init: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  };
}

describe('ResendMailer', () => {
  const calls: FetchCall[] = [];
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    calls.length = 0;
    (globalThis as { fetch: unknown }).fetch = jest.fn(
      async (url: string, init: FetchCall['init']) => {
        calls.push({ url, init });
        return { ok: true, status: 200 };
      },
    );
  });

  afterAll(() => {
    (globalThis as { fetch: unknown }).fetch = originalFetch;
  });

  it('posts the message to the Resend API with the bearer key', async () => {
    const mailer = new ResendMailer('re_key_123', 'Pedidos <noreply@example.com>');

    await mailer.send('ana@example.com', 'Restablecer contraseña', 'enlace');

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://api.resend.com/emails');
    expect(calls[0].init.method).toBe('POST');
    expect(calls[0].init.headers).toMatchObject({
      Authorization: 'Bearer re_key_123',
      'Content-Type': 'application/json',
    });
    const body = JSON.parse(calls[0].init.body ?? '{}');
    expect(body).toMatchObject({
      from: 'Pedidos <noreply@example.com>',
      to: ['ana@example.com'],
      subject: 'Restablecer contraseña',
      text: 'enlace',
    });
  });

  it('fails loudly when the provider rejects the message', async () => {
    (globalThis as { fetch: unknown }).fetch = jest.fn(async () => ({
      ok: false,
      status: 422,
    }));

    const mailer = new ResendMailer('re_key_123', 'noreply@example.com');

    await expect(
      mailer.send('ana@example.com', 'Hola', 'enlace'),
    ).rejects.toThrow(/422/);
  });
});

describe('createMailer', () => {
  const config = (values: Record<string, string | undefined>) =>
    ({ get: (key: string) => values[key] }) as unknown as ConfigService;

  it('refuses to start in production with the "none" provider', () => {
    // The reset and the invitation links are as secret as the log that holds
    // them: in production they must be sent, not written down.
    expect(() =>
      createMailer(
        config({ NODE_ENV: 'production', MAILER_PROVIDER: 'none' }),
      ),
    ).toThrow(/production/i);
  });

  it('refuses to start in production when no provider is configured', () => {
    expect(() => createMailer(config({ NODE_ENV: 'production' }))).toThrow(
      /production/i,
    );
  });

  it('refuses a provider that does not exist', () => {
    expect(() =>
      createMailer(
        config({ NODE_ENV: 'development', MAILER_PROVIDER: 'resned' }),
      ),
    ).toThrow(/MAILER_PROVIDER/);
  });

  it('allows the "none" provider outside production', () => {
    const mailer = createMailer(
      config({ NODE_ENV: 'development', MAILER_PROVIDER: 'none' }),
    );
    expect(mailer).toBeInstanceOf(NoopMailer);
  });

  it('requires the API key when the provider is resend', () => {
    expect(() =>
      createMailer(
        config({ NODE_ENV: 'production', MAILER_PROVIDER: 'resend' }),
      ),
    ).toThrow(/RESEND_API_KEY/);
  });

  it('builds the Resend mailer in production when the key is there', () => {
    const mailer = createMailer(
      config({
        NODE_ENV: 'production',
        MAILER_PROVIDER: 'resend',
        RESEND_API_KEY: 're_key_123',
      }),
    );
    expect(mailer).toBeInstanceOf(ResendMailer);
  });
});

describe('NoopMailer', () => {
  it('logs the recipient and the link so the flow can be tested without a provider', async () => {
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    await new NoopMailer().send(
      'ana@example.com',
      'Restablecer contraseña',
      'https://pedidos.example.com/reset-password?token=abc',
    );

    expect(log).toHaveBeenCalled();
    const logged = log.mock.calls.map((call) => call.join(' ')).join('\n');
    expect(logged).toContain('ana@example.com');
    expect(logged).toContain(
      'https://pedidos.example.com/reset-password?token=abc',
    );

    log.mockRestore();
  });
});
