import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The production of the business, by batches.
 *
 * A bakery sells what it elaborates: "I made twelve cakes, they expire on
 * Friday". That is what this migration models.
 *
 * - `production_batches` is one elaboration: the product, how many units,
 *   when it was made (`producedAt`) and when it expires (`expiresAt`).
 * - `order_batch_allocations` is the reservation of the units of a batch
 *   for an order. One order can touch several batches, so there is one row
 *   per batch. The reservation is what keeps the catalog from promising
 *   more than what was made.
 * - `products.stockTracked` says whether the product is sold from its
 *   batches or not: the control of the stock is per product, because not
 *   everything in the catalog is production (paper napkins are not).
 * - `recipes.shelfLifeDays` is the useful life of what the recipe makes,
 *   in days: it is the default expiration of the batches made with it.
 */
export class ProductionBatches1700000015000 implements MigrationInterface {
  name = 'ProductionBatches1700000015000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "production_batches" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "businessId" uuid NOT NULL,
        "productId" uuid NOT NULL,
        "quantity" int NOT NULL,
        "producedAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "createdById" uuid NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_production_batches_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_production_batches_productId" FOREIGN KEY ("productId")
          REFERENCES "products"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_production_batches_businessId" FOREIGN KEY ("businessId")
          REFERENCES "businesses"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_production_batches_createdById" FOREIGN KEY ("createdById")
          REFERENCES "users"("id") ON DELETE RESTRICT
      )
    `);
    // The panel lists the batches of a product, and the catalog asks for
    // the ones that are still good: the index follows both access paths.
    await queryRunner.query(`
      CREATE INDEX "IDX_production_batches_productId"
      ON "production_batches" ("productId")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_production_batches_expiresAt"
      ON "production_batches" ("expiresAt")
    `);

    await queryRunner.query(`
      CREATE TABLE "order_batch_allocations" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "orderId" uuid NOT NULL,
        "batchId" uuid NOT NULL,
        "quantity" int NOT NULL,
        "delivered" boolean NOT NULL DEFAULT false,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_order_batch_allocations_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_order_batch_allocations_orderId" FOREIGN KEY ("orderId")
          REFERENCES "orders"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_order_batch_allocations_batchId" FOREIGN KEY ("batchId")
          REFERENCES "production_batches"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_order_batch_allocations_orderId"
      ON "order_batch_allocations" ("orderId")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_order_batch_allocations_batchId"
      ON "order_batch_allocations" ("batchId")
    `);

    // The control of the stock is per product and starts off: the catalog
    // that already exists keeps working as it does today.
    await queryRunner.query(`
      ALTER TABLE "products"
      ADD COLUMN "stockTracked" boolean NOT NULL DEFAULT false
    `);

    // The useful life of what the recipe makes, in days. It is the default
    // expiration of the batches made with it.
    await queryRunner.query(`
      ALTER TABLE "recipes" ADD COLUMN "shelfLifeDays" int
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "recipes" DROP COLUMN IF EXISTS "shelfLifeDays"`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" DROP COLUMN IF EXISTS "stockTracked"`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_order_batch_allocations_batchId"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_order_batch_allocations_orderId"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "order_batch_allocations"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_production_batches_expiresAt"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_production_batches_productId"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "production_batches"`);
  }
}
