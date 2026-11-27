import { create } from 'zustand';

// The three roles of the small-business model. `OWNER` and `EMPLOYEE` are
// staff: they publish products and manage orders. `BUYER` is a customer.
export type AuthUserRole = 'OWNER' | 'EMPLOYEE' | 'BUYER';

/**
 * What the user is allowed to do.
 *
 * The permissions are computed by the server (`GET /auth/me`) and travel with
 * the context. The UI decides with these flags, never with the role: the
 * role is what the server says you are, the permission is what the server
 * lets you do, and only the second one matches what the API will accept.
 */
export interface AuthPermissions {
  /** Invite staff and manage the team of the business. */
  canManageStaff: boolean;
  /**
   * Read and write the catalog of the business: recipes, ingredients and
   * products. It is open to the whole staff: the buyer stays out.
   */
  canManageCatalog: boolean;
  /** Publish products to the public catalog. */
  canPublishProducts: boolean;
  /** Manage the orders of the business. */
  canManageOrders: boolean;
  /**
   * Write on the inventory: the minimum of each ingredient. It belongs to
   * the owner: the team reads the inventory, but the minimum is what the
   * business buys on purpose.
   */
  canManageInventory: boolean;
}

/** The permissions of somebody who is not signed in: nothing. */
export const NO_PERMISSIONS: AuthPermissions = {
  canManageStaff: false,
  canManageCatalog: false,
  canPublishProducts: false,
  canManageOrders: false,
  canManageInventory: false,
};

export type AuthUser = {
  id: string;
  name: string;
  email: string | null;
  role: AuthUserRole;
  /** The buyer does not belong to a business: it has none. */
  businessId: string | null;
  /**
   * Whether the email of the account was confirmed. A buyer without a
   * confirmed email can browse the catalog, but cannot place an order.
   */
  emailVerified: boolean;
  /**
   * The contact of the buyer: the defaults of the order form. The order
   * carries its own snapshot of what the buyer typed that day.
   */
  phone: string | null;
  address: string | null;
};

export type AuthBusiness = {
  id: string;
  name: string;
  slug: string;
};

/**
 * The context of the signed-in user: who it is, which business it belongs
 * to and what it is allowed to do. It is the shape of `GET /auth/me`.
 */
export type AuthContext = {
  user: AuthUser;
  /** The business of the staff. A buyer does not belong to one. */
  business: AuthBusiness | null;
  permissions: AuthPermissions;
};

export type AuthStatus = 'idle' | 'loading' | 'authenticated' | 'unauthenticated';

interface AuthState {
  user: AuthUser | null;
  business: AuthBusiness | null;
  permissions: AuthPermissions | null;
  status: AuthStatus;
  /**
   * True when a request answered 401 while the session was alive: the
   * session is gone and the user has to sign in again.
   */
  expired: boolean;
  /**
   * The role of the session that just ended.
   *
   * It survives the end of the session on purpose: the person who is logged
   * out lands in a different place depending on who they were —a buyer goes
   * back to the shop, the team goes to the door— and that decision needs the
   * role of the session that ended, not the role of nobody.
   */
  expiredRole: AuthUserRole | null;
  /**
   * How the session ended: it fell on its own (`expired`) or the person
   * closed it with the «Salir» button (`closed`).
   *
   * It is read together with the role, because the two decide where the
   * person lands, and that decision has to survive the transition: the
   * guards of the routes and the logout read the same place.
   */
  expiredReason: 'expired' | 'closed' | null;
  setContext: (context: AuthContext) => void;
  setStatus: (status: AuthStatus) => void;
  /**
   * The person closed the session on purpose: the context is dropped, but
   * the role and the reason are kept, because they decide where they land
   * (the buyer goes back to the shop).
   */
  endSession: () => void;
  expireSession: () => void;
  acknowledgeExpiry: () => void;
}

export const useAuth = create<AuthState>((set) => ({
  user: null,
  business: null,
  permissions: null,
  status: 'idle',
  expired: false,
  expiredRole: null,
  expiredReason: null,
  setContext: (context) =>
    set({
      user: context.user,
      business: context.business,
      permissions: context.permissions,
      status: 'authenticated',
      expired: false,
      expiredRole: null,
      expiredReason: null,
    }),
  setStatus: (status) => set({ status }),
  endSession: () =>
    set((state) => ({
      user: null,
      business: null,
      permissions: null,
      status: 'unauthenticated',
      expired: false,
      expiredRole: state.user?.role ?? null,
      expiredReason: 'closed',
    })),
  expireSession: () =>
    set((state) => ({
      user: null,
      business: null,
      permissions: null,
      status: 'unauthenticated',
      expired: true,
      expiredRole: state.user?.role ?? null,
      expiredReason: 'expired',
    })),
  acknowledgeExpiry: () => set({ expired: false }),
}));
