import { ConfigModule, ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { createTransport } from 'nodemailer';
import { createMailer, createMailerOptions, MailModule } from './mail.module';
import { MAILER, type Mailer } from './mailer';
import { LogMailer } from './log.mailer';
import { ResendMailer } from './resend.mailer';
import { SmtpMailer } from './smtp.mailer';

const config = (values: Record<string, string | undefined>) =>
  ({ get: (key: string) => values[key] }) as unknown as ConfigService;

/** A community mailer that records what it was asked to send. */
const fakeMailerService = () => ({
  sendMail: jest.fn(async () => ({ messageId: 'mail-1' })),
});

describe('createMailer — the adapter of each provider', () => {
  it('builds the log mailer for the provider log', () => {
    const mailer = createMailer(config({ NODE_ENV: 'development' }));

    expect(mailer).toBeInstanceOf(LogMailer);
  });

  it('builds the log mailer for the legacy name of the log provider', () => {
    // The environments of today carry `none`: it must keep working.
    const mailer = createMailer(
      config({ NODE_ENV: 'development', MAILER_PROVIDER: 'none' }),
    );

    expect(mailer).toBeInstanceOf(LogMailer);
  });

  it('builds the SMTP mailer for the provider smtp', () => {
    const mailer = createMailer(
      config({
        NODE_ENV: 'development',
        MAILER_PROVIDER: 'smtp',
        SMTP_URL: 'smtp://user:secret@sandbox.smtp.mailtrap.io:2525',
      }),
      fakeMailerService(),
    );

    expect(mailer).toBeInstanceOf(SmtpMailer);
  });

  it('builds the Resend mailer for the provider resend', () => {
    const mailer = createMailer(
      config({
        NODE_ENV: 'production',
        MAILER_PROVIDER: 'resend',
        RESEND_API_KEY: 're_key_123',
      }),
    );

    expect(mailer).toBeInstanceOf(ResendMailer);
  });

  it('refuses to build the SMTP mailer without the community mailer', () => {
    // The SMTP adapter is the community mailer: without it there is no
    // transport to send with.
    expect(() =>
      createMailer(
        config({
          NODE_ENV: 'development',
          MAILER_PROVIDER: 'smtp',
          SMTP_URL: 'smtp://user:secret@sandbox.smtp.mailtrap.io:2525',
        }),
      ),
    ).toThrow(/mailer/i);
  });
});

describe('the wiring of the module', () => {
  const MAIL_ENV_KEYS = [
    'NODE_ENV',
    'MAILER_PROVIDER',
    'SMTP_URL',
    'RESEND_API_KEY',
    'MAIL_FROM',
  ];

  const original: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const key of MAIL_ENV_KEYS) original[key] = process.env[key];
  });

  afterEach(() => {
    for (const key of MAIL_ENV_KEYS) {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    }
  });

  const moduleWith = async (env: Record<string, string>) => {
    for (const key of MAIL_ENV_KEYS) delete process.env[key];
    Object.assign(process.env, env);

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        MailModule,
      ],
    }).compile();

    return moduleRef.get<Mailer>(MAILER);
  };

  it('gives the log mailer to the code that asks for the port', async () => {
    // The three services that inject the port must find the adapter of the
    // provider the environment asks for.
    const mailer = await moduleWith({
      NODE_ENV: 'development',
      MAILER_PROVIDER: 'log',
    });

    expect(mailer).toBeInstanceOf(LogMailer);
  });

  it('gives the log mailer to the code that asks for the port with the legacy name', async () => {
    const mailer = await moduleWith({
      NODE_ENV: 'development',
      MAILER_PROVIDER: 'none',
    });

    expect(mailer).toBeInstanceOf(LogMailer);
  });

  it('gives the SMTP mailer to the code that asks for the port', async () => {
    const mailer = await moduleWith({
      NODE_ENV: 'development',
      MAILER_PROVIDER: 'smtp',
      SMTP_URL: 'smtp://user:secret@sandbox.smtp.mailtrap.io:2525',
    });

    expect(mailer).toBeInstanceOf(SmtpMailer);
  });

  it('gives the Resend mailer to the code that asks for the port', async () => {
    const mailer = await moduleWith({
      NODE_ENV: 'production',
      MAILER_PROVIDER: 'resend',
      RESEND_API_KEY: 're_key_123',
    });

    expect(mailer).toBeInstanceOf(ResendMailer);
  });
});

describe('createMailerOptions — the transport of the community module', () => {
  it('sends to the SMTP server of the environment', () => {
    const options = createMailerOptions(
      config({
        NODE_ENV: 'development',
        MAILER_PROVIDER: 'smtp',
        SMTP_URL: 'smtp://user:secret@sandbox.smtp.mailtrap.io:2525',
      }),
    );

    expect(options.transport).toEqual({
      host: 'sandbox.smtp.mailtrap.io',
      port: 2525,
      secure: false,
      auth: { user: 'user', pass: 'secret' },
    });
  });

  it('is a transport nodemailer understands', () => {
    // The transport is built for nodemailer, so the names of its options are
    // the ones nodemailer reads: the password of the user is `pass`.
    const options = createMailerOptions(
      config({
        NODE_ENV: 'development',
        MAILER_PROVIDER: 'smtp',
        SMTP_URL: 'smtp://user:secret@sandbox.smtp.mailtrap.io:2525',
      }),
    );

    const transporter = createTransport(options.transport as any);
    const smtp = transporter.options as {
      host: string;
      port: number;
      secure: boolean;
      auth: { user: string; pass: string };
    };

    expect(smtp.host).toBe('sandbox.smtp.mailtrap.io');
    expect(smtp.port).toBe(2525);
    expect(smtp.secure).toBe(false);
    expect(smtp.auth).toEqual({ user: 'user', pass: 'secret' });
  });

  it('never opens a connection for the providers that do not use SMTP', () => {
    // The log and the Resend providers send the message by themselves: the
    // transport of the community module must stay inert, so the application
    // does not depend on a server that is not there.
    const log = createMailerOptions(
      config({ NODE_ENV: 'development', MAILER_PROVIDER: 'log' }),
    );
    const resend = createMailerOptions(
      config({
        NODE_ENV: 'production',
        MAILER_PROVIDER: 'resend',
        RESEND_API_KEY: 're_key_123',
      }),
    );

    expect(log.transport).toEqual({ jsonTransport: true });
    expect(resend.transport).toEqual({ jsonTransport: true });
  });

  it('sends every message from the sender of the environment', () => {
    const options = createMailerOptions(
      config({
        NODE_ENV: 'development',
        MAILER_PROVIDER: 'smtp',
        SMTP_URL: 'smtp://user:secret@sandbox.smtp.mailtrap.io:2525',
        MAIL_FROM: 'Pedidos <panaderia@example.com>',
      }),
    );

    expect(options.defaults).toEqual({
      from: 'Pedidos <panaderia@example.com>',
    });
  });

  it('refuses a configuration that cannot work', () => {
    // The application must not start with a mail configuration that would
    // send the messages nowhere.
    expect(() =>
      createMailerOptions(
        config({ NODE_ENV: 'production', MAILER_PROVIDER: 'log' }),
      ),
    ).toThrow(/production/i);
  });
});
