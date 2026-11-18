import { api, toApiError } from './api';
import type { AuthContext, AuthUser, AuthUserRole } from '../store/auth';

/**
 * A session as the "mis sesiones" screen shows it: enough to recognize a
 * device, without anything that could be used against the account.
 */
export interface SessionSummary {
  id: string;
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string;
  ip: string | null;
  userAgent: string | null;
  /** Whether this is the session of the request that is reading the list. */
  current: boolean;
}

/** The roles an owner can invite. `BUYER` does not join the team. */
export type InvitableRole = Extract<AuthUserRole, 'OWNER' | 'EMPLOYEE'>;

/**
 * An invitation as the API returns it: the token is never part of it, the
 * invited person receives the link by mail.
 */
export interface Invitation {
  id: string;
  businessId: string;
  email: string;
  role: InvitableRole;
  invitedById: string;
  createdAt: string;
  expiresAt: string;
  acceptedAt: string | null;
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
 * The buyer registers without an invitation: name, email, password, phone
 * and address are enough to open the session.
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

/** The owner invites somebody to the business. */
export async function createInvitationRequest(
  email: string,
  role: InvitableRole,
): Promise<Invitation> {
  const { data } = await api.post<{ invitation: Invitation }>('/auth/invitations', {
    email,
    role,
  });
  return data.invitation;
}

/** The invited person sets their password and joins the business. */
export async function acceptInvitationRequest(
  token: string,
  password: string,
  name: string,
): Promise<void> {
  await api.post('/auth/invitations/accept', { token, password, name });
}

/** The sessions of the user that are still alive. */
export async function listSessionsRequest(): Promise<SessionSummary[]> {
  const { data } = await api.get<SessionSummary[]>('/auth/sessions');
  return data;
}

/** Revokes one of the sessions of the user. */
export async function revokeSessionRequest(id: string): Promise<void> {
  await api.delete(`/auth/sessions/${id}`);
}

export { toApiError };
