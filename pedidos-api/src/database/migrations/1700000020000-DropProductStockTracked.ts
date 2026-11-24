import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Drops the stock control flag of the product.
 *
 * The flag said whether the product was sold from its production batches.
 * Every product is sold that way now: the batches are what the business
 * produced, and what is not produced is not sold. The column is dropped, so
 * the older version of the data (products sold without stock) does not
 * survive the migration.
 */
export class DropProductStockTracked1700000020000 implements MigrationInterface {
  name = 'DropProductStockTracked1700000020000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "products" DROP COLUMN IF EXISTS "stockTracked"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "products" ADD COLUMN "stockTracked" boolean NOT NULL DEFAULT false`,
    );
  }
}
