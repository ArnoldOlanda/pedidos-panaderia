import { hashPassword } from '../../modules/auth/password-hash';

/**
 * The environment the owner of the business comes from.
 *
 * Both values are optional: without them there is no account to log in
 * with, and the seed says so instead of inventing a credential.
 */
export interface OwnerEnv {
  OWNER_EMAIL?: string | null;
  OWNER_PASSWORD?: string | null;
}

/** The fields the owner row is created with. */
export interface NewOwner {
  name: string;
  email: string;
  passwordHash: string;
  role: 'OWNER';
  businessId: string;
  tokenVersion: number;
  isActive: boolean;
}

/** The part of the owner row the bootstrap cares about. */
export interface OwnerRow {
  id: string;
  email: string | null;
  name: string;
  role: string;
  businessId: string;
  isActive: boolean;
  passwordHash?: string | null;
}

/**
 * The storage the bootstrap needs. It is a small interface of its own so the
 * bootstrap can be tested without a database, and so the seed can decide how
 * the lookup is done (the unique index of the email is on `lower(email)`).
 */
export interface OwnerStore {
  /** The user of the business with that email, whatever its case. */
  findByEmail(businessId: string, email: string): Promise<OwnerRow | null>;
  create(data: NewOwner): OwnerRow;
  save(row: OwnerRow): Promise<OwnerRow>;
}

export type OwnerBootstrapStatus =
  | 'created'
  | 'existing'
  | 'conflict'
  | 'skipped';

export interface OwnerBootstrapResult {
  status: OwnerBootstrapStatus;
  email: string | null;
  userId: string | null;
  /** Why nothing was created, when nothing was created. */
  reason?: string;
}

/**
 * The name the owner account is created with.
 *
 * The environment does not decide it: the name is a thing the owner can
 * change later from the panel, so the seed only needs a name that is not
 * empty.
 */
const DEFAULT_OWNER_NAME = 'Dueño';

/**
 * Creates the first account of the business: the owner.
 *
 * There is no other way in: the staff joins by invitation, and the legacy
 * course accounts are deactivated. So this is the only door, and it is
 * idempotent: the deploy runs the seed on every release, and it must not
 * touch an owner that already exists.
 *
 * The password is hashed with argon2id, exactly the way the login verifies
 * it, and it is never written in clear.
 */
export async function bootstrapOwner(
  store: OwnerStore,
  businessId: string,
  env: OwnerEnv,
): Promise<OwnerBootstrapResult> {
  const email = (env.OWNER_EMAIL ?? '').trim().toLowerCase();
  const password = env.OWNER_PASSWORD ?? '';

  const missing: string[] = [];
  if (!email) missing.push('OWNER_EMAIL');
  if (!password) missing.push('OWNER_PASSWORD');

  if (missing.length > 0) {
    return {
      status: 'skipped',
      email: email || null,
      userId: null,
      reason: `${missing.join(' and ')} not set`,
    };
  }

  const existing = await store.findByEmail(businessId, email);
  if (existing) {
    if (existing.role !== 'OWNER') {
      // The email belongs to an account that is not the owner. The seed
      // does not promote it on its own and does not fail silently either:
      // the business would end up without an owner, and nobody would be
      // able to invite one.
      return {
        status: 'conflict',
        email,
        userId: null,
        reason:
          `the email ${email} belongs to a non-owner account (role: ` +
          `${existing.role}); no owner was created. Use a different ` +
          'OWNER_EMAIL, or change the role of that account to OWNER.',
      };
    }
    // Nothing is updated: the seed runs on every release, and it must not
    // reset the password of an owner that already signed in.
    return { status: 'existing', email, userId: existing.id };
  }

  const passwordHash = await hashPassword(password);
  const created = await store.save(
    store.create({
      name: DEFAULT_OWNER_NAME,
      email,
      passwordHash,
      role: 'OWNER',
      businessId,
      tokenVersion: 1,
      isActive: true,
    }),
  );

  return { status: 'created', email, userId: created.id };
}
