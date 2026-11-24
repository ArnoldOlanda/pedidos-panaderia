import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The push subscription belongs to the team.
 *
 * Until now a subscription was anonymous and per device: it said which
 * browser asked for the notifications, but not who it was. The notice of a
 * new order to the business needs to know that the device belongs to
 * somebody of the business, so the row gains the three fields that say it:
 *
 * - `userId` is the account that subscribed (nullable: a visitor without a
 *   session subscribes anyway and keeps an anonymous subscription).
 * - `businessId` is the business of that account. It is the boundary of the
 *   notice: the business of somebody else never receives it.
 * - `role` is the role of that account. The buyer shares the business with
 *   the owner, so the role is what separates the team from the buyer.
 *
 * The columns are nullable and the migration only adds them: no row is
 * deleted and no row is rewritten. The subscriptions of the devices that
 * were already there stay anonymous, exactly as they were.
 *
 * The index follows the access path of the notice: the subscriptions of a
 * business are read by `businessId`.
 */
export class PushSubscriptionOwner1700000024000 implements MigrationInterface {
  name = 'PushSubscriptionOwner1700000024000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "push_subscriptions" ADD COLUMN "userId" uuid
    `);
    await queryRunner.query(`
      ALTER TABLE "push_subscriptions" ADD COLUMN "businessId" uuid
    `);
    await queryRunner.query(`
      ALTER TABLE "push_subscriptions" ADD COLUMN "role" "users_role_enum"
    `);
    // The account and the business own the subscription: when they go, the
    // subscription goes with them. A device of somebody who left the
    // business must not keep receiving the notices of the business.
    await queryRunner.query(`
      ALTER TABLE "push_subscriptions" ADD CONSTRAINT "FK_push_subscriptions_userId"
        FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE
    `);
    await queryRunner.query(`
      ALTER TABLE "push_subscriptions" ADD CONSTRAINT "FK_push_subscriptions_businessId"
        FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE
    `);
    // The notice of a new order reads the subscriptions of a business.
    await queryRunner.query(`
      CREATE INDEX "IDX_push_subscriptions_businessId" ON "push_subscriptions" ("businessId")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_push_subscriptions_businessId"`,
    );
    await queryRunner.query(
      `ALTER TABLE IF EXISTS "push_subscriptions" DROP CONSTRAINT IF EXISTS "FK_push_subscriptions_businessId"`,
    );
    await queryRunner.query(
      `ALTER TABLE IF EXISTS "push_subscriptions" DROP CONSTRAINT IF EXISTS "FK_push_subscriptions_userId"`,
    );
    await queryRunner.query(
      `ALTER TABLE IF EXISTS "push_subscriptions" DROP COLUMN IF EXISTS "role"`,
    );
    await queryRunner.query(
      `ALTER TABLE IF EXISTS "push_subscriptions" DROP COLUMN IF EXISTS "businessId"`,
    );
    await queryRunner.query(
      `ALTER TABLE IF EXISTS "push_subscriptions" DROP COLUMN IF EXISTS "userId"`,
    );
  }
}
