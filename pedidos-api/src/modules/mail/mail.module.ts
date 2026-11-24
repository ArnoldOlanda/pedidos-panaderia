import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MAILER_PROVIDERS, type MailerProvider } from '../../config/env.schema';
import { MAILER, type Mailer } from './mailer';
import { NoopMailer } from './noop.mailer';
import { ResendMailer } from './resend.mailer';

/**
 * Builds the mailer the environment asks for, and refuses the configurations
 * that would leak a secret.
 *
 * The `none` provider writes the message to the server log instead of
 * sending it, and the message of a password reset or of the credentials of
 * the team carries
 * the link that gives access to the account. In production that means the
 * token ends up in the log of the server, so the application refuses to
 * start with that provider instead of pretending that the mail was sent.
 */
export function createMailer(config: ConfigService): Mailer {
  const provider = (
    config.get<string>('MAILER_PROVIDER') ?? 'none'
  ).toLowerCase();
  const isProd = config.get<string>('NODE_ENV') === 'production';

  if (!MAILER_PROVIDERS.includes(provider as MailerProvider)) {
    throw new Error(
      `MAILER_PROVIDER "${provider}" is not a known provider. Use one of: ${MAILER_PROVIDERS.join(', ')}`,
    );
  }

  if (isProd && provider === 'none') {
    throw new Error(
      'MAILER_PROVIDER="none" is not allowed in production: the password reset ' +
        'and the credentials of the team would be written to the server log. Set ' +
        'MAILER_PROVIDER=resend with RESEND_API_KEY and MAIL_FROM.',
    );
  }

  if (provider === 'resend') {
    const apiKey = config.get<string>('RESEND_API_KEY');
    if (!apiKey) {
      throw new Error(
        'RESEND_API_KEY is required when MAILER_PROVIDER is "resend"',
      );
    }
    const from =
      config.get<string>('MAIL_FROM') ?? 'Pedidos <noreply@example.com>';
    return new ResendMailer(apiKey, from);
  }

  return new NoopMailer();
}

@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: MAILER,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => createMailer(config),
    },
  ],
  exports: [MAILER],
})
export class MailModule {}
