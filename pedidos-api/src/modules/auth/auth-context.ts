import type { User, UserRole } from '../users/user.entity';

export interface AuthPermissions {
  /** Manage the team of the business. */
  canManageStaff: boolean;
  /**
   * The catalog of the business: recipes, ingredients and products.
   *
   * The whole staff writes it: the employees need to put a price to a
   * product and to bring it back to the menu when it comes back. The owner
   * keeps what is exclusively his: the team.
   */
  canManageCatalog: boolean;
  /** Publish products to the public catalog. */
  canPublishProducts: boolean;
  /** Manage the orders of the business. */
  canManageOrders: boolean;
  /**
   * Write on the inventory: the minimum of each ingredient.
   *
   * The team reads the inventory (what is left of each ingredient is part
   * of the daily work), but the minimum is the owner's number: it is what
   * the business buys on purpose.
   */
  canManageInventory: boolean;
}

/**
 * What the role of a user allows.
 *
 * The rules live in one place so the API and the UI cannot drift apart: the
 * UI hides what the API would refuse anyway, but the API is the one that
 * enforces it.
 */
export function permissionsForRole(role: UserRole): AuthPermissions {
  const isOwner = role === 'OWNER';
  const isStaff = role === 'OWNER' || role === 'EMPLOYEE';
  return {
    canManageStaff: isOwner,
    canManageCatalog: isStaff,
    canPublishProducts: isStaff,
    canManageOrders: isStaff,
    canManageInventory: isOwner,
  };
}

/**
 * The fields of a user that travel to the client.
 *
 * The list is explicit on purpose: the row carries the password hash, the
 * legacy DNI, the push subscription, the token version and the activation
 * flag, and none of them is something the client has to see. A new column
 * on the entity does not leak by accident.
 */
export interface PublicUserFields {
  id: string;
  name: string;
  email: string | null;
  role: UserRole;
  businessId: string;
  /**
   * Whether the account confirmed its email.
   *
   * The frontend shows the notice of "confirm your email" with it, and the
   * API refuses the order of an account that did not confirm it.
   */
  emailVerified: boolean;
  /**
   * The contact of the buyer: the defaults of the order form.
   *
   * The order carries its own snapshot of what the buyer typed that day, so
   * a change here never rewrites the history.
   */
  phone: string | null;
  address: string | null;
}

/**
 * The public fields of a user row.
 *
 * Every endpoint that answers with a user goes through this function, so
 * the login and `GET /auth/me` cannot drift apart.
 */
export function publicUserFields(user: User): PublicUserFields {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    businessId: user.businessId,
    emailVerified: Boolean(user.emailVerifiedAt),
    phone: user.phone ?? null,
    address: user.address ?? null,
  };
}

/**
 * The context the frontend needs to render itself: who the user is, which
 * business it belongs to and what it is allowed to do.
 *
 * The shape is explicit on purpose: the user row carries fields that must
 * not travel to the client (the password hash, the legacy DNI), and the
 * permissions are derived, not stored.
 */
export interface AuthContext {
  user: PublicUserFields;
  business: {
    id: string;
    name: string;
    slug: string;
  };
  permissions: AuthPermissions;
}

/**
 * Builds the context of a user row. Only the fields the client needs are
 * copied, so a new column on the entity does not leak by accident.
 */
export function buildAuthContext(user: User): AuthContext {
  return {
    user: publicUserFields(user),
    business: {
      id: user.business?.id ?? user.businessId,
      name: user.business?.name ?? '',
      slug: user.business?.slug ?? '',
    },
    permissions: permissionsForRole(user.role),
  };
}
