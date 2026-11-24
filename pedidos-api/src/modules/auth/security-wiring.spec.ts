import 'reflect-metadata';
import { GUARDS_METADATA } from '@nestjs/common/constants';
// The throttler does not export its metadata keys from the root of the
// package, so the key of the named throttler is read from its own file.
import { THROTTLER_LIMIT } from '@nestjs/throttler/dist/throttler.constants';
import { IngredientsController } from '../ingredients/ingredients.controller';
import { OrdersController } from '../orders/orders.controller';
import { ProductsController } from '../products/products.controller';
import { RecipesController } from '../recipes/recipes.controller';
import { AuthController } from './auth.controller';
import { ROLES_KEY } from './decorators/roles.decorator';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { UsersController } from '../users/users.controller';

// @nestjs/typeorm@12 ships pure ESM, which jest cannot parse. The services
// import it transitively, so it is stubbed the same way the other specs in
// this repo do.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  getRepositoryToken: () => 'REPO',
}));

/**
 * The security of the API is mostly wiring: a decorator that is missing
 * from a route does not fail, it silently opens the route. These tests pin
 * that wiring on the real controllers, so removing a decorator breaks the
 * suite instead of the deployment.
 */

/** The metadata key of the throttle options of a named throttler. */
const throttlerKey = (name: string): string => `${THROTTLER_LIMIT}${name}`;

type ControllerMethod = (...args: never[]) => unknown;

const method = (
  controller: object,
  name: string,
): ControllerMethod =>
  (controller as Record<string, ControllerMethod>)[name];

const rolesOf = (controller: object, name: string): unknown =>
  Reflect.getMetadata(ROLES_KEY, method(controller, name));

const guardsOf = (controller: object, name: string): unknown[] =>
  (Reflect.getMetadata(GUARDS_METADATA, method(controller, name)) ??
    []) as unknown[];

const hasJwtGuard = (controller: object, name: string): boolean =>
  guardsOf(controller, name).includes(JwtAuthGuard);

/** Whether the route carries the strict limit of the credential endpoints. */
const hasAuthRateLimit = (controller: object, name: string): boolean =>
  Reflect.getMetadata(throttlerKey('default'), method(controller, name)) !==
  undefined;

describe('the rate limit of the credential routes', () => {
  it('limits the routes that take a credential', () => {
    expect(hasAuthRateLimit(AuthController.prototype, 'login')).toBe(true);
    expect(hasAuthRateLimit(AuthController.prototype, 'forgotPassword')).toBe(
      true,
    );
    expect(hasAuthRateLimit(AuthController.prototype, 'resetPassword')).toBe(
      true,
    );
    // The second factor is a credential too: the code is a guessable
    // secret and this is the route that consumes it.
    expect(hasAuthRateLimit(AuthController.prototype, 'verifyTwoFactor')).toBe(
      true,
    );
    // The enrollment is a credential route too: it hands out a secret and
    // it activates a secret, and both have to be protected against a
    // stolen session.
    expect(hasAuthRateLimit(AuthController.prototype, 'enableTwoFactor')).toBe(
      true,
    );
    expect(hasAuthRateLimit(AuthController.prototype, 'setupTwoFactor')).toBe(
      true,
    );
    // The registration takes a password and opens a session: it is a
    // credential route.
    expect(hasAuthRateLimit(AuthController.prototype, 'register')).toBe(true);
    // The verification consumes a token that travels by mail.
    expect(hasAuthRateLimit(AuthController.prototype, 'verifyEmail')).toBe(
      true,
    );
    // The resend asks for a mail to be sent, again and again.
    expect(
      hasAuthRateLimit(AuthController.prototype, 'resendVerification'),
    ).toBe(true);
  });

  it('leaves the routes that do not take a credential alone', () => {
    expect(hasAuthRateLimit(AuthController.prototype, 'logout')).toBe(false);
    expect(hasAuthRateLimit(AuthController.prototype, 'me')).toBe(false);
    expect(hasAuthRateLimit(AuthController.prototype, 'sessions')).toBe(false);
  });

  it('keeps the limit of the credential routes strict', () => {
    const limit = Reflect.getMetadata(
      throttlerKey('default'),
      method(AuthController.prototype, 'login'),
    );
    expect(typeof limit).toBe('function');
  });
});

