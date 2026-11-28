import { join } from 'path';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ServeStaticModule } from '@nestjs/serve-static';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HealthController } from './app.controller';
import { postgresSslOption } from './config/database-url';
import { validateEnv } from './config/validate-env';
import { AuthModule } from './modules/auth/auth.module';
import { AuthEvent } from './modules/auth/auth-event.entity';
import { EmailVerification } from './modules/auth/email-verification.entity';
import { TwoFactorChallenge } from './modules/auth/two-factor-challenge.entity';
import { PasswordResetToken } from './modules/auth/password-reset-token.entity';
import { Session } from './modules/auth/session.entity';
import { Business } from './modules/businesses/business.entity';
import { CategoriesModule } from './modules/categories/categories.module';
import { ProductCategory } from './modules/categories/product-category.entity';
import { Ingredient } from './modules/ingredients/ingredient.entity';
import { IngredientsModule } from './modules/ingredients/ingredients.module';
import { IngredientPurchase } from './modules/inventory/ingredient-purchase.entity';
import { IngredientWaste } from './modules/inventory/ingredient-waste.entity';
import { InventoryCount } from './modules/inventory/inventory-count.entity';
import { IngredientAdjustment } from './modules/inventory/ingredient-adjustment.entity';
import { IngredientConsumption } from './modules/inventory/ingredient-consumption.entity';
import { Order } from './modules/orders/order.entity';
import { OrderItem } from './modules/orders/order-item.entity';
import { OrdersModule } from './modules/orders/orders.module';
import { Product } from './modules/products/product.entity';
import { ProductsModule } from './modules/products/products.module';
import { ProductionModule } from './modules/production/production.module';
import { ProductionBatch } from './modules/production/production-batch.entity';
import { ProductionBatchWaste } from './modules/production/production-batch-waste.entity';
import { OrderBatchAllocation } from './modules/production/order-batch-allocation.entity';
import { PurchaseOrder } from './modules/purchases/purchase-order.entity';
import { PurchasesModule } from './modules/purchases/purchases.module';
import { Supplier } from './modules/purchases/supplier.entity';
import { PushSubscription } from './modules/push/push-subscription.entity';
import { PushModule } from './modules/push/push.module';
import { RecipeIngredient } from './modules/recipes/recipe-ingredient.entity';
import { Recipe } from './modules/recipes/recipe.entity';
import { RecipesModule } from './modules/recipes/recipes.module';
import { User } from './modules/users/user.entity';
import { UsersModule } from './modules/users/users.module';

// Serve the built SPA from `pedidos-api/public/`, populated by the
// `prebuild` script in this package. The dev workflow keeps using the
// Vite proxy at :5173 — when `public/` is absent, serve-static silently
// no-ops and the SPA catch-all in main.ts only fires for routes the
// SPA itself owns, never for /api/* (those are excluded and routed to
// controllers first). The path is `process.cwd()`-relative because
// `start:dev` and `start:prod` both run from inside `pedidos-api/`.
const SPA_DIR = join(process.cwd(), 'public');

/**
 * The global rate limit: generous enough for a normal session, cheap enough
 * to slow down a flood. The credential endpoints use a much stricter limit
 * of their own (see `AuthRateLimit`).
 *
 * It is deliberately high, because the tracker is the address and a whole
 * neighbourhood can share one: a mobile carrier in Peru puts hundreds of
 * subscribers behind a single IP, and a buyer browsing the catalog would
 * spend the budget of everybody else.
 */
const DEFAULT_RATE_LIMIT_MAX = 300;
const DEFAULT_RATE_LIMIT_TTL_MS = 60_000;

function rateLimitNumber(
  config: ConfigService,
  key: string,
  fallback: number,
): number {
  const raw = config.get<string>(key);
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnv,
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.getOrThrow<string>('DB_HOST'),
        port: parseInt(config.getOrThrow<string>('DB_PORT'), 10),
        database: config.getOrThrow<string>('DB_DATABASE'),
        username: config.getOrThrow<string>('DB_USERNAME'),
        password: config.getOrThrow<string>('DB_PASSWORD'),
        ssl: postgresSslOption(config.getOrThrow<boolean>('DB_SSL')),
        entities: [
          Business,
          User,
          Recipe,
          RecipeIngredient,
          Ingredient,
          IngredientPurchase,
          IngredientConsumption,
          IngredientWaste,
          IngredientAdjustment,
          InventoryCount,
          PurchaseOrder,
          Supplier,
          ProductCategory,
          Product,
          Order,
          OrderItem,
          ProductionBatch,
          ProductionBatchWaste,
          OrderBatchAllocation,
          PushSubscription,
          Session,
          PasswordResetToken,
          AuthEvent,
          TwoFactorChallenge,
          EmailVerification,
        ],
        synchronize: false,
        migrations: ['dist/database/migrations/*.js'],
        migrationsRun: false,
      }),
    }),
    ServeStaticModule.forRoot({
      rootPath: SPA_DIR,
      // /api/* keeps going to the Nest controllers; everything else is a
      // candidate for the static handler or the SPA fallback below.
      exclude: ['/api/(.*)'],
      serveStaticOptions: {
        // Default behaviour redirects "/" to "/index.html"; turning that
        // off lets the SPA fallback below decide what "/" should be,
        // which keeps the response shape honest for tooling.
        index: false,
        // fallthrough (default true) means unmatched paths call next()
        // instead of 404-ing in the static middleware itself, so the
        // Express catch-all in main.ts gets to serve index.html.
        fallthrough: true,
      },
    }),
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          name: 'default',
          ttl: rateLimitNumber(
            config,
            'RATE_LIMIT_TTL_MS',
            DEFAULT_RATE_LIMIT_TTL_MS,
          ),
          limit: rateLimitNumber(
            config,
            'RATE_LIMIT_MAX',
            DEFAULT_RATE_LIMIT_MAX,
          ),
        },
      ],
    }),
    UsersModule,
    AuthModule,
    RecipesModule,
    IngredientsModule,
    ProductsModule,
    CategoriesModule,
    ProductionModule,
    OrdersModule,
    PurchasesModule,
    PushModule,
  ],
  controllers: [HealthController],
  providers: [
    // Every route is rate limited by address. The auth routes override the
    // limit with a stricter one.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
