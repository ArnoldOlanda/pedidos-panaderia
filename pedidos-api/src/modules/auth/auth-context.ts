import type { User, UserRole } from '../users/user.entity';

export interface AuthPermissions {
  /** Invite staff and manage the team of the business. */
  canManageStaff: boolean;
  /** Ingredients and recipes: the base catalog of the business. */
  canManageCatalog: boolean;
  /** Publish products to the public catalog. */
  canPublishProducts: boolean;
  /** Manage the orders of the business. */
  canManageOrders: boolean;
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
    canManageCatalog: isOwner,
    canPublishProducts: isStaff,
    canManageOrders: isStaff,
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
  user: {
    id: string;
    name: string;
    email: string | null;
    role: UserRole;
    businessId: string;
  };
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
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      businessId: user.businessId,
    },
    business: {
      id: user.business?.id ?? user.businessId,
      name: user.business?.name ?? '',
      slug: user.business?.slug ?? '',
    },
    permissions: permissionsForRole(user.role),
  };
}
