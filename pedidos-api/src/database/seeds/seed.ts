import 'dotenv/config';
// The User entity below is decorated; a bare `node dist/database/seeds/seed.js`
// does not go through the Nest bootstrap that would otherwise load this.
import 'reflect-metadata';
import { DataSource, type Repository } from 'typeorm';
import { postgresSslOption } from '../../config/database-url';
import { loadAndValidateEnvSync } from '../../config/validate-env';
import { Invitation } from '../../modules/auth/invitation.entity';
import { PasswordResetToken } from '../../modules/auth/password-reset-token.entity';
import { Session } from '../../modules/auth/session.entity';
import { Business } from '../../modules/businesses/business.entity';
import { User } from '../../modules/users/user.entity';
import {
  bootstrapOwner,
  type NewOwner,
  type OwnerRow,
  type OwnerStore,
} from './owner-bootstrap';

// Nothing is seeded with a fixed credential.
//
// The course-era vendors (DNI 11111111 and 33333333) were published in the
// README, so they are compromised by definition: the rows that already
// exist stay deactivated and can be deleted by a later cleanup. The staff
// joins by invitation, and the only account the seed creates is the owner,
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
    Invitation,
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

async function main(): Promise<void> {
  await ds.initialize();
  const repo = ds.getRepository(User);
  const businesses = ds.getRepository(Business);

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
    OWNER_NAME: env.OWNER_NAME,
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

  await ds.destroy();
}

main().catch((err) => {
  console.error('[seed] failed:', err);
  process.exit(1);
});
