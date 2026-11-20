import { Logger } from '@nestjs/common';

/**
 * The mailer used when no provider is configured (development, tests, or a
 * deployment that has not got its key yet).
 *
 * The message is written to the server log instead of being sent, so the
 * reset links and the credentials of the team can be read without a real
 * inbox. It must
 * never be used in production: the links are only as secret as the log.
 */
export class NoopMailer {
  private readonly logger = new Logger(NoopMailer.name);

  async send(to: string, subject: string, text: string): Promise<void> {
    this.logger.log(
      `[mail:none] to=${to} subject="${subject}"\n${text}`,
    );
  }
}
