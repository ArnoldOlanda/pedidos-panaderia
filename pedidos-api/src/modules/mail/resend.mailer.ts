/**
 * The minimal shape of `fetch` this module needs.
 *
 * Node 18 and later ship a global `fetch`, but the `@types/node` version in
 * this repository does not declare it yet, so the call is typed locally
 * instead of pulling in another dependency.
 */
type FetchResponse = { ok: boolean; status: number };
type FetchLike = (
  url: string,
  init: {
    method: string;
    headers: Record<string, string>;
    body: string;
  },
) => Promise<FetchResponse>;

const RESEND_ENDPOINT = 'https://api.resend.com/emails';

/**
 * Transactional mail through the Resend HTTP API.
 *
 * The API key only ever lives in the server environment: it is read from
 * the configuration at boot and never travels to the browser.
 */
export class ResendMailer {
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
  ) {}

  async send(to: string, subject: string, text: string): Promise<void> {
    const request = (globalThis as { fetch?: FetchLike }).fetch;
    if (!request) {
      throw new Error(
        'Global fetch is not available: Node 18 or later is required to send mail',
      );
    }

    const response = await request(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: this.from,
        to: [to],
        subject,
        text,
      }),
    });

    if (!response.ok) {
      throw new Error(
        `Resend rejected the message with status ${response.status}`,
      );
    }
  }
}