describe('the roles of the routes', () => {
  it('lets the owner and the employees manage the products', () => {
    expect(rolesOf(ProductsController.prototype, 'listPanel')).toEqual([
      'OWNER',
      'EMPLOYEE',
    ]);
    expect(rolesOf(ProductsController.prototype, 'create')).toEqual([
      'OWNER',
      'EMPLOYEE',
    ]);
    expect(rolesOf(ProductsController.prototype, 'updateListing')).toEqual([
      'OWNER',
      'EMPLOYEE',
    ]);
    expect(rolesOf(ProductsController.prototype, 'setVisibility')).toEqual([
      'OWNER',
      'EMPLOYEE',
    ]);
  });

  it('lets the owner and the employees manage the orders', () => {
    expect(rolesOf(OrdersController.prototype, 'byProduct')).toEqual([
      'OWNER',
      'EMPLOYEE',
    ]);
    expect(rolesOf(OrdersController.prototype, 'updateStatus')).toEqual([
      'OWNER',
      'EMPLOYEE',
    ]);
  });

  it('lets the owner and the employees operate the board of the business', () => {
    // The board of the business and the payment of the orders are the work
    // of the staff of the business: the buyer stays out of both.
    expect(rolesOf(OrdersController.prototype, 'business')).toEqual([
      'OWNER',
      'EMPLOYEE',
    ]);
    expect(rolesOf(OrdersController.prototype, 'updatePayment')).toEqual([
      'OWNER',
      'EMPLOYEE',
    ]);
  });

  it('lets the owner and the employees read the catalog with its costs', () => {
    // The employee needs the costs of the recipes and of the ingredients to
    // put a price to a product, but the buyer has no business there.
    expect(rolesOf(RecipesController.prototype, 'list')).toEqual([
      'OWNER',
      'EMPLOYEE',
    ]);
    expect(rolesOf(RecipesController.prototype, 'findOne')).toEqual([
      'OWNER',
      'EMPLOYEE',
    ]);
    expect(rolesOf(IngredientsController.prototype, 'list')).toEqual([
      'OWNER',
      'EMPLOYEE',
    ]);
    expect(rolesOf(IngredientsController.prototype, 'listAllowedUnitPairs')).toEqual([
      'OWNER',
      'EMPLOYEE',
    ]);
    expect(rolesOf(IngredientsController.prototype, 'findOne')).toEqual([
      'OWNER',
      'EMPLOYEE',
    ]);
  });

  it('lets the owner and the employees write the catalog of the business', () => {
    // The catalog belongs to the business: the recipes, the ingredients and
    // the products are written by the whole staff, not only by the owner.
    for (const name of ['create', 'update', 'remove']) {
      expect(rolesOf(IngredientsController.prototype, name)).toEqual([
        'OWNER',
        'EMPLOYEE',
      ]);
      expect(rolesOf(RecipesController.prototype, name)).toEqual([
        'OWNER',
        'EMPLOYEE',
      ]);
    }
  });

  it('lets only the owner manage the team', () => {
    // Managing the staff is what `canManageStaff` means, and it belongs to
    // the owner alone.
    expect(rolesOf(UsersController.prototype, 'list')).toEqual(['OWNER']);
    expect(rolesOf(UsersController.prototype, 'create')).toEqual(['OWNER']);
    expect(rolesOf(UsersController.prototype, 'setPassword')).toEqual([
      'OWNER',
    ]);
    expect(rolesOf(UsersController.prototype, 'update')).toEqual(['OWNER']);
    expect(rolesOf(UsersController.prototype, 'sendCredentials')).toEqual([
      'OWNER',
    ]);
  });

  it('leaves the public routes without a role requirement', () => {
    expect(rolesOf(ProductsController.prototype, 'listCatalog')).toBeUndefined();
    expect(rolesOf(ProductsController.prototype, 'findOne')).toBeUndefined();
    expect(rolesOf(OrdersController.prototype, 'create')).toBeUndefined();
    expect(rolesOf(OrdersController.prototype, 'mine')).toBeUndefined();
    expect(rolesOf(AuthController.prototype, 'register')).toBeUndefined();
  });

  it('does not answer the routes of the catalog of the day anymore', () => {
    // The catalog is permanent: the routes of the catalog of the day are
    // gone, and they must not come back by accident.
    const products = ProductsController.prototype as unknown as Record<
      string,
      unknown
    >;
    expect(products.listToday).toBeUndefined();
    expect(products.listTodayAll).toBeUndefined();
    expect(products.listMineToday).toBeUndefined();
  });
});

