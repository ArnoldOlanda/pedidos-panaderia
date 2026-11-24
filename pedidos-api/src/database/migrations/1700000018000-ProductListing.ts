import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The listing of a product: its photograph and its description.
 *
 * The catalog is permanent and the public view is a storefront: a product
 * without a photograph and without a description is a line of text. These two
 * columns are what the public view shows.
 *
 * - `imageUrl` is a **URL**, not an uploaded file: the panel offers the
 *   photographs of the starter set and accepts any URL of its own. Uploading
 *   files is a different delivery (storage, buckets, cleanup).
 * - `description` is plain text, up to a thousand characters. It is not HTML.
 *
 * The migration is **additive**: it adds two nullable columns and does not
 * touch the rows that are already there. A product without a photograph keeps
 * working: the public view shows the brand mark in its place.
 */
export class ProductListing1700000018000 implements MigrationInterface {
  name = 'ProductListing1700000018000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "products"
      ADD COLUMN IF NOT EXISTS "imageUrl" varchar(500)
    `);
    await queryRunner.query(`
      ALTER TABLE "products"
      ADD COLUMN IF NOT EXISTS "description" text
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "products"
      DROP COLUMN IF EXISTS "description"
    `);
    await queryRunner.query(`
      ALTER TABLE "products"
      DROP COLUMN IF EXISTS "imageUrl"
    `);
  }
}
