import 'reflect-metadata';
import { getMetadataArgsStorage } from 'typeorm';
import { User } from './user.entity';

/**
 * The entity metadata is the security posture of the user table, so it is
 * pinned here instead of left to a comment:
 *
 * - `passwordHash` must never be part of a default `find()` result. Any
 *   endpoint that returns a `User` straight to the client (`/auth/me`, the
 *   login response) would otherwise hand the hash out.
 * - `businessId` is NOT NULL: a user without a business has no scope, and a
 *   nullable scope is how cross-tenant leaks start.
 * - `email` and `dni` are nullable because they arrive at different times:
 *   `dni` only exists for the legacy rows, `email` only after the owner
 *   invites the user (or the user signs in with Google).
 * - `role` carries the three roles the small-business model needs.
 */

const columns = () =>
  getMetadataArgsStorage().columns.filter((c) => c.target === User);

function column(propertyName: string) {
  return columns().find((c) => c.propertyName === propertyName);
}

describe('User entity metadata', () => {
  it('never selects the password hash by default', () => {
    expect(column('passwordHash')?.options?.select).toBe(false);
  });

  it('requires a business on every user', () => {
    expect(column('businessId')).toBeDefined();
    expect(column('businessId')?.options?.nullable).toBeUndefined();
  });

  it('allows a null email and a null dni', () => {
    expect(column('email')?.options?.nullable).toBe(true);
    expect(column('dni')?.options?.nullable).toBe(true);
  });

  it('knows the three business roles', () => {
    expect(column('role')?.options?.enum).toEqual([
      'OWNER',
      'EMPLOYEE',
      'BUYER',
    ]);
  });

  it('starts every user active with a token version of one', () => {
    expect(column('isActive')?.options?.default).toBe(true);
    expect(column('tokenVersion')?.options?.default).toBe(1);
  });
});
