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
 * The recipes hold the cost of what the business sells, and the catalog
 * belongs to the business: the whole staff writes them, not only the owner.
 * The buyer stays out of them.
 */

const rolesOf = (method: keyof RecipesController): unknown =>
  Reflect.getMetadata(ROLES_KEY, RecipesController.prototype[method]);

describe('RecipesController role policy', () => {
  it('lets the owner and the employees write the recipes', () => {
    expect(rolesOf('create')).toEqual(['OWNER', 'EMPLOYEE']);
    expect(rolesOf('update')).toEqual(['OWNER', 'EMPLOYEE']);
    expect(rolesOf('remove')).toEqual(['OWNER', 'EMPLOYEE']);
  });

  it('lets the owner and the employees read the recipes', () => {
    expect(rolesOf('list')).toEqual(['OWNER', 'EMPLOYEE']);
    expect(rolesOf('findOne')).toEqual(['OWNER', 'EMPLOYEE']);
  });
});
