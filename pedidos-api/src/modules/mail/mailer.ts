/**
 * The transactional mail port.
 *
 * The rest of the code depends on this interface and not on a provider, so
 * the reset and the credentials of the team can be exercised without any
 * credentials
 * (see `NoopMailer`) and a second provider can be added later without
 * touching the auth flows.
 */
export const MAILER = 'MAILER';

export interface Mailer {
  send(to: string, subject: string, text: string): Promise<void>;
}
