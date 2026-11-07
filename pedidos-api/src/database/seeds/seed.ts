import 'dotenv/config';
// The User entity below is decorated; a bare `node dist/database/seeds/seed.js`
// does not go through the Nest bootstrap that would otherwise load this.
import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { postgresSslOption } from '../../config/database-url';
import { loadAndValidateEnvSync } from '../../config/validate-env';
import { Invitation } from '../../modules/auth/invitation.entity';
import { PasswordResetToken } from '../../modules/auth/password-reset-token.entity';
import { Session } from '../../modules/auth/session.entity';
import { Business } from '../../modules/businesses/business.entity';
import { User, UserRole } from '../../modules/users/user.entity';

// Only vendors are seeded. Buyers are anonymous: their data is a snapshot on
// each order, so there is no buyer row to create here.
//
// The seeded rows are the legacy course-era ones: they are identified by DNI
// and have no email nor password, so they are created inactive. They cannot
// log in, and the real staff joins by invitation (see the auth module).
const VENDORS: Array<{ dni: string; name: string; role: UserRole }> = [
  { dni: '11111111', name: 'Ana Pastelera', role: 'EMPLOYEE' },
  { dni: '33333333', name: 'Carla Vendedora', role: 'EMPLOYEE' },
];

const ALL = [...VENDORS];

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

  let created = 0;
  let skipped = 0;
  for (const u of ALL) {
    const existing = await repo.findOne({ where: { dni: u.dni } });
    if (existing) {
      skipped++;
      continue;
    }
    await repo.save(
      repo.create({
        dni: u.dni,
        name: u.name,
        role: u.role,
        businessId: business.id,
        // No email and no password: these rows cannot authenticate.
        isActive: false,
      }),
    );
    created++;
  }
  console.log(
    `[seed] ${ALL.length} total: ${created} created, ${skipped} already existed.`,
  );
  await ds.destroy();
}

main().catch((err) => {
  console.error('[seed] failed:', err);
  process.exit(1);
});
