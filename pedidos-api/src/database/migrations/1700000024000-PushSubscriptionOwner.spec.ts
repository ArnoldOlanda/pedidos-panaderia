import { PushSubscriptionOwner1700000024000 } from './1700000024000-PushSubscriptionOwner';

/**
 * The migration that binds the push subscription to the team.
 *
 * The subscription was anonymous and per device: it said which browser
 * asked for the notifications, but not who it was. The notice of a new
 * order to the business needs to know that the device belongs to somebody
 * of the business, so the row gains the three fields that say it.
 *
 * The migration only adds: the subscriptions that are already there keep
 * working as they were, anonymous.
 */
describe('PushSubscriptionOwner1700000024000', () => {
  const runner = () => {
    const queries: string[] = [];
    return {
      queries,
      queryRunner: {
        query: async (sql: string) => {
          queries.push(sql);
        },
      } as never,
    };
  };

  it('adds the three nullable columns of the owner', async () => {
    const { queries, queryRunner } = runner();

    await new PushSubscriptionOwner1700000024000().up(queryRunner);

    const sql = queries.join('\n');
    expect(sql).toContain('ALTER TABLE "push_subscriptions" ADD COLUMN "userId" uuid');
    expect(sql).toContain(
      'ALTER TABLE "push_subscriptions" ADD COLUMN "businessId" uuid',
    );
    expect(sql).toContain(
      'ALTER TABLE "push_subscriptions" ADD COLUMN "role" "users_role_enum"',
    );
    // The columns are nullable: the subscription of a visitor without a
    // session stays anonymous.
    expect(sql).not.toContain('ADD COLUMN "userId" uuid NOT NULL');
    expect(sql).not.toContain('ADD COLUMN "businessId" uuid NOT NULL');
    expect(sql).not.toContain('ADD COLUMN "role" "users_role_enum" NOT NULL');
  });

  it('binds the subscription to its account and to its business', async () => {
    const { queries, queryRunner } = runner();

    await new PushSubscriptionOwner1700000024000().up(queryRunner);

    const sql = queries.join('\n');
    expect(sql).toContain('CONSTRAINT "FK_push_subscriptions_userId"');
    expect(sql).toContain('FOREIGN KEY ("userId") REFERENCES "users"("id")');
    expect(sql).toContain('CONSTRAINT "FK_push_subscriptions_businessId"');
    expect(sql).toContain(
      'FOREIGN KEY ("businessId") REFERENCES "businesses"("id")',
    );
    // The account and the business own the subscription: when they go, the
    // subscription goes with them.
    expect(sql.match(/ON DELETE CASCADE/g)).toHaveLength(2);
  });

  it('indexes the subscriptions by business', async () => {
    const { queries, queryRunner } = runner();

    await new PushSubscriptionOwner1700000024000().up(queryRunner);

    const sql = queries.join('\n');
    expect(sql).toContain(
      'CREATE INDEX "IDX_push_subscriptions_businessId" ON "push_subscriptions" ("businessId")',
    );
  });

  it('does not touch any row', async () => {
    const { queries, queryRunner } = runner();

    await new PushSubscriptionOwner1700000024000().up(queryRunner);

    const sql = queries.join('\n');
    // No row is deleted and no row is rewritten: the subscriptions that
    // are already there stay exactly as they were. (The "ON DELETE
    // CASCADE" of the foreign keys is a rule of the schema, not a row that
    // is deleted here.)
    expect(sql).not.toMatch(/DELETE\s+FROM/i);
    expect(sql).not.toMatch(/UPDATE\s+"/i);
    expect(sql).not.toMatch(/TRUNCATE/i);
    expect(sql).not.toMatch(/INSERT\s+INTO/i);
    expect(sql).not.toContain('DROP ');
  });

  it('puts the schema back when it is reverted', async () => {
    const { queries, queryRunner } = runner();

    await new PushSubscriptionOwner1700000024000().down(queryRunner);

    const sql = queries.join('\n');
    expect(sql).toContain('DROP INDEX IF EXISTS "IDX_push_subscriptions_businessId"');
    expect(sql).toContain(
      'ALTER TABLE IF EXISTS "push_subscriptions" DROP CONSTRAINT IF EXISTS "FK_push_subscriptions_businessId"',
    );
    expect(sql).toContain(
      'ALTER TABLE IF EXISTS "push_subscriptions" DROP CONSTRAINT IF EXISTS "FK_push_subscriptions_userId"',
    );
    expect(sql).toContain(
      'ALTER TABLE IF EXISTS "push_subscriptions" DROP COLUMN IF EXISTS "role"',
    );
    expect(sql).toContain(
      'ALTER TABLE IF EXISTS "push_subscriptions" DROP COLUMN IF EXISTS "businessId"',
    );
    expect(sql).toContain(
      'ALTER TABLE IF EXISTS "push_subscriptions" DROP COLUMN IF EXISTS "userId"',
    );
    // The revert is symmetrical: it undoes exactly what the migration did.
    expect(sql).not.toMatch(/DELETE\s+FROM/i);
    expect(sql).not.toMatch(/UPDATE\s+"/i);
    expect(sql).not.toMatch(/INSERT\s+INTO/i);
  });
});
