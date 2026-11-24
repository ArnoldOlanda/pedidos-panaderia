import { Purchases1700000021000 } from '../../database/migrations/1700000021000-Purchases';

/**
 * The migration that turns the loose purchase into a document.
 *
 * A purchase is a header with its lines: the table of the suppliers is the
 * catalog of the shops the business buys from, and every old purchase gets
 * its own header so that no purchase is left without one.
 */
describe('Purchases1700000021000', () => {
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

  it('creates the catalog of the suppliers', async () => {
    const { queries, queryRunner } = runner();

    await new Purchases1700000021000().up(queryRunner);

    const sql = queries.join('\n');
    for (const piece of [
      'CREATE TABLE "suppliers"',
      '"name" varchar(120) NOT NULL',
      '"phone" varchar(30)',
      '"notes" text',
      '"createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()',
      '"updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()',
      'CONSTRAINT "PK_suppliers_id" PRIMARY KEY ("id")',
      'CREATE UNIQUE INDEX "UQ_suppliers_name_lower" ON "suppliers" (lower("name"))',
    ]) {
      expect(sql).toContain(piece);
    }
  });

  it('creates the headers of the purchases', async () => {
    const { queries, queryRunner } = runner();

    await new Purchases1700000021000().up(queryRunner);

    const sql = queries.join('\n');
    for (const piece of [
      'CREATE TABLE "purchase_orders"',
      '"purchasedAt" TIMESTAMP WITH TIME ZONE NOT NULL',
      '"supplierId" uuid',
      '"supplierName" varchar(150)',
      '"notes" text',
      '"createdById" uuid NOT NULL',
      'CONSTRAINT "PK_purchase_orders_id" PRIMARY KEY ("id")',
      'CONSTRAINT "FK_purchase_orders_supplierId"',
      'ON DELETE SET NULL',
      'CONSTRAINT "FK_purchase_orders_createdById"',
      'ON DELETE RESTRICT',
      'CREATE INDEX "IDX_purchase_orders_purchasedAt"',
      'CREATE INDEX "IDX_purchase_orders_supplierId"',
    ]) {
      expect(sql).toContain(piece);
    }
  });

  it('links every line to a header and keeps the supplier of the line', async () => {
    const { queries, queryRunner } = runner();

    await new Purchases1700000021000().up(queryRunner);

    const sql = queries.join('\n');
    expect(sql).toContain(
      'ALTER TABLE "ingredient_purchases" ADD COLUMN "purchaseOrderId" uuid',
    );
    expect(sql).toContain(
      'ALTER TABLE "ingredient_purchases" ADD COLUMN "supplierId" uuid',
    );
    expect(sql).toContain(
      'ALTER TABLE "ingredient_purchases" ALTER COLUMN "purchaseOrderId" SET NOT NULL',
    );
    expect(sql).toContain(
      'CONSTRAINT "FK_ingredient_purchases_purchaseOrderId"',
    );
    expect(sql).toContain('ON DELETE CASCADE');
    expect(sql).toContain('CONSTRAINT "FK_ingredient_purchases_supplierId"');
    // The text of the line stays: it is the name of the supplier the day of
    // the purchase, the snapshot of the catalog.
    expect(sql).not.toContain('DROP COLUMN "supplier"');
  });

  it('gives every old purchase its own header', async () => {
    const { queries, queryRunner } = runner();

    await new Purchases1700000021000().up(queryRunner);

    const sql = queries.join('\n');
    // The headers are inserted with the id of the line they belong to, the
    // lines are linked to them and the temporary column is dropped.
    expect(sql).toContain(
      'INSERT INTO "purchase_orders" ("purchasedAt", "supplierName", "createdById", "tmpPurchaseId")',
    );
    expect(sql).toContain(
      'SELECT "purchasedAt", "supplier", "createdById", "id" FROM "ingredient_purchases"',
    );
    expect(sql).toContain('UPDATE "ingredient_purchases"');
    expect(sql).toContain(
      'ALTER TABLE "purchase_orders" DROP COLUMN "tmpPurchaseId"',
    );
  });

  it('puts the schema back when it is reverted', async () => {
    const { queries, queryRunner } = runner();

    await new Purchases1700000021000().down(queryRunner);

    const sql = queries.join('\n');
    for (const piece of [
      'ALTER TABLE "ingredient_purchases" DROP COLUMN IF EXISTS "purchaseOrderId"',
      'ALTER TABLE "ingredient_purchases" DROP COLUMN IF EXISTS "supplierId"',
      'DROP TABLE IF EXISTS "purchase_orders"',
      'DROP TABLE IF EXISTS "suppliers"',
    ]) {
      expect(sql).toContain(piece);
    }
    // The revert is symmetrical: the columns of the line go back to what
    // they were before the migration.
    expect(sql).not.toContain('DROP COLUMN "supplier"');
  });
});
