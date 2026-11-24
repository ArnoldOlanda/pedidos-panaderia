import {
  buildAuthContext,
  permissionsForRole,
  publicUserFields,
} from './auth-context';
import type { User } from '../users/user.entity';

/**
 * The permissions are the contract between the API and the UI: the UI hides
 * what the API would refuse, but the API is the one that enforces it. If
 * the two drift apart, the UI promises something the API does not allow.
 */

const OWNER_PERMISSIONS = {
  canManageStaff: true,
  canManageCatalog: true,
  canPublishProducts: true,
  canManageOrders: true,
  canManageInventory: true,
};

describe('permissionsForRole', () => {
  it('gives the owner everything', () => {
    expect(permissionsForRole('OWNER')).toEqual(OWNER_PERMISSIONS);
  });

  it('lets the employee write the catalog, manage the orders and publish products, but not the staff', () => {
    // The catalog belongs to the business: the employee writes the recipes,
    // the ingredients and the products of the business.
    expect(permissionsForRole('EMPLOYEE')).toEqual({
      canManageStaff: false,
      canManageCatalog: true,
      canPublishProducts: true,
      canManageOrders: true,
      // The employee reads the inventory, but the minimum is the owner's.
      canManageInventory: false,
    });
  });

  it('gives the buyer nothing to manage', () => {
    expect(permissionsForRole('BUYER')).toEqual({
      canManageStaff: false,
      canManageCatalog: false,
      canPublishProducts: false,
      canManageOrders: false,
      canManageInventory: false,
    });
  });

  it('does not carry the retired canViewCatalog permission', () => {
    // The permission was removed: it said the same as canManageCatalog and
    // the two could drift apart. It must not come back by accident.
    expect(Object.keys(permissionsForRole('OWNER'))).not.toContain(
      'canViewCatalog',
    );
    expect(Object.keys(permissionsForRole('EMPLOYEE'))).not.toContain(
      'canViewCatalog',
    );
    expect(Object.keys(permissionsForRole('BUYER'))).not.toContain(
      'canViewCatalog',
    );
  });
});

const business = {
  id: 'business-1',
  name: 'Mi negocio',
  slug: 'mi-negocio',
};

const userRow = (over: Partial<User> = {}): User =>
  ({
    id: 'user-1',
    dni: '11111111',
    name: 'Ana',
    email: 'ana@example.com',
    passwordHash: 'the-secret-hash',
    businessId: 'business-1',
    business,
    role: 'OWNER' as const,
    tokenVersion: 1,
    isActive: true,
    emailVerifiedAt: new Date('2026-01-01'),
    lastLoginAt: null,
    pushSub: null,
    createdAt: new Date('2026-01-01'),
    ...over,
  }) as unknown as User;

describe('publicUserFields', () => {
  it('is the allowlist every endpoint that answers with a user goes through', () => {
    // The login response and `GET /auth/me` must agree: the login used to
    // strip only the hash and carried the rest of the row.
    const fields = publicUserFields(userRow());

    expect(fields).toEqual({
      id: 'user-1',
      name: 'Ana',
      email: 'ana@example.com',
      role: 'OWNER',
      businessId: 'business-1',
      emailVerified: true,
      phone: null,
      address: null,
    });
    expect(fields).not.toHaveProperty('passwordHash');
    expect(fields).not.toHaveProperty('dni');
    expect(fields).not.toHaveProperty('pushSub');
    expect(fields).not.toHaveProperty('tokenVersion');
    expect(fields).not.toHaveProperty('isActive');
  });
});

describe('buildAuthContext', () => {
  it('returns who the user is, which business it belongs to and what it may do', () => {
    const context = buildAuthContext(userRow());

    expect(context.user).toEqual({
      id: 'user-1',
      name: 'Ana',
      email: 'ana@example.com',
      role: 'OWNER',
      businessId: 'business-1',
      emailVerified: true,
      phone: null,
      address: null,
    });
    expect(context.business).toEqual(business);
    expect(context.permissions).toEqual(OWNER_PERMISSIONS);
  });

  it('never carries the password hash nor the legacy dni', () => {
    const context = buildAuthContext(userRow());

    expect(context.user).not.toHaveProperty('passwordHash');
    expect(context.user).not.toHaveProperty('dni');
    expect(context.business).not.toHaveProperty('passwordHash');
    const serialized = JSON.stringify(context);
    expect(serialized).not.toContain('the-secret-hash');
    expect(serialized).not.toContain('11111111');
  });

  it('falls back to the id of the business when the relation is not loaded', () => {
    const context = buildAuthContext(
      userRow({ business: undefined } as Partial<User>),
    );

    expect(context.business.id).toBe('business-1');
    expect(context.business.name).toBe('');
    expect(context.business.slug).toBe('');
  });

  it('tells the client whether the email of the account was confirmed', () => {
    // The frontend shows the notice of "confirm your email" with this flag,
    // and the API refuses the order of an unverified account.
    expect(
      buildAuthContext(userRow({ emailVerifiedAt: null })).user.emailVerified,
    ).toBe(false);
    expect(
      buildAuthContext(
        userRow({ emailVerifiedAt: new Date('2026-01-01') }),
      ).user.emailVerified,
    ).toBe(true);
  });

  it('derives the permissions from the role of the row', () => {
    const context = buildAuthContext(userRow({ role: 'EMPLOYEE' }));

    expect(context.permissions.canManageCatalog).toBe(true);
    expect(context.permissions.canPublishProducts).toBe(true);
    expect(context.permissions.canManageStaff).toBe(false);
  });

  it('does not carry the retired canViewCatalog permission', () => {
    // The context is the contract with the frontend: a permission that is
    // not part of the contract must not travel to the client.
    const context = buildAuthContext(userRow());

    expect(Object.keys(context.permissions)).not.toContain('canViewCatalog');
    expect(JSON.stringify(context)).not.toContain('canViewCatalog');
  });
});
