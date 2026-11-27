import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsPort,
  IsString,
  IsUrl,
  MinLength,
} from 'class-validator';
import { MAILER_PROVIDER_VALUES, type MailerProvider } from './mail.config';

/**
 * The transactional mail providers the application accepts.
 *
 * `log` writes the message to the server log instead of sending it. It
 * exists for development and for the test suite, and it is refused in
 * production (see `resolveMailConfig`): the password reset links and the
 * invitations are as secret as the log that holds them. `none` is the name
 * `log` had before, and it is still accepted.
 */
export const MAILER_PROVIDERS = MAILER_PROVIDER_VALUES;

export type { MailerProvider };

/**
 * Runtime env schema validated via class-validator. The fields below are
 * populated by `plainToInstance` from the captured env snapshot — see
 * `validate-env.ts`. Plain field declarations (not constructor params) keep
 * the instance shape predictable for the transformer.
 */
export class EnvSchema {
  // Database connection, in two supported shapes:
  //
  //   - DATABASE_URL: what Railway injects from its Postgres plugin.
  //   - DB_HOST/DB_PORT/DB_DATABASE/DB_USERNAME/DB_PASSWORD: the local WSL
  //     Postgres, unchanged so existing .env files keep working.
  //
  // All of them are optional at the decorator level because "exactly one
  // complete group" is a cross-field rule that class-validator cannot
  // express; resolveDatabaseConfig in database-url.ts enforces it and reports
  // every missing field at once. DB_PORT keeps its 1..65535 range check via
  // @IsPort, and is a string because ConfigService returns env values as
  // strings. The driver is fixed to PostgreSQL in app.module.ts /
  // data-source.ts / seed.ts, so there is no DB_CONNECTION switch.
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  DATABASE_URL?: string;

  @IsOptional()
  @IsString()
  DB_HOST?: string;

  @IsOptional()
  @IsPort()
  DB_PORT?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  DB_DATABASE?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  DB_USERNAME?: string;

  // Allowed to be empty: trust-auth setups have no password.
  @IsOptional()
  @IsString()
  DB_PASSWORD?: string;

  // Forces TLS on regardless of what the URL's sslmode says. Only needed when
  // a provider injects a bare DATABASE_URL without that query parameter.
  @IsOptional()
  @IsString()
  DB_SSL?: string;

  @IsString()
  @MinLength(16)
  JWT_SECRET!: string;

  @IsString()
  @IsNotEmpty()
  VAPID_SUBJECT!: string;

  @IsString()
  @MinLength(20)
  VAPID_PUBLIC_KEY!: string;

  @IsString()
  @MinLength(20)
  VAPID_PRIVATE_KEY!: string;

  // require_tld: false so localhost (dev) and bare-host URLs pass without
  // a dot in the host. require_protocol: true rejects bare origins.
  @IsUrl({ require_protocol: true, require_tld: false })
  WEB_ORIGIN!: string;

  @IsOptional()
  @IsString()
  NODE_ENV?: string;

  @IsOptional()
  @IsString()
  PORT?: string;

  @IsOptional()
  @IsString()
  JWT_EXPIRES_IN?: string;

  // Transactional mail. `log` writes the message to the server log instead
  // of sending it, which is what development and the test suite use. The
  // value is validated as an enum so a typo cannot silently select the
  // logger in production.
  @IsOptional()
  @IsIn(MAILER_PROVIDERS, {
    message: `MAILER_PROVIDER debe ser uno de: ${MAILER_PROVIDERS.join(', ')}`,
  })
  MAILER_PROVIDER?: MailerProvider;

  @IsOptional()
  @IsString()
  RESEND_API_KEY?: string;

  @IsOptional()
  @IsString()
  MAIL_FROM?: string;

  // The SMTP server the messages are handed to, when MAILER_PROVIDER is
  // "smtp". The URL carries the host, the port, the user and the password:
  // smtp://user:password@host:port
  @IsOptional()
  @IsString()
  SMTP_URL?: string;

  // Rate limiting. The global limit applies to every route; the auth limit
  // is much stricter and only applies to the credential endpoints. The TTL
  // is in milliseconds, which is why the name says so.
  @IsOptional()
  @IsString()
  RATE_LIMIT_MAX?: string;

  @IsOptional()
  @IsString()
  RATE_LIMIT_TTL_MS?: string;

  @IsOptional()
  @IsString()
  AUTH_RATE_LIMIT_MAX?: string;

  @IsOptional()
  @IsString()
  AUTH_RATE_LIMIT_TTL_MS?: string;

  // Lifetimes, in seconds.
  @IsOptional()
  @IsString()
  SESSION_TTL_SECONDS?: string;

  @IsOptional()
  @IsString()
  PASSWORD_RESET_TTL_SECONDS?: string;

  // The key that encrypts the secrets of the second factor: 32 bytes in
  // base64. Optional at boot, so a deployment without it keeps running for
  // the accounts that do not use the second factor, but mandatory to
  // activate it: without the key the activation fails with a clear message.
  @IsOptional()
  @IsString()
  TWO_FACTOR_ENCRYPTION_KEY?: string;

  // The first account of the business: the owner. The seed creates it from
  // these values; without them it creates nobody and says so.
  @IsOptional()
  @IsString()
  OWNER_EMAIL?: string;

  @IsOptional()
  @IsString()
  OWNER_PASSWORD?: string;
}
