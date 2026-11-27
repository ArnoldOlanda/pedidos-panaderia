/**
 * The configuration of the transactional mail.
 *
 * The rules live here, in one pure function, and not in the module that
 * sends the messages: the environment decides how the mail leaves the
 * application, and a wrong decision (an unknown provider, a missing key, the
 * log provider in production) has to stop the application at startup with a
 * message that names the variable to fix.
 */

/** The providers the application knows, in canonical form. */
export const MAIL_PROVIDERS = ['log', 'smtp', 'resend'] as const;

export type MailProvider = (typeof MAIL_PROVIDERS)[number];

/**
 * The name the log provider had before: it wrote the message to the server
 * log instead of sending it. It is still accepted, so the environments that
 * carry it keep working.
 */
export const LEGACY_LOG_PROVIDER = 'none';

/** Every value the environment may carry, the legacy name included. */
export const MAILER_PROVIDER_VALUES = [
  ...MAIL_PROVIDERS,
  LEGACY_LOG_PROVIDER,
] as const;

export type MailerProvider = (typeof MAILER_PROVIDER_VALUES)[number];

/** The sender used when the environment does not name one. */
export const DEFAULT_MAIL_FROM = 'Pedidos <noreply@example.com>';

/** The environment the mail configuration is read from. */
export interface MailEnvInput {
  MAILER_PROVIDER?: string | null;
  NODE_ENV?: string | null;
  MAIL_FROM?: string | null;
  SMTP_URL?: string | null;
  RESEND_API_KEY?: string | null;
}

/** An SMTP server the messages are handed to. */
export interface SmtpMailConfig {
  host: string;
  port: number;
  /** True when the connection starts with TLS already on (smtps). */
  secure: boolean;
  user: string;
  password: string;
}

/** The mail configuration of the application. */
export interface MailConfig {
  provider: MailProvider;
  /** The default sender of the messages. */
  from: string;
  /** The SMTP server, when the provider is `smtp`. */
  smtp: SmtpMailConfig | null;
}

/**
 * The configuration of the mail is not usable.
 *
 * It carries every problem at once, so a misconfigured deployment is fixed
 * in one go and not one variable per deploy.
 */
export class MailConfigError extends Error {
  constructor(public readonly issues: string[]) {
    super(
      `Invalid mail configuration:\n  - ${issues.join('\n  - ')}`,
    );
    this.name = 'MailConfigError';
  }
}

function isProduction(env: MailEnvInput): boolean {
  return (env.NODE_ENV ?? '').trim() === 'production';
}

/**
 * The provider the environment asks for, or null when it asks for one that
 * does not exist.
 */
function readProvider(
  raw: string,
): MailProvider | null | 'unknown' {
  const value = raw.trim().toLowerCase();
  if (!value) return 'log';
  if (value === LEGACY_LOG_PROVIDER) return 'log';
  if ((MAIL_PROVIDERS as readonly string[]).includes(value)) {
    return value as MailProvider;
  }
  return 'unknown';
}

/**
 * Reads the SMTP server out of a URL of the shape
 * `smtp://user:password@host:port` (or `smtps://`, which starts with the
 * TLS already on).
 *
 * The URL is one variable instead of four, and it is the same shape the
 * documentation of Nest uses.
 */
export function parseSmtpUrl(url: string): SmtpMailConfig {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    throw new Error(
      'SMTP_URL is not a valid URL. Use smtp://user:password@host:port ' +
        '(or smtps:// for an implicit TLS).',
    );
  }

  const scheme = parsed.protocol.replace(/:$/, '').toLowerCase();
  if (scheme !== 'smtp' && scheme !== 'smtps') {
    throw new Error(
      `SMTP_URL must use the smtp:// or the smtps:// scheme (got "${scheme}://").`,
    );
  }

  if (!parsed.hostname) {
    throw new Error('SMTP_URL must name the host of the SMTP server.');
  }

  const user = decode(parsed.username);
  const password = decode(parsed.password);
  if (!user || !password) {
    throw new Error(
      'SMTP_URL must carry the user and the password of the SMTP server.',
    );
  }

  const secure = scheme === 'smtps';
  const port = parsed.port
    ? Number(parsed.port)
    : secure
      ? 465
      : 587;

  return { host: parsed.hostname, port, secure, user, password };
}

/** Decodes a part of a URL, leaving it as it is when it is not encoded. */
function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * The mail configuration of the environment.
 *
 * It throws a `MailConfigError` with every problem it found, so the
 * application stops at startup instead of sending the first password reset
 * to nowhere.
 */
export function resolveMailConfig(env: MailEnvInput): MailConfig {
  const issues: string[] = [];
  const production = isProduction(env);

  const provider = readProvider(env.MAILER_PROVIDER ?? '');

  if (provider === 'unknown') {
    issues.push(
      `MAILER_PROVIDER "${(env.MAILER_PROVIDER ?? '').trim()}" is not a known ` +
        `provider. Use one of: ${MAIL_PROVIDERS.join(', ')}.`,
    );
  }

  if (provider === 'log' && production) {
    issues.push(
      'MAILER_PROVIDER="log" is not allowed in production: the password ' +
        'reset and the credentials of the team would be written to the ' +
        'server log. Set MAILER_PROVIDER=resend with RESEND_API_KEY and ' +
        'MAIL_FROM, or MAILER_PROVIDER=smtp with SMTP_URL.',
    );
  }

  let smtp: SmtpMailConfig | null = null;
  if (provider === 'smtp') {
    const url = (env.SMTP_URL ?? '').trim();
    if (!url) {
      issues.push(
        'SMTP_URL is required when MAILER_PROVIDER is "smtp" ' +
          '(smtp://user:password@host:port).',
      );
    } else {
      try {
        smtp = parseSmtpUrl(url);
      } catch (err) {
        issues.push((err as Error).message);
      }
    }
  }

  if (provider === 'resend' && !(env.RESEND_API_KEY ?? '').trim()) {
    issues.push(
      'RESEND_API_KEY is required when MAILER_PROVIDER is "resend".',
    );
  }

  if (issues.length > 0) {
    throw new MailConfigError(issues);
  }

  return {
    provider: provider as MailProvider,
    from: (env.MAIL_FROM ?? '').trim() || DEFAULT_MAIL_FROM,
    smtp,
  };
}
