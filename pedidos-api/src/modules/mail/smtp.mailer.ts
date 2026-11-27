import type { Mailer } from './mailer';

/** The message the SMTP adapter hands to the community mailer. */
export interface SmtpMessage {
  to: string;
  subject: string;
  text: string;
}

/**
 * The shape of the community mailer (`@nestjs-modules/mailer`) that this
 * adapter needs.
 *
 * The adapter takes the shape instead of the class, so a unit test can hand
 * it a fake and the real `MailerService` fits without a cast.
 */
export interface SmtpTransport {
  sendMail(message: SmtpMessage): Promise<unknown>;
}

/**
 * Transactional mail through an SMTP server (the Mailtrap sandbox, or any
 * other relay).
 *
 * The community module owns the transport and the connection: this adapter
 * only hands it the message. The sender is not sent with the message, it
 * comes from the defaults of the module, so every message leaves from the
 * same address.
 */
export class SmtpMailer implements Mailer {
  constructor(private readonly mailerService: SmtpTransport) {}

  async send(to: string, subject: string, text: string): Promise<void> {
    await this.mailerService.sendMail({ to, subject, text });
  }
}
