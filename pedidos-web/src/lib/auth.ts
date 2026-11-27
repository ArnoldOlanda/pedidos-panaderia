import { api, toApiError } from './api';
import type { AuthContext, AuthUser, AuthUserRole } from '../store/auth';

/**
 * The reason the person reads on the entrance when the session is gone.
 *
 * The layouts send the person to the entrance with this text in the state
 * of the navigation, so the message is the same in every door.
 */
export const SESSION_EXPIRED_MESSAGE =
  'Esta sesión ya no está activa. Ingresa de nuevo';

/**
 * What the shop says when the session of a buyer just closed.
 *
 * The buyer is not thrown out of the shop: they can keep browsing, and they
 * sign in again when they want to order.
 */
export const SESSION_CLOSED_MESSAGE =
  'Tu sesión se cerró. Puedes seguir mirando la tienda; para hacer pedidos, entra de nuevo.';

/**
 * Where a person lands when the session is gone.
 *
 * A buyer goes back to the **public web**: the shop is open without a
 * session, and the buyer can sign in again when they want to order. The team
 * of the business goes to the **door**: the panel is useless without a
 * session. Somebody who never had a session goes to the door as well.
 *
 * `expired` is a session that died on its own; `closed` is a session the
 * person closed with the «Salir» button, which already said it.
 */
export function sessionEndedDestination(
  role: AuthUserRole | null,
  reason: 'expired' | 'closed' = 'expired',
): {
  to: string;
  state: Record<string, unknown> | null;
} {
  if (role === 'BUYER') {
    return {
      to: '/catalog',
      // The shop tells the buyer once that the session closed. On an
      // explicit logout the button already said it.
      state: reason === 'expired' ? { sessionClosed: true } : null,
    };
  }
  if (role === null) {
    // Nobody was signed in: there is no session to have ended.
    return { to: '/login', state: null };
  }
  return {
    to: '/login',
    state: reason === 'expired' ? { message: SESSION_EXPIRED_MESSAGE } : null,
  };
}

/**
 * What the login endpoint answers.
 *
 * The session is open, or the account has a second factor and the client has
 * to confirm the code of the authenticator app: in that case no cookie was
 * set yet and the challenge token travels to the verify endpoint.
 */
export interface LoginResult {
  mfaRequired: boolean;
  challengeToken: string | null;
}

/**
 * Starts a session.
 *
 * The session lives in a httpOnly cookie that the server sets: the client
 * never reads it, it only asks the server for the context afterwards.
 *
 * When the account has the second factor active, there is no session yet:
 * the answer carries the challenge token for the second step.
 */
export async function loginRequest(
  email: string,
  password: string,
): Promise<LoginResult> {
  const { data } = await api.post<{
    mfaRequired?: boolean;
    challengeToken?: string;
  }>('/auth/login', { email, password });
  return {
    mfaRequired: Boolean(data.mfaRequired),
    challengeToken: data.challengeToken ?? null,
  };
}

/**
 * The second step of the login: the code of the authenticator app opens the
 * session. The challenge token is single use and short lived.
 */
export async function verifyTwoFactorRequest(
  challengeToken: string,
  code: string,
): Promise<void> {
  await api.post('/auth/2fa/verify', { challengeToken, code });
}

/**
 * The enrollment of the authenticator app: the secret and the `otpauth://`
 * URI that the QR encodes.
 *
 * The secret comes back only once: after the enrollment the server keeps an
 * encrypted copy and never shows it again.
 */
export interface TwoFactorSetup {
  secret: string;
  otpauthUri: string;
}

/** Whether the account has the second factor active. */
export async function twoFactorStatusRequest(): Promise<boolean> {
  const { data } = await api.get<{ enabled: boolean }>('/auth/2fa');
  return data.enabled;
}

/** Starts the enrollment of the authenticator app. */
export async function setupTwoFactorRequest(): Promise<TwoFactorSetup> {
  const { data } = await api.post<TwoFactorSetup>('/auth/2fa/setup');
  return data;
}

/**
 * Confirms the enrollment: the code of the app has to match.
 *
 * The password comes along on purpose: with only an open session, whoever
 * hijacks it could set up their own secret and leave a second factor the
 * owner of the account can never use.
 */
export async function enableTwoFactorRequest(
  code: string,
  password: string,
): Promise<void> {
  await api.post('/auth/2fa/enable', { code, password });
}

/** Turns the second factor off. The password is required. */
export async function disableTwoFactorRequest(password: string): Promise<void> {
  await api.post('/auth/2fa/disable', { password });
}

/**
 * The data a buyer gives when they create their own account.
 *
 * The buyer registers on their own: name, email, password, phone and
 * address are enough to open the session.
 */
export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  phone: string;
  address: string;
}

/** The answer of the registration: the account that was just created. */
export interface RegisterResult {
  user: AuthUser;
}

/**
 * Creates the buyer account and opens the session.
 *
 * The server answers 201 and sets the session cookie, so the client only has
 * to ask for the context afterwards. A 409 means the email is already
 * registered.
 */
export async function registerRequest(input: RegisterInput): Promise<RegisterResult> {
  const { data } = await api.post<{ user: AuthUser }>('/auth/register', input);
  return { user: data.user };
}

/**
 * Confirms the email of the signed-in account with the token of the link.
 *
 * The session is required on purpose: the token alone cannot verify the
 * account of somebody else.
 */
export async function verifyEmailRequest(token: string): Promise<void> {
  await api.post('/auth/verify-email', { token });
}

/**
 * Asks for the confirmation email to be sent again.
 *
 * The server answers 202 with the message to show, so the copy lives in one
 * place.
 */
export async function resendVerificationRequest(): Promise<string> {
  const { data } = await api.post<{ message: string }>('/auth/resend-verification');
  return data.message;
}

/** The context of the current session: user, business and permissions. */
export async function meRequest(): Promise<AuthContext> {
  const { data } = await api.get<AuthContext>('/auth/me');
  return data;
}

/** Ends the current session on the server. */
export async function logoutRequest(): Promise<void> {
  await api.post('/auth/logout');
}

/** Ends every session of the user, on every device. */
export async function logoutAllRequest(): Promise<void> {
  await api.post('/auth/logout-all');
}

/**
 * Changes the password of the account that is signed in.
 *
 * The current password is not asked for: the person is already inside, and
 * the password they are replacing is usually the one they want to get rid
 * of. The sessions that were opened with the old password end; the one
 * that is making the change stays alive.
 */
export async function changeOwnPasswordRequest(newPassword: string): Promise<void> {
  await api.patch('/auth/password', { newPassword });
}

/**
 * Asks for the link to set a new password. The answer is always the same,
 * whether or not the account exists.
 */
export async function forgotPasswordRequest(email: string): Promise<string> {
  const { data } = await api.post<{ message: string }>('/auth/forgot-password', {
    email,
  });
  return data.message;
}

/** Sets a new password with the token of the reset link. */
export async function resetPasswordRequest(token: string, password: string): Promise<void> {
  await api.post('/auth/reset-password', { token, password });
}

export { toApiError };
