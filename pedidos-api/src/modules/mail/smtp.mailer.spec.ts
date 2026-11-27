import { SmtpMailer, type SmtpMessage } from './smtp.mailer';

describe('SmtpMailer', () => {
  it('hands the message to the community mailer', async () => {
    // The community mailer is the only thing that talks to the SMTP server:
    // the adapter does not open a connection of its own.
    const sendMail = jest.fn(async (message: SmtpMessage) => ({
      messageId: message.subject,
    }));
    const mailer = new SmtpMailer({ sendMail });

    await mailer.send(
      'ana@example.com',
      'Restablecer contraseña',
      'https://pedidos.example.com/reset-password?token=abc',
    );

    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail).toHaveBeenCalledWith({
      to: 'ana@example.com',
      subject: 'Restablecer contraseña',
      text: 'https://pedidos.example.com/reset-password?token=abc',
    });
  });

  it('does not send the sender with the message', async () => {
    // The sender comes from the defaults of the community module, so every
    // message uses the same one without the adapter repeating it.
    const sendMail = jest.fn(async (message: SmtpMessage) => ({
      messageId: message.subject,
    }));
    const mailer = new SmtpMailer({ sendMail });

    await mailer.send('ana@example.com', 'Hola', 'enlace');

    const message = sendMail.mock.calls[0][0];
    expect(message).not.toHaveProperty('from');
  });

  it('lets the failure of the server reach the caller', async () => {
    // A rejected message must not look like a sent one: the reset flow
    // shows the error instead of pretending the mail left.
    const sendMail = jest.fn(async () => {
      throw new Error('535 authentication failed');
    });
    const mailer = new SmtpMailer({ sendMail });

    await expect(
      mailer.send('ana@example.com', 'Hola', 'enlace'),
    ).rejects.toThrow(/authentication failed/);
  });
});
