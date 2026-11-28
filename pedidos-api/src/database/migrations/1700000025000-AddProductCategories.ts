import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The categories of the products.
 *
 * Until now the catalog had only one axis: whether a product is visible,
 * hidden or exhausted. This migration adds the other one: the group a
 * product belongs to.
 *
 * - `product_categories` is the catalog of the groups: the name (unique
 *   without case mattering), the slug that the public catalog uses in the
 *   URL of the filter, and the place of the category in the catalog.
 * - `products` gains `categoryId`, which is nullable: a product without a
 *   category is a normal product, not a broken one.
 *
 * The foreign key is `ON DELETE SET NULL`: removing a category leaves its
 * products in the catalog, without a group. Nothing is deleted and no row
 * is rewritten.
 */
export class AddProductCategories1700000025000 implements MigrationInterface {
  name = 'AddProductCategories1700000025000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "product_categories" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "name" varchar(80) NOT NULL,
        "slug" varchar(120) NOT NULL,
        "position" integer NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_product_categories_id" PRIMARY KEY ("id")
      )
    `);
    // The name of a category is unique without case mattering. The index is
    // on the expression, not on the column: a plain unique index would let
    // "Panadería" and "panaderia" live together.
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_product_categories_name_lower" ON "product_categories" (lower("name"))
    `);
    // The slug is what the public catalog filters by, so it has to be
    // unique on its own: two different names can be written the same way
    // once the accents are gone.
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_product_categories_slug" ON "product_categories" ("slug")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_product_categories_position" ON "product_categories" ("position")
    `);

    await queryRunner.query(`
      ALTER TABLE "products" ADD COLUMN "categoryId" uuid
    `);
    // The product survives the category: it is left without a group.
    await queryRunner.query(`
      ALTER TABLE "products" ADD CONSTRAINT "FK_products_categoryId"
        FOREIGN KEY ("categoryId") REFERENCES "product_categories"("id") ON DELETE SET NULL
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_products_categoryId" ON "products" ("categoryId")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_products_categoryId"`,
    );
    await queryRunner.query(
      `ALTER TABLE IF EXISTS "products" DROP CONSTRAINT IF EXISTS "FK_products_categoryId"`,
    );
    await queryRunner.query(
      `ALTER TABLE IF EXISTS "products" DROP COLUMN IF EXISTS "categoryId"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_product_categories_position"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_product_categories_slug"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_product_categories_name_lower"`,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS "product_categories"`,
    );
  }
}
