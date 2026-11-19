import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The inventory of the ingredients.
 *
 * A bakery buys what it uses: the stock of an ingredient is what was bought
 * minus what was used, and the price of the ingredient is the last one that
 * was paid. That price is what the recipes cost, and what the products are
 * sold for.
 *
 * - `ingredient_purchases` is a purchase to a supplier: how much, at what
 *   price, when and from whom. The quantities are stored in the **usage
 *   unit** of the ingredient, the same unit the recipes use.
 * - `ingredient_consumptions` is what a production batch took: the batch is
 *   the one that consumed it, so deleting the batch gives the stock back.
 * - `ingredients.stockTracked` says whether the ingredient is counted at
 *   all: not every ingredient is weighed (a pinch of salt is not), and
 *   turning the count on without a first purchase would block production.
 */
export class Inventory1700000016000 implements MigrationInterface {
  name = 'Inventory1700000016000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "ingredient_purchases" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "ingredientId" uuid NOT NULL,
        "quantity" double precision NOT NULL,
        "unitPrice" double precision NOT NULL,
        "purchasedAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "supplier" varchar(150),
        "createdById" uuid NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_ingredient_purchases_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_ingredient_purchases_ingredientId" FOREIGN KEY ("ingredientId")
          REFERENCES "ingredients"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_ingredient_purchases_createdById" FOREIGN KEY ("createdById")
          REFERENCES "users"("id") ON DELETE RESTRICT
      )
    `);
    // The panel lists the purchases of an ingredient, and the stock sums
    // them: the index follows that access path.
    await queryRunner.query(`
      CREATE INDEX "IDX_ingredient_purchases_ingredientId"
      ON "ingredient_purchases" ("ingredientId")
    `);

    await queryRunner.query(`
      CREATE TABLE "ingredient_consumptions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "batchId" uuid NOT NULL,
        "ingredientId" uuid NOT NULL,
        "quantity" double precision NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_ingredient_consumptions_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_ingredient_consumptions_batchId" FOREIGN KEY ("batchId")
          REFERENCES "production_batches"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_ingredient_consumptions_ingredientId" FOREIGN KEY ("ingredientId")
          REFERENCES "ingredients"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_ingredient_consumptions_batchId"
      ON "ingredient_consumptions" ("batchId")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_ingredient_consumptions_ingredientId"
      ON "ingredient_consumptions" ("ingredientId")
    `);

    // The count of the stock is per ingredient and starts off.
    await queryRunner.query(`
      ALTER TABLE "ingredients"
      ADD COLUMN "stockTracked" boolean NOT NULL DEFAULT false
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "ingredients" DROP COLUMN IF EXISTS "stockTracked"`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_ingredient_consumptions_ingredientId"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_ingredient_consumptions_batchId"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ingredient_consumptions"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_ingredient_purchases_ingredientId"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ingredient_purchases"`);
  }
}
