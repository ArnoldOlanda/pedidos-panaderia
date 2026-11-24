import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The waste, the counts and the fifo.
 *
 * Until now the stock was a difference (what was bought minus what was used)
 * and the cost of what was used was the price of the ingredient today. That
 * number is a lie when the price moves: the flour that was baked last week
 * was not bought at today's price.
 *
 * - `ingredient_purchases.remainingQuantity` is how much of that purchase is
 *   still in the store. It is the **lot**: the stock is a pool of lots, and
 *   the oldest one is the first that leaves.
 * - `ingredient_consumptions.unitCost` is what one usage unit of that
 *   consumption really cost: the weighted average of the lots it took.
 * - `ingredient_wastes` is the material that was thrown away.
 * - `inventory_counts` and `ingredient_adjustments` are the physical count and
 *   the difference it found.
 * - `production_batch_wastes` is the production that was written off.
 *
 * The history is not left behind: the old purchases and consumptions are
 * **split by fifo** here, so every old consumption knows what it cost and
 * every old purchase knows what is left of it. Without that the store would
 * look empty and the real cost of the past would be zero.
 */
export class WasteCountsFifo1700000023000 implements MigrationInterface {
  name = 'WasteCountsFifo1700000023000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "ingredient_purchases" ADD COLUMN "remainingQuantity" double precision NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `ALTER TABLE "ingredient_consumptions" ADD COLUMN "unitCost" double precision NOT NULL DEFAULT 0`,
    );

    await queryRunner.query(`
      CREATE TABLE "ingredient_wastes" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "ingredientId" uuid NOT NULL,
        "quantity" double precision NOT NULL,
        "unitCost" double precision NOT NULL,
        "reason" varchar(60) NOT NULL,
        "notes" text,
        "createdById" uuid NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_ingredient_wastes_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_ingredient_wastes_ingredientId" FOREIGN KEY ("ingredientId")
          REFERENCES "ingredients"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_ingredient_wastes_createdById" FOREIGN KEY ("createdById")
          REFERENCES "users"("id") ON DELETE RESTRICT
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_ingredient_wastes_ingredientId" ON "ingredient_wastes" ("ingredientId")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_ingredient_wastes_createdAt" ON "ingredient_wastes" ("createdAt")
    `);

    await queryRunner.query(`
      CREATE TABLE "inventory_counts" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "countedAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "notes" text,
        "createdById" uuid NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_inventory_counts_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_inventory_counts_createdById" FOREIGN KEY ("createdById")
          REFERENCES "users"("id") ON DELETE RESTRICT
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "ingredient_adjustments" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "ingredientId" uuid NOT NULL,
        "countId" uuid,
        "countedQuantity" double precision NOT NULL,
        "systemQuantity" double precision NOT NULL,
        "difference" double precision NOT NULL,
        "unitCost" double precision NOT NULL,
        "totalCost" double precision NOT NULL,
        "reason" varchar(60) NOT NULL,
        "notes" text,
        "createdById" uuid NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_ingredient_adjustments_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_ingredient_adjustments_ingredientId" FOREIGN KEY ("ingredientId")
          REFERENCES "ingredients"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_ingredient_adjustments_countId" FOREIGN KEY ("countId")
          REFERENCES "inventory_counts"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_ingredient_adjustments_createdById" FOREIGN KEY ("createdById")
          REFERENCES "users"("id") ON DELETE RESTRICT
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_ingredient_adjustments_ingredientId" ON "ingredient_adjustments" ("ingredientId")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_ingredient_adjustments_countId" ON "ingredient_adjustments" ("countId")
    `);

    await queryRunner.query(`
      CREATE TABLE "production_batch_wastes" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "batchId" uuid NOT NULL,
        "quantity" int NOT NULL,
        "reason" varchar(60) NOT NULL,
        "notes" text,
        "realCost" double precision NOT NULL,
        "createdById" uuid NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_production_batch_wastes_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_production_batch_wastes_batchId" FOREIGN KEY ("batchId")
          REFERENCES "production_batches"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_production_batch_wastes_createdById" FOREIGN KEY ("createdById")
          REFERENCES "users"("id") ON DELETE RESTRICT
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_production_batch_wastes_batchId" ON "production_batch_wastes" ("batchId")
    `);

    await this.splitHistoryByFifo(queryRunner);
  }

  /**
   * Splits the old purchases and consumptions by fifo.
   *
   * The old purchases become the lots (all of them are still in the store) and
   * the old consumptions take from the oldest lot, one after the other, the
   * same way the new ones do. The cost of a consumption that finds no lot (it
   * happened before any purchase) is the price of the ingredient today: it is
   * the best guess available, and it is better than a zero.
   */
  private async splitHistoryByFifo(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      DECLARE
        ingredient RECORD;
        movement RECORD;
        lot_ids uuid[];
        lot_prices double precision[];
        lot_left double precision[];
        need double precision;
        cost_sum double precision;
        taken double precision;
        fallback double precision;
        i integer;
      BEGIN
        FOR ingredient IN
          SELECT id, "conversionFactor" AS factor, "purchasePrice" AS price
          FROM ingredients
        LOOP
          SELECT
            array_agg(id ORDER BY "purchasedAt", id),
            array_agg("unitPrice" ORDER BY "purchasedAt", id),
            array_agg(quantity ORDER BY "purchasedAt", id)
          INTO lot_ids, lot_prices, lot_left
          FROM ingredient_purchases
          WHERE "ingredientId" = ingredient.id;

          IF lot_ids IS NULL THEN
            CONTINUE;
          END IF;

          FOR movement IN
            SELECT id, quantity FROM ingredient_consumptions
            WHERE "ingredientId" = ingredient.id
            ORDER BY "createdAt", id
          LOOP
            need := movement.quantity;
            cost_sum := 0;
            taken := 0;

            FOR i IN 1..array_length(lot_ids, 1) LOOP
              EXIT WHEN need <= 0;
              IF lot_left[i] <= 0 THEN
                CONTINUE;
              END IF;
              IF need < lot_left[i] THEN
                cost_sum := cost_sum + need * lot_prices[i];
                taken := taken + need;
                lot_left[i] := lot_left[i] - need;
                need := 0;
              ELSE
                cost_sum := cost_sum + lot_left[i] * lot_prices[i];
                taken := taken + lot_left[i];
                need := need - lot_left[i];
                lot_left[i] := 0;
              END IF;
            END LOOP;

            IF need > 0 THEN
              -- No lot was left for this consumption: it happened before any
              -- purchase. It costs what the ingredient costs today.
              fallback := ingredient.price / ingredient.factor;
              IF fallback IS NULL OR fallback = 0 THEN
                fallback := 0;
              END IF;
              cost_sum := cost_sum + need * fallback;
              taken := taken + need;
            END IF;

            UPDATE ingredient_consumptions
            SET "unitCost" = CASE WHEN taken > 0 THEN cost_sum / taken ELSE 0 END
            WHERE id = movement.id;
          END LOOP;

          FOR i IN 1..array_length(lot_ids, 1) LOOP
            UPDATE ingredient_purchases
            SET "remainingQuantity" = lot_left[i]
            WHERE id = lot_ids[i];
          END LOOP;
        END LOOP;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_production_batch_wastes_batchId"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "production_batch_wastes"`);
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_ingredient_adjustments_countId"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_ingredient_adjustments_ingredientId"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "ingredient_adjustments"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "inventory_counts"`);
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_ingredient_wastes_createdAt"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_ingredient_wastes_ingredientId"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "ingredient_wastes"`);
    await queryRunner.query(
      `ALTER TABLE "ingredient_consumptions" DROP COLUMN IF EXISTS "unitCost"`,
    );
    await queryRunner.query(
      `ALTER TABLE "ingredient_purchases" DROP COLUMN IF EXISTS "remainingQuantity"`,
    );
  }
}
