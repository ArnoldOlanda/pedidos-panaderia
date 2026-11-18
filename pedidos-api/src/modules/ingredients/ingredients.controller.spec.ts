import 'reflect-metadata';
import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { IngredientsController } from './ingredients.controller';

// @nestjs/typeorm@12 ships pure ESM, which jest cannot parse. The service
// imports it transitively, so it is stubbed the same way the other specs in
// this repo do.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  getRepositoryToken: () => 'REPO',
}));

/**
 * The ingredients are the base catalog of the business: what it buys and
 * what it costs. That is the owner's call, so the write routes are
 * OWNER-only. The employees need the ingredients to put a price to a
 * product, so the read routes belong to the staff of the business, and the
 * buyer stays out of them.
 */

const rolesOf = (method: keyof IngredientsController): unknown =>
  Reflect.getMetadata(ROLES_KEY, IngredientsController.prototype[method]);

describe('IngredientsController role policy', () => {
  it('lets only the owner write the ingredients', () => {
    expect(rolesOf('create')).toEqual(['OWNER']);
    expect(rolesOf('update')).toEqual(['OWNER']);
    expect(rolesOf('remove')).toEqual(['OWNER']);
  });

  it('lets the owner and the employees read the ingredients', () => {
    expect(rolesOf('list')).toEqual(['OWNER', 'EMPLOYEE']);
    expect(rolesOf('listAllowedUnitPairs')).toEqual(['OWNER', 'EMPLOYEE']);
    expect(rolesOf('findOne')).toEqual(['OWNER', 'EMPLOYEE']);
  });
});
