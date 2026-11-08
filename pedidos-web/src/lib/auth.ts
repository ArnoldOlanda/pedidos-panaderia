import { api, toApiError } from './api';
import type { AuthContext, AuthUserRole } from '../store/auth';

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
 * Starts a session.
 *
 * The session lives in a httpOnly cookie that the server sets: the client
 * never reads it, it only asks the server for the context afterwards.
 */
export async function loginRequest(email: string, password: string): Promise<void> {
  await api.post('/auth/login', { email, password });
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
