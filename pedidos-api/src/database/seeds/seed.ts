import 'dotenv/config';
// The User entity below is decorated; a bare `node dist/database/seeds/seed.js`
// does not go through the Nest bootstrap that would otherwise load this.
import 'reflect-metadata';
import { DataSource, type Repository } from 'typeorm';
import { postgresSslOption } from '../../config/database-url';
import { loadAndValidateEnvSync } from '../../config/validate-env';
import { PasswordResetToken } from '../../modules/auth/password-reset-token.entity';
import { Session } from '../../modules/auth/session.entity';
import { Business } from '../../modules/businesses/business.entity';
import { ProductCategory } from '../../modules/categories/product-category.entity';
import { User } from '../../modules/users/user.entity';
import {
  bootstrapOwner,
  type NewOwner,
  type OwnerRow,
  type OwnerStore,
} from './owner-bootstrap';
import {
  seedGenericCategories,
  type CategoryRow,
  type CategoryStore,
} from './category-catalog';

// Nothing is seeded with a fixed credential.
//
// The course-era vendors (DNI 11111111 and 33333333) were published in the
// README, so they are compromised by definition: the rows that already
// exist stay deactivated and can be deleted by a later cleanup. The staff
// is created by the owner from the panel, and the only account the seed
// creates is the owner,
// whose email and password come from the environment.
//
// The seed runs on every release (it is part of the Pre-deploy Command), so
// it has to be idempotent: an owner that already exists is left alone.

// The single business of the small-business model. The migration creates it
// too; the seed creates it when it is missing, so the seed also works on a
// fresh database.
const DEFAULT_BUSINESS = { name: 'Mi negocio', slug: 'default' };

// Synchronous top-level validation: throws aggregated EnvValidationError
// listing every missing/invalid field at once when env is incomplete.
const env = loadAndValidateEnvSync();

const ds = new DataSource({
  type: 'postgres',
  host: env.DB_HOST,
  port: parseInt(env.DB_PORT, 10),
  database: env.DB_DATABASE,
  username: env.DB_USERNAME,
  password: env.DB_PASSWORD,
  ssl: postgresSslOption(env.DB_SSL),
  entities: [
    Business,
    User,
    Session,
    PasswordResetToken,
    ProductCategory,
  ],
  synchronize: false,
  logging: false,
});

/**
 * The store the owner bootstrap writes through.
 *
 * The lookup uses `lower(email)` because that is the expression of the
 * unique index of the table: an owner created by hand with a different case
 * has to be found, or the insert would collide with it.
 */
function ownerStore(repo: Repository<User>): OwnerStore {
  return {
    async findByEmail(businessId: string, email: string): Promise<OwnerRow | null> {
      const row = await repo
        .createQueryBuilder('user')
        .where('user.businessId = :businessId', { businessId })
        .andWhere('lower(user.email) = :email', { email: email.toLowerCase() })
        .getOne();
      return (row as OwnerRow | null) ?? null;
    },
    create(data: NewOwner): OwnerRow {
      return repo.create(data) as unknown as OwnerRow;
    },
    async save(row: OwnerRow): Promise<OwnerRow> {
      return (await repo.save(row as unknown as User)) as unknown as OwnerRow;
    },
  };
}

/**
 * The store the category seeding writes through.
 *
 * The lookup uses `lower(name)` because that is the expression of the
 * unique index of the table: a category created by hand with a different
 * case has to be found, or the insert would collide with it.
 */
function categoryStore(repo: Repository<ProductCategory>): CategoryStore {
  return {
    async findByName(name: string): Promise<CategoryRow | null> {
      const row = await repo
        .createQueryBuilder('category')
        .where('lower(category.name) = :name', { name: name.toLowerCase() })
        .getOne();
      return (row as CategoryRow | null) ?? null;
    },
    async findBySlug(slug: string): Promise<CategoryRow | null> {
      const row = await repo.findOne({ where: { slug } });
      return (row as CategoryRow | null) ?? null;
    },
    async maxPosition(): Promise<number> {
      const last = await repo.find({ order: { position: 'DESC' }, take: 1 });
      return last[0]?.position ?? -1;
    },
    create(data) {
      return repo.create(data) as unknown as CategoryRow;
    },
    async save(row: CategoryRow): Promise<CategoryRow> {
      return (await repo.save(
        row as unknown as ProductCategory,
      )) as unknown as CategoryRow;
    },
  };
}

async function main(): Promise<void> {
  await ds.initialize();
  const repo = ds.getRepository(User);
  const businesses = ds.getRepository(Business);
  const categories = ds.getRepository(ProductCategory);

  let business = await businesses.findOne({
    where: { slug: DEFAULT_BUSINESS.slug },
  });
  if (!business) {
    business = await businesses.save(businesses.create(DEFAULT_BUSINESS));
    console.log(`[seed] business "${business.slug}" created.`);
  }

  const result = await bootstrapOwner(ownerStore(repo), business.id, {
    OWNER_EMAIL: env.OWNER_EMAIL,
    OWNER_PASSWORD: env.OWNER_PASSWORD,
  });

  if (result.status === 'created') {
    console.log(`[seed] owner ${result.email} created.`);
  } else if (result.status === 'existing') {
    console.log(
      `[seed] owner ${result.email} already exists: nothing was changed.`,
    );
  } else if (result.status === 'conflict') {
    console.warn(`[seed] no owner was created: ${result.reason}`);
  } else {
    console.warn(
      '[seed] no owner was created: ' +
        `${result.reason}. Set OWNER_EMAIL and OWNER_PASSWORD in the ` +
        'environment and run the seed again to create the first account.',
    );
  }

  // The generic categories of the catalog: a starting point the owner can
  // rename, extend or remove from the panel. The seed only creates the ones
  // that are missing, and a category that cannot be created does not stop
  // the release.
  const categoryResult = await seedGenericCategories(categoryStore(categories));
  if (categoryResult.created.length > 0) {
    console.log(
      `[seed] categories created: ${categoryResult.created.join(', ')}.`,
    );
  }
  for (const failure of categoryResult.failed) {
    console.warn(
      `[seed] the category "${failure.name}" could not be created: ` +
        `${failure.reason}. The release continues.`,
    );
  }

  await ds.destroy();
}

main().catch((err) => {
  console.error('[seed] failed:', err);
  process.exit(1);
});
