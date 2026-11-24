import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The inventory of the ingredients.
 *
 * Two things change here:
 *
 * - `ingredients.minStock` is the threshold of the alert: the minimum the
 *   owner wants of each ingredient. It starts at zero: nobody counts a
 *   stock that was never counted.
 * - `ingredients.stockTracked` disappears. Every ingredient is counted from
 *   now on: the stock is what was bought minus what was used, and the
 *   production takes from it. The ingredients that were not counted keep
 *   their zero stock: there is no history of purchases nor of consumptions
 *   to convert, they simply never had one.
 */
export class Inventory1700000022000 implements MigrationInterface {
  name = 'Inventory1700000022000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "ingredients" ADD COLUMN "minStock" double precision NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `ALTER TABLE "ingredients" DROP COLUMN IF EXISTS "stockTracked"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // The interrupt comes back off: the ingredients that were not counted
    // before are not counted again.
    await queryRunner.query(
      `ALTER TABLE "ingredients" ADD COLUMN IF NOT EXISTS "stockTracked" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "ingredients" DROP COLUMN IF EXISTS "minStock"`,
    );
  }
}
