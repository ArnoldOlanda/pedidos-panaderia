import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The permanent catalog of the business.
 *
 * The "product of the day" is gone: a product is a permanent entry of the
 * catalog, and what changes is its visibility.
 *
 * - `products.visibility` replaces the `closed` flag and the closing time:
 *   `VISIBLE` (in the catalog, orderable), `HIDDEN` (out of the public
 *   catalog, in the panel) and `SOLD_OUT` (in the catalog, marked as
 *   exhausted, not orderable).
 * - `products.availableDate` and `products.closesAt` disappear: there is no
 *   daily closing anymore, and with it the `AutoCloseService` that closed
 *   the products every five minutes.
 * - `orders.unitPrice` and `orders.productName` are the snapshot of what
 *   the buyer was offered: the catalog price moves with the recipe, but the
 *   price of an order already placed does not.
 */
export class PermanentCatalog1700000014000 implements MigrationInterface {
  name = 'PermanentCatalog1700000014000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "products_visibility_enum" AS ENUM ('VISIBLE', 'HIDDEN', 'SOLD_OUT')
    `);
    await queryRunner.query(`
      ALTER TABLE "products"
      ADD COLUMN "visibility" "products_visibility_enum" NOT NULL DEFAULT 'VISIBLE'
    `);

    // The snapshot of the order: the price and the name the buyer was
    // offered. The backfill uses the price and the name the product has
    // today, which is what the historical orders were made with.
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN "unitPrice" double precision`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN "productName" varchar(200)`,
    );
    await queryRunner.query(`
      UPDATE "orders" o
      SET "unitPrice" = p.price, "productName" = p.name
      FROM "products" p
      WHERE o."productId" = p.id
    `);

    const withoutSnapshot = await queryRunner.query(`
      SELECT COUNT(*)::int AS count FROM "orders"
      WHERE "unitPrice" IS NULL OR "productName" IS NULL
    `);
    const orphans = Number(withoutSnapshot?.[0]?.count ?? 0);
    if (orphans > 0) {
      throw new Error(
        `Cannot apply PermanentCatalog: ${orphans} order(s) have no price ` +
          `snapshot. Delete the orphan orders first.`,
      );
    }

    await queryRunner.query(
      `ALTER TABLE "orders" ALTER COLUMN "unitPrice" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ALTER COLUMN "productName" SET NOT NULL`,
    );

    // The panel lists the catalog of the business, and the public catalog
    // filters by visibility: the index follows that access path.
    await queryRunner.query(`
      CREATE INDEX "IDX_products_visibility" ON "products" ("visibility")
    `);

    // The daily close is gone: there is no closing time to index anymore.
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_products_availableDate"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_products_closesAt"`);
    await queryRunner.query(`ALTER TABLE "products" DROP COLUMN "availableDate"`);
    await queryRunner.query(`ALTER TABLE "products" DROP COLUMN "closesAt"`);
    await queryRunner.query(`ALTER TABLE "products" DROP COLUMN "closed"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "products"
      ADD COLUMN "availableDate" varchar NOT NULL DEFAULT CURRENT_DATE
    `);
    await queryRunner.query(`
      ALTER TABLE "products"
      ADD COLUMN "closesAt" TIMESTAMP NOT NULL DEFAULT now()
    `);
    await queryRunner.query(
      `ALTER TABLE "products" ADD COLUMN "closed" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(`
      UPDATE "products" SET "closed" = ("visibility" = 'SOLD_OUT')
    `);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_products_visibility"`);
    await queryRunner.query(
      `ALTER TABLE "products" DROP COLUMN IF EXISTS "visibility"`,
    );
    await queryRunner.query(`DROP TYPE IF EXISTS "products_visibility_enum"`);

    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN IF EXISTS "productName"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN IF EXISTS "unitPrice"`,
    );
  }
}
