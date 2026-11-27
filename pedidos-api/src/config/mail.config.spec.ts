import {
  MailConfigError,
  resolveMailConfig,
  type MailEnvInput,
} from './mail.config';

/** A development-shaped env: no provider, no production. */
const dev = (extra: Partial<MailEnvInput> = {}): MailEnvInput => ({
  NODE_ENV: 'development',
  ...extra,
});

/** A production-shaped env: the log provider is not an option there. */
const prod = (extra: Partial<MailEnvInput> = {}): MailEnvInput => ({
  NODE_ENV: 'production',
  ...extra,
});

describe('resolveMailConfig — the provider', () => {
  it('writes the message to the log when nothing is configured', () => {
    // Development is the default: no credentials, no network, and the link
    // of the password reset is readable in the server log.
    const config = resolveMailConfig(dev());

    expect(config.provider).toBe('log');
    expect(config.smtp).toBeNull();
  });

  it('accepts the name the log provider had before', () => {
    // `none` is what the environments of today carry: it must keep working.
    expect(resolveMailConfig(dev({ MAILER_PROVIDER: 'none' })).provider).toBe(
      'log',
    );
  });

  it('accepts smtp and resend', () => {
    expect(
      resolveMailConfig(
        dev({
          MAILER_PROVIDER: 'smtp',
          SMTP_URL: 'smtp://user:pass@sandbox.smtp.mailtrap.io:2525',
        }),
      ).provider,
    ).toBe('smtp');

    expect(
      resolveMailConfig(
        dev({ MAILER_PROVIDER: 'resend', RESEND_API_KEY: 're_key_123' }),
      ).provider,
    ).toBe('resend');
  });

  it('refuses a provider that does not exist', () => {
    // A typo must not fall back to the logger: the reset links and the
    // credentials of the team would end up in the server log.
    expect(() =>
      resolveMailConfig(dev({ MAILER_PROVIDER: 'resned' })),
    ).toThrow(MailConfigError);

    expect(() =>
      resolveMailConfig(dev({ MAILER_PROVIDER: 'resned' })),
    ).toThrow(/MAILER_PROVIDER/);
  });

  it('names the providers it knows when it refuses one', () => {
    let message = '';
    try {
      resolveMailConfig(dev({ MAILER_PROVIDER: 'resned' }));
    } catch (err) {
      message = (err as Error).message;
    }

    expect(message).toContain('log');
    expect(message).toContain('smtp');
    expect(message).toContain('resend');
  });
});

describe('resolveMailConfig — the log provider in production', () => {
  it('refuses to start in production with the log provider', () => {
    expect(() => resolveMailConfig(prod({ MAILER_PROVIDER: 'log' }))).toThrow(
      /production/i,
    );
  });

  it('refuses to start in production with the legacy name of the log provider', () => {
    expect(() => resolveMailConfig(prod({ MAILER_PROVIDER: 'none' }))).toThrow(
      /production/i,
    );
  });

  it('refuses to start in production without a provider', () => {
    // Without a provider the messages would be written to the log, and the
    // log of a container is not a place for a password reset link.
    expect(() => resolveMailConfig(prod())).toThrow(/production/i);
  });
});

describe('resolveMailConfig — the credentials of each provider', () => {
  it('requires the Resend key when the provider is resend', () => {
    expect(() =>
      resolveMailConfig(prod({ MAILER_PROVIDER: 'resend' })),
    ).toThrow(/RESEND_API_KEY/);
  });

  it('requires the SMTP url when the provider is smtp', () => {
    expect(() => resolveMailConfig(prod({ MAILER_PROVIDER: 'smtp' }))).toThrow(
      /SMTP_URL/,
    );
  });

  it('does not ask for the credentials of a provider that is not selected', () => {
    // The SMTP url of a deployment that sends with Resend is none of its
    // business, and the other way around.
    expect(() =>
      resolveMailConfig(
        prod({ MAILER_PROVIDER: 'resend', RESEND_API_KEY: 're_key_123' }),
      ),
    ).not.toThrow();
  });
});

describe('resolveMailConfig — the SMTP url', () => {
  it('reads the host, the port, the user and the password', () => {
    // The shape of the credentials of the Mailtrap sandbox.
    const config = resolveMailConfig(
      dev({
        MAILER_PROVIDER: 'smtp',
        SMTP_URL: 'smtp://d9172cb5ec0325:secret@sandbox.smtp.mailtrap.io:2525',
      }),
    );

    expect(config.smtp).toEqual({
      host: 'sandbox.smtp.mailtrap.io',
      port: 2525,
      secure: false,
      user: 'd9172cb5ec0325',
      password: 'secret',
    });
  });

  it('reads a url with the implicit TLS of smtps', () => {
    const config = resolveMailConfig(
      dev({
        MAILER_PROVIDER: 'smtp',
        SMTP_URL: 'smtps://user:pass@smtp.resend.com:465',
      }),
    );

    expect(config.smtp?.secure).toBe(true);
    expect(config.smtp?.port).toBe(465);
  });

  it('defaults the port to 587 for smtp and to 465 for smtps', () => {
    expect(
      resolveMailConfig(
        dev({ MAILER_PROVIDER: 'smtp', SMTP_URL: 'smtp://user:pass@mail.io' }),
      ).smtp?.port,
    ).toBe(587);

    expect(
      resolveMailConfig(
        dev({
          MAILER_PROVIDER: 'smtp',
          SMTP_URL: 'smtps://user:pass@mail.io',
        }),
      ).smtp?.port,
    ).toBe(465);
  });

  it('refuses a url that is not a url', () => {
    expect(() =>
      resolveMailConfig(
        dev({ MAILER_PROVIDER: 'smtp', SMTP_URL: 'not-a-url' }),
      ),
    ).toThrow(/SMTP_URL/);
  });

  it('refuses a url without a host', () => {
    expect(() =>
      resolveMailConfig(
        dev({ MAILER_PROVIDER: 'smtp', SMTP_URL: 'smtp://user:pass@' }),
      ),
    ).toThrow(/SMTP_URL/);
  });

  it('refuses a url without the user and the password', () => {
    // Mailtrap and Resend both authenticate: a relay without credentials is
    // not a shape these providers have.
    expect(() =>
      resolveMailConfig(
        dev({ MAILER_PROVIDER: 'smtp', SMTP_URL: 'smtp://mail.io:2525' }),
      ),
    ).toThrow(/SMTP_URL/);
  });

  it('refuses a port that is not a port', () => {
    expect(() =>
      resolveMailConfig(
        dev({
          MAILER_PROVIDER: 'smtp',
          SMTP_URL: 'smtp://user:pass@mail.io:99999',
        }),
      ),
    ).toThrow(/SMTP_URL/);
  });
});

describe('resolveMailConfig — the sender', () => {
  it('uses the sender of the environment', () => {
    const config = resolveMailConfig(
      dev({ MAIL_FROM: 'Pedidos <panaderia@example.com>' }),
    );

    expect(config.from).toBe('Pedidos <panaderia@example.com>');
  });

  it('falls back to a sender that is not empty', () => {
    expect(resolveMailConfig(dev()).from).not.toBe('');
  });
});
