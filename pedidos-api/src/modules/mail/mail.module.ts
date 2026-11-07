import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MAILER } from './mailer';
import { NoopMailer } from './noop.mailer';
import { ResendMailer } from './resend.mailer';

@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: MAILER,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const provider = (config.get<string>('MAILER_PROVIDER') ?? 'none').toLowerCase();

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
      },
    },
  ],
  exports: [MAILER],
})
export class MailModule {}
