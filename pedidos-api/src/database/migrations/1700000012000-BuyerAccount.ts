import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The account of the buyer:
 *
 * - `users.emailVerifiedAt` says that the buyer confirmed the address of the
 *   account. It is nullable: an account without it exists and can browse the
 *   catalog, but it cannot order.
 * - `email_verifications` holds the links of the confirmation. Only the hash
 *   of the token is stored (the same pattern as the password reset tokens),
 *   and `usedAt` makes the link single-use.
 * - `orders.buyerId` ties the order to the account of the buyer. It is
 *   nullable (the historical orders have no account) and it is set to null
 *   when the account is deleted: the order stays, the business still sees
 *   it.
 * - `orders.buyerPhone`, `orders.buyerAddress` and `orders.buyerNote` are
 *   the snapshot of the contact data of the day of the order.
 * - `orders.buyerDni` and `orders.buyerCarrera` are not asked anymore and
 *   they are not written: the columns stay (the history is intact) and they
 *   become nullable. `buyerApellidos` goes the same way, because the
 *   snapshot of the new orders carries one name.
 */
export class BuyerAccount1700000012000 implements MigrationInterface {
  name = 'BuyerAccount1700000012000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN "emailVerifiedAt" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN "phone" varchar(32)`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN "address" varchar(255)`,
    );

    await queryRunner.query(`
      CREATE TABLE "email_verifications" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "email" varchar(254) NOT NULL,
        "tokenHash" varchar(128) NOT NULL,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "usedAt" TIMESTAMP WITH TIME ZONE,
        "userId" uuid NOT NULL,
        CONSTRAINT "PK_email_verifications_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_email_verifications_tokenHash" UNIQUE ("tokenHash")
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_email_verifications_userId"
      ON "email_verifications" ("userId")
    `);
    await queryRunner.query(`
      ALTER TABLE "email_verifications"
      ADD CONSTRAINT "FK_email_verifications_userId"
      FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE
    `);

    await queryRunner.query(`ALTER TABLE "orders" ADD COLUMN "buyerId" uuid`);
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN "buyerPhone" varchar(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN "buyerAddress" varchar(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN "buyerNote" varchar(500)`,
    );

    // The historical orders have no contact data: they get an empty one
    // instead of a null, because the column of the new orders is not
    // nullable.
    await queryRunner.query(
      `UPDATE "orders" SET "buyerPhone" = '' WHERE "buyerPhone" IS NULL`,
    );
    await queryRunner.query(
      `UPDATE "orders" SET "buyerAddress" = '' WHERE "buyerAddress" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ALTER COLUMN "buyerPhone" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ALTER COLUMN "buyerAddress" SET NOT NULL`,
    );

    // The legacy identifiers of the course era are not written anymore.
    await queryRunner.query(
      `ALTER TABLE "orders" ALTER COLUMN "buyerDni" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ALTER COLUMN "buyerApellidos" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ALTER COLUMN "buyerCarrera" DROP NOT NULL`,
    );

    // The device is optional: the push needs it, but an order without a
    // device is still an order.
    await queryRunner.query(
      `ALTER TABLE "orders" ALTER COLUMN "buyerDeviceId" DROP NOT NULL`,
    );

    await queryRunner.query(`
      CREATE INDEX "IDX_orders_buyerId" ON "orders" ("buyerId")
    `);
    await queryRunner.query(`
      ALTER TABLE "orders"
      ADD CONSTRAINT "FK_orders_buyerId"
      FOREIGN KEY ("buyerId") REFERENCES "users"("id") ON DELETE SET NULL
    `);

    // The lookup of orders by DNI is gone, so the index of that column is
    // dead weight. The column itself stays: the history is intact.
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_orders_buyerDni"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_orders_buyerDni" ON "orders" ("buyerDni")
    `);

    await queryRunner.query(
      `ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "FK_orders_buyerId"`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_orders_buyerId"`);

    await queryRunner.query(
      `ALTER TABLE "orders" ALTER COLUMN "buyerDeviceId" SET NOT NULL`,
    );
    await queryRunner.query(
      `UPDATE "orders" SET "buyerDeviceId" = '00000000-0000-0000-0000-000000000000' WHERE "buyerDeviceId" IS NULL`,
    );

    // The legacy identifiers come back: the orders that were placed without
    // them cannot be represented by the previous schema, so the rollback
    // stops with an explicit message instead of losing them.
    const rows = await queryRunner.query(`
      SELECT COUNT(*)::int AS count FROM "orders"
      WHERE "buyerDni" IS NULL OR "buyerApellidos" IS NULL OR "buyerCarrera" IS NULL
    `);
    const withoutLegacy = Number(rows?.[0]?.count ?? 0);
    if (withoutLegacy > 0) {
      throw new Error(
        `Cannot roll back BuyerAccount: ${withoutLegacy} order(s) have no ` +
          `DNI, apellidos or carrera. Delete those rows first if the old ` +
          `schema is really needed.`,
      );
    }

    await queryRunner.query(
      `ALTER TABLE "orders" ALTER COLUMN "buyerDni" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ALTER COLUMN "buyerApellidos" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ALTER COLUMN "buyerCarrera" SET NOT NULL`,
    );

    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN IF EXISTS "buyerNote"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN IF EXISTS "buyerAddress"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN IF EXISTS "buyerPhone"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN IF EXISTS "buyerId"`,
    );

    await queryRunner.query(
      `ALTER TABLE "email_verifications" DROP CONSTRAINT IF EXISTS "FK_email_verifications_userId"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_email_verifications_userId"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "email_verifications"`);

    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "emailVerifiedAt"`,
    );
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "address"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "phone"`);
  }
}
