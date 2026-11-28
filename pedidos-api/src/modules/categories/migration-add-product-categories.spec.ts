import { AddProductCategories1700000025000 } from '../../database/migrations/1700000025000-AddProductCategories';

/**
 * The migration that adds the categories of the products.
 *
 * The catalog gains its second axis: the group a product belongs to. The
 * column is nullable and the foreign key leaves the product in the catalog
 * when its category is removed.
 */
describe('AddProductCategories1700000025000', () => {
  const runner = () => {
    const queries: string[] = [];
    return {
      queries,
      queryRunner: {
        query: async (sql: string) => {
          queries.push(sql);
        },
      } as never,
    };
  };

  it('creates the catalog of the categories', async () => {
    const { queries, queryRunner } = runner();

    await new AddProductCategories1700000025000().up(queryRunner);

    const sql = queries.join('\n');
    for (const piece of [
      'CREATE TABLE "product_categories"',
      '"name" varchar(80) NOT NULL',
      '"slug" varchar(120) NOT NULL',
      '"position" integer NOT NULL DEFAULT 0',
      'CONSTRAINT "PK_product_categories_id" PRIMARY KEY ("id")',
      'CREATE UNIQUE INDEX "UQ_product_categories_name_lower" ON "product_categories" (lower("name"))',
      'CREATE UNIQUE INDEX "UQ_product_categories_slug" ON "product_categories" ("slug")',
    ]) {
      expect(sql).toContain(piece);
    }
  });

  it('gives the products a nullable category that survives its removal', async () => {
    const { queries, queryRunner } = runner();

    await new AddProductCategories1700000025000().up(queryRunner);

    const sql = queries.join('\n');
    for (const piece of [
      'ALTER TABLE "products" ADD COLUMN "categoryId" uuid',
      'CONSTRAINT "FK_products_categoryId"',
      'ON DELETE SET NULL',
      'CREATE INDEX "IDX_products_categoryId" ON "products" ("categoryId")',
    ]) {
      expect(sql).toContain(piece);
    }
  });

  it('takes the category away when it is reverted', async () => {
    const { queries, queryRunner } = runner();

    await new AddProductCategories1700000025000().down(queryRunner);

    const sql = queries.join('\n');
    for (const piece of [
      'DROP TABLE IF EXISTS "product_categories"',
      'ALTER TABLE IF EXISTS "products" DROP COLUMN IF EXISTS "categoryId"',
      'ALTER TABLE IF EXISTS "products" DROP CONSTRAINT IF EXISTS "FK_products_categoryId"',
    ]) {
      expect(sql).toContain(piece);
    }
  });
});
