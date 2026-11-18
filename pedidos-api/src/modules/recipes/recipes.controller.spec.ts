import 'reflect-metadata';
import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { RecipesController } from './recipes.controller';

// @nestjs/typeorm@12 ships pure ESM, which jest cannot parse. The service
// imports it transitively, so it is stubbed the same way the other specs in
// this repo do.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  getRepositoryToken: () => 'REPO',
}));

/**
 * The recipes hold the cost of what the business sells, so writing them
 * belongs to the owner. The employees need to read them to put a price to a
 * product, so the readings belong to the staff of the business. The buyer
 * stays out of both.
 */

const rolesOf = (method: keyof RecipesController): unknown =>
  Reflect.getMetadata(ROLES_KEY, RecipesController.prototype[method]);

describe('RecipesController role policy', () => {
  it('lets only the owner write the recipes', () => {
    expect(rolesOf('create')).toEqual(['OWNER']);
    expect(rolesOf('update')).toEqual(['OWNER']);
    expect(rolesOf('remove')).toEqual(['OWNER']);
  });

  it('lets the owner and the employees read the recipes', () => {
    expect(rolesOf('list')).toEqual(['OWNER', 'EMPLOYEE']);
    expect(rolesOf('findOne')).toEqual(['OWNER', 'EMPLOYEE']);
  });
});
