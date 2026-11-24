import { api } from './api';

/**
 * The roles the owner can give to a member of the team. `BUYER` does not
 * join the team: the buyers register themselves in the shop.
 */
export type StaffRole = 'OWNER' | 'EMPLOYEE';

/**
 * A member of the team of the business, as the panel shows it.
 *
 * The password is not part of it: the server keeps only its hash and hands
 * the plain one over once, when the account is created or when new
 * credentials are sent.
 */
export interface UserView {
  id: string;
  name: string;
  email: string | null;
  role: StaffRole;
  phone: string | null;
  address: string | null;
  /** An inactive account cannot sign in. */
  isActive: boolean;
  emailVerified: boolean;
  /** The last time the account opened a session, or `null` if it never did. */
  lastLoginAt: string | null;
  createdAt: string;
}

/** What the creation of a member of the team needs. */
export interface CreateUserInput {
  name: string;
  email: string;
  role: StaffRole;
  phone?: string;
  address?: string;
  /**
   * The password, when the owner writes it. Without it the server generates
   * one with the policy of the application.
   */
  password?: string;
  /**
   * Whether the credentials travel by mail. It is on by default: the mail
   * and the screen are the two ways to deliver them.
   */
  sendEmail?: boolean;
}

/**
 * The answer of the creation: the account and the password.
 *
 * The password comes back only here: it is the only moment it can be
 * copied or handed over.
 */
export interface CreatedUser {
  user: UserView;
  password: string;
}

/** What the edit of a member of the team can change. */
export interface UpdateUserInput {
  name?: string;
  role?: StaffRole;
  /** `null` takes the phone away. */
  phone?: string | null;
  /** `null` takes the address away. */
  address?: string | null;
  isActive?: boolean;
}

/**
 * The users of the business, for the panel of the owner.
 */
export async function listUsers(): Promise<UserView[]> {
  const { data } = await api.get<UserView[]>('/users');
  return data;
}

/**
 * Creates the account of a member of the team.
 *
 * The password comes back in the answer, once: with it the owner can hand
 * over the credentials, and the mail does the same when it is asked for.
 */
export async function createUser(input: CreateUserInput): Promise<CreatedUser> {
  const { data } = await api.post<CreatedUser>('/users', input);
  return data;
}

/**
 * Changes a member of the team. The password does not move here: sending
 * new credentials is its own call.
 */
export async function updateUser(
  id: string,
  input: UpdateUserInput,
): Promise<UserView> {
  const { data } = await api.patch<UserView>(`/users/${id}`, input);
  return data;
}

/**
 * Sends new credentials to a member of the team.
 *
 * The server generates a new password and mails it. The answer carries the
 * password too, so the owner can hand it over in person.
 */
export async function sendCredentials(id: string): Promise<{ password: string }> {
  const { data } = await api.post<{ password: string }>(
    `/users/${id}/send-credentials`,
  );
  return data;
}

/**
 * Sets the password of a member of the team.
 *
 * The owner writes it, or leaves it empty and the server generates one.
 * The answer carries the password: it is the only moment in which it can
 * be read, because only its hash is stored.
 */
export async function setUserPassword(
  id: string,
  input: { password?: string; sendEmail?: boolean },
): Promise<{ password: string }> {
  const { data } = await api.patch<{ password: string }>(
    `/users/${id}/password`,
    input,
  );
  return data;
}

// The characters of a generated password. The ones that are easy to confuse
// with each other are left out (0 and O, 1 and l and I), so the password can
// be read out loud without mistakes.
const UPPERCASE = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWERCASE = 'abcdefghijkmnopqrstuvwxyz';
const DIGITS = '23456789';
const SYMBOLS = '!@#$%^&*?-_=+';

/** The length of a generated password, the one the policy of the tracker uses. */
export const GENERATED_PASSWORD_LENGTH = 16;

/**
 * A random index below `max`, without the bias of the modulo.
 *
 * The bytes that do not fit in a whole multiple of `max` are discarded, so
 * every character of the set has the same probability of being picked.
 */
function randomIndex(max: number): number {
  const limit = Math.floor(256 / max) * max;
  const buffer = new Uint8Array(1);
  let value = 0;
  do {
    crypto.getRandomValues(buffer);
    value = buffer[0];
  } while (value >= limit);
  return value % max;
}

/** A random character of a set. */
function randomChar(set: string): string {
  return set[randomIndex(set.length)];
}

/** Mixes the characters, so the classes do not always come in the same order. */
function shuffle(chars: string[]): string[] {
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomIndex(i + 1);
    const current = chars[i];
    chars[i] = chars[j];
    chars[j] = current;
  }
  return chars;
}

/**
 * A proposed password, made in the browser.
 *
 * It is only a proposal: the owner can accept it, change it or leave the
 * field empty and let the server generate one. It follows the policy of the
 * tracker: 16 characters, with an uppercase letter, a lowercase letter, a
 * digit and a symbol, and without the characters that are easy to confuse.
 */
export function generatePassword(): string {
  const all = UPPERCASE + LOWERCASE + DIGITS + SYMBOLS;
  const chars = [
    randomChar(UPPERCASE),
    randomChar(LOWERCASE),
    randomChar(DIGITS),
    randomChar(SYMBOLS),
  ];
  while (chars.length < GENERATED_PASSWORD_LENGTH) {
    chars.push(randomChar(all));
  }
  return shuffle(chars).join('');
}
