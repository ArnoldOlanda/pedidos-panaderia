import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import {
  MailerModule,
  MailerService,
  type MailerOptions,
} from '@nestjs-modules/mailer';
import {
  resolveMailConfig,
  type MailConfig,
  type MailEnvInput,
} from '../../config/mail.config';
import { MAILER, type Mailer } from './mailer';
import { LogMailer } from './log.mailer';
import { ResendMailer } from './resend.mailer';
import { SmtpMailer, type SmtpTransport } from './smtp.mailer';

/** The mail settings of the environment, as the configuration layer sees them. */
function readEnv(config: ConfigService): MailEnvInput {
  return {
    MAILER_PROVIDER: config.get<string>('MAILER_PROVIDER'),
    NODE_ENV: config.get<string>('NODE_ENV'),
    MAIL_FROM: config.get<string>('MAIL_FROM'),
    SMTP_URL: config.get<string>('SMTP_URL'),
    RESEND_API_KEY: config.get<string>('RESEND_API_KEY'),
  };
}

/**
 * The transport the community module uses.
 *
 * Only the SMTP provider talks to it: the log and the Resend providers send
 * the message by themselves, so the transport stays inert instead of opening
 * a connection to a server that is not there.
 */
function createTransport(mailConfig: MailConfig): MailerOptions['transport'] {
  if (mailConfig.provider === 'smtp' && mailConfig.smtp) {
    const { host, port, secure, user, password } = mailConfig.smtp;
    return {
      host,
      port,
      secure,
      // Nodemailer names the password of the user `pass`.
      auth: { user, pass: password },
    };
  }

  return { jsonTransport: true };
}

/**
 * The options of the community module: the transport that sends the
 * messages and the sender they leave from.
 */
export function createMailerOptions(config: ConfigService): MailerOptions {
  const mailConfig = resolveMailConfig(readEnv(config));

  return {
    defaults: { from: mailConfig.from },
    transport: createTransport(mailConfig),
  };
}

/**
 * Builds the mailer the environment asks for, and refuses the configurations
 * that would leak a secret.
 *
 * The `log` provider writes the message to the server log instead of
 * sending it, and the message of a password reset or of the credentials of
 * the team carries the link that gives access to the account. In production
 * that means the token ends up in the log of the server, so the application
 * refuses to start with that provider instead of pretending that the mail
 * was sent.
 *
 * The rules live in the configuration layer (`resolveMailConfig`), so the
 * application stops at startup with the same message no matter which of the
 * two paths reaches the configuration.
 */
export function createMailer(
  config: ConfigService,
  mailerService?: SmtpTransport,
): Mailer {
  const mailConfig = resolveMailConfig(readEnv(config));

  switch (mailConfig.provider) {
    case 'smtp': {
      if (!mailerService) {
        throw new Error(
          'The SMTP mailer needs the mailer service of @nestjs-modules/mailer.',
        );
      }
      return new SmtpMailer(mailerService);
    }
    case 'resend': {
      // The key was already required by the configuration layer.
      const apiKey = (config.get<string>('RESEND_API_KEY') ?? '').trim();
      return new ResendMailer(apiKey, mailConfig.from);
    }
    default:
      return new LogMailer();
  }
}

@Module({
  imports: [
    ConfigModule,
    MailerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => createMailerOptions(config),
    }),
  ],
  providers: [
    {
      provide: MAILER,
      inject: [ConfigService, MailerService],
      useFactory: (config: ConfigService, mailerService: MailerService) =>
        createMailer(config, mailerService),
    },
  ],
  exports: [MAILER],
})
export class MailModule {}
