import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The purchase as a document.
 *
 * A visit to the supplier is one document: a header with N lines of
 * ingredients, the day it happened, who it was bought from and what it cost.
 * Before this migration every purchase was a loose line, so a visit was
 * N different records and there was nowhere to see what was bought.
 *
 * - `suppliers` is the catalog of the shops the business buys from. The name
 *   is unique without distinguishing upper and lower case: "Panadería" and
 *   "panaderia" are the same shop.
 * - `purchase_orders` is the header of a purchase: the day, the supplier
 *   (optional), the notes and who registered it.
 * - `ingredient_purchases` gains the header it belongs to and the supplier
 *   of the catalog. The text of the supplier stays: it is the name of the
 *   shop the day of the purchase, the snapshot of the catalog.
 *
 * Every old purchase gets a header of its own, with a single line: no
 * purchase is left without one.
 */
export class Purchases1700000021000 implements MigrationInterface {
  name = 'Purchases1700000021000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "suppliers" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "name" varchar(120) NOT NULL,
        "phone" varchar(30),
        "notes" text,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_suppliers_id" PRIMARY KEY ("id")
      )
    `);
    // The name of a supplier is unique without case mattering. The index is
    // on the expression, not on the column: a plain unique index would let
    // "Panadería" and "panaderia" live together.
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_suppliers_name_lower" ON "suppliers" (lower("name"))
    `);

    await queryRunner.query(`
      CREATE TABLE "purchase_orders" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "purchasedAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "supplierId" uuid,
        "supplierName" varchar(150),
        "notes" text,
        "createdById" uuid NOT NULL,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_purchase_orders_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_purchase_orders_supplierId" FOREIGN KEY ("supplierId")
          REFERENCES "suppliers"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_purchase_orders_createdById" FOREIGN KEY ("createdById")
          REFERENCES "users"("id") ON DELETE RESTRICT
      )
    `);
    // The list of the purchases is read by day and by supplier.
    await queryRunner.query(`
      CREATE INDEX "IDX_purchase_orders_purchasedAt" ON "purchase_orders" ("purchasedAt")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_purchase_orders_supplierId" ON "purchase_orders" ("supplierId")
    `);

    await queryRunner.query(`
      ALTER TABLE "ingredient_purchases" ADD COLUMN "purchaseOrderId" uuid
    `);
    await queryRunner.query(`
      ALTER TABLE "ingredient_purchases" ADD COLUMN "supplierId" uuid
    `);

    // The backfill: every old purchase becomes a header with a single line.
    //
    // The temporary column carries the id of the line the header belongs to,
    // so the link is exact and does not depend on the day, the supplier or
    // the author of the purchase (which can be repeated).
    await queryRunner.query(`
      ALTER TABLE "purchase_orders" ADD COLUMN "tmpPurchaseId" uuid
    `);
    await queryRunner.query(`
      INSERT INTO "purchase_orders" ("purchasedAt", "supplierName", "createdById", "tmpPurchaseId")
      SELECT "purchasedAt", "supplier", "createdById", "id" FROM "ingredient_purchases"
    `);
    await queryRunner.query(`
      WITH "link" AS (
        SELECT "id" AS "purchaseOrderId", "tmpPurchaseId" AS "purchaseId"
        FROM "purchase_orders"
        WHERE "tmpPurchaseId" IS NOT NULL
      )
      UPDATE "ingredient_purchases" ip
      SET "purchaseOrderId" = "link"."purchaseOrderId"
      FROM "link"
      WHERE "link"."purchaseId" = ip."id"
    `);
    await queryRunner.query(`
      ALTER TABLE "purchase_orders" DROP COLUMN "tmpPurchaseId"
    `);

    // Now that every line has a header, the column is not optional any more.
    await queryRunner.query(`
      ALTER TABLE "ingredient_purchases" ALTER COLUMN "purchaseOrderId" SET NOT NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "ingredient_purchases"
      ADD CONSTRAINT "FK_ingredient_purchases_purchaseOrderId" FOREIGN KEY ("purchaseOrderId")
        REFERENCES "purchase_orders"("id") ON DELETE CASCADE
    `);
    await queryRunner.query(`
      ALTER TABLE "ingredient_purchases"
      ADD CONSTRAINT "FK_ingredient_purchases_supplierId" FOREIGN KEY ("supplierId")
        REFERENCES "suppliers"("id") ON DELETE SET NULL
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_ingredient_purchases_purchaseOrderId" ON "ingredient_purchases" ("purchaseOrderId")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_ingredient_purchases_supplierId" ON "ingredient_purchases" ("supplierId")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "ingredient_purchases" DROP CONSTRAINT IF EXISTS "FK_ingredient_purchases_supplierId"
    `);
    await queryRunner.query(`
      ALTER TABLE "ingredient_purchases" DROP CONSTRAINT IF EXISTS "FK_ingredient_purchases_purchaseOrderId"
    `);
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_ingredient_purchases_supplierId"
    `);
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_ingredient_purchases_purchaseOrderId"
    `);
    await queryRunner.query(`
      ALTER TABLE "ingredient_purchases" DROP COLUMN IF EXISTS "supplierId"
    `);
    await queryRunner.query(`
      ALTER TABLE "ingredient_purchases" DROP COLUMN IF EXISTS "purchaseOrderId"
    `);
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_purchase_orders_supplierId"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_purchase_orders_purchasedAt"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "purchase_orders"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_suppliers_name_lower"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "suppliers"`);
  }
}