describe('the session guard of the routes', () => {
  it('guards the routes of the account with a session', () => {
    expect(hasJwtGuard(AuthController.prototype, 'me')).toBe(true);
    expect(hasJwtGuard(AuthController.prototype, 'sessions')).toBe(true);
    expect(hasJwtGuard(AuthController.prototype, 'revokeSession')).toBe(true);
    expect(hasJwtGuard(UsersController.prototype, 'list')).toBe(true);
    expect(hasJwtGuard(UsersController.prototype, 'create')).toBe(true);
    expect(hasJwtGuard(UsersController.prototype, 'update')).toBe(true);
    expect(hasJwtGuard(UsersController.prototype, 'sendCredentials')).toBe(true);
    expect(hasJwtGuard(AuthController.prototype, 'logout')).toBe(true);
    expect(hasJwtGuard(AuthController.prototype, 'logoutAll')).toBe(true);
    expect(hasJwtGuard(AuthController.prototype, 'changePassword')).toBe(true);
  });

  it('guards the routes of the second factor with a session', () => {
    expect(hasJwtGuard(AuthController.prototype, 'setupTwoFactor')).toBe(true);
    expect(hasJwtGuard(AuthController.prototype, 'enableTwoFactor')).toBe(
      true,
    );
    expect(hasJwtGuard(AuthController.prototype, 'disableTwoFactor')).toBe(
      true,
    );
    expect(hasJwtGuard(AuthController.prototype, 'twoFactorStatus')).toBe(true);
  });

  it('guards the routes of the staff', () => {
    expect(hasJwtGuard(ProductsController.prototype, 'listPanel')).toBe(true);
    expect(hasJwtGuard(ProductsController.prototype, 'create')).toBe(true);
    expect(hasJwtGuard(ProductsController.prototype, 'updateListing')).toBe(
      true,
    );
    expect(hasJwtGuard(UsersController.prototype, 'setPassword')).toBe(true);
    expect(hasJwtGuard(ProductsController.prototype, 'setVisibility')).toBe(
      true,
    );
    expect(hasJwtGuard(OrdersController.prototype, 'byProduct')).toBe(true);
    expect(hasJwtGuard(OrdersController.prototype, 'updateStatus')).toBe(true);
    expect(hasJwtGuard(OrdersController.prototype, 'business')).toBe(true);
    expect(hasJwtGuard(OrdersController.prototype, 'updatePayment')).toBe(true);
    expect(hasJwtGuard(RecipesController.prototype, 'list')).toBe(true);
    expect(hasJwtGuard(RecipesController.prototype, 'findOne')).toBe(true);
    expect(hasJwtGuard(RecipesController.prototype, 'create')).toBe(true);
    expect(hasJwtGuard(RecipesController.prototype, 'update')).toBe(true);
    expect(hasJwtGuard(RecipesController.prototype, 'remove')).toBe(true);
    expect(hasJwtGuard(IngredientsController.prototype, 'list')).toBe(true);
    expect(hasJwtGuard(IngredientsController.prototype, 'listAllowedUnitPairs')).toBe(
      true,
    );
    expect(hasJwtGuard(IngredientsController.prototype, 'findOne')).toBe(true);
    expect(hasJwtGuard(IngredientsController.prototype, 'create')).toBe(true);
    expect(hasJwtGuard(IngredientsController.prototype, 'update')).toBe(true);
    expect(hasJwtGuard(IngredientsController.prototype, 'remove')).toBe(true);
  });

  it('guards the routes of the buyer with a session', () => {
    // The buyer orders with their account, and only their own orders are
    // visible to them.
    expect(hasJwtGuard(OrdersController.prototype, 'create')).toBe(true);
    expect(hasJwtGuard(OrdersController.prototype, 'mine')).toBe(true);
  });

  it('guards the routes of the verification with a session', () => {
    // Verifying requires the session of the buyer: the link alone cannot
    // verify the account of somebody else.
    expect(hasJwtGuard(AuthController.prototype, 'verifyEmail')).toBe(true);
    expect(hasJwtGuard(AuthController.prototype, 'resendVerification')).toBe(
      true,
    );
  });

  it('leaves the public routes open', () => {
    expect(hasJwtGuard(AuthController.prototype, 'login')).toBe(false);
    expect(hasJwtGuard(AuthController.prototype, 'forgotPassword')).toBe(false);
    expect(hasJwtGuard(AuthController.prototype, 'resetPassword')).toBe(false);
    expect(hasJwtGuard(ProductsController.prototype, 'listCatalog')).toBe(false);
    expect(hasJwtGuard(ProductsController.prototype, 'findOne')).toBe(false);
    // The registration is public: the buyer signs up on their own.
    expect(hasJwtGuard(AuthController.prototype, 'register')).toBe(false);
  });

  it('leaves the verification of the code open, as the login is', () => {
    // The verification happens before there is a session: it is the step
    // that opens it.
    expect(hasJwtGuard(AuthController.prototype, 'verifyTwoFactor')).toBe(false);
  });
});
