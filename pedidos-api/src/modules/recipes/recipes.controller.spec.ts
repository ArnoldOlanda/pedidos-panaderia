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
 * The recipes hold the cost of what the business sells, so they belong to
 * the owner. The employees still need to read them to answer the customers.
 */

const rolesOf = (method: keyof RecipesController): unknown =>
  Reflect.getMetadata(ROLES_KEY, RecipesController.prototype[method]);

describe('RecipesController role policy', () => {
  it('lets only the owner write the recipes', () => {
    expect(rolesOf('create')).toEqual(['OWNER']);
    expect(rolesOf('update')).toEqual(['OWNER']);
    expect(rolesOf('remove')).toEqual(['OWNER']);
  });

  it('leaves the read routes open to any staff', () => {
    expect(rolesOf('list')).toBeUndefined();
    expect(rolesOf('findOne')).toBeUndefined();
  });
});
