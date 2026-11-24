import { WasteCountsFifo1700000023000 } from '../../database/migrations/1700000023000-WasteCountsFifo';

/**
 * The migration that gives the stock its lots.
 *
 * The stock becomes a pool of purchase lots (the oldest leaves first) and
 * the history is split by fifo: every old consumption knows what it cost and
 * every old purchase knows what is left of it.
 */
describe('WasteCountsFifo1700000023000', () => {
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

  it('gives the purchases their remaining and the consumptions their cost', async () => {
    const { queries, queryRunner } = runner();

    await new WasteCountsFifo1700000023000().up(queryRunner);

    const sql = queries.join('\n');
    expect(sql).toContain(
      'ALTER TABLE "ingredient_purchases" ADD COLUMN "remainingQuantity" double precision NOT NULL DEFAULT 0',
    );
    expect(sql).toContain(
      'ALTER TABLE "ingredient_consumptions" ADD COLUMN "unitCost" double precision NOT NULL DEFAULT 0',
    );
  });

  it('creates the tables of the waste, the counts and the written off batches', async () => {
    const { queries, queryRunner } = runner();

    await new WasteCountsFifo1700000023000().up(queryRunner);

    const sql = queries.join('\n');
    for (const piece of [
      'CREATE TABLE "ingredient_wastes"',
      '"quantity" double precision NOT NULL',
      '"unitCost" double precision NOT NULL',
      '"reason" varchar(60) NOT NULL',
      'CREATE TABLE "inventory_counts"',
      '"countedAt" TIMESTAMP WITH TIME ZONE NOT NULL',
      'CREATE TABLE "ingredient_adjustments"',
      '"countedQuantity" double precision NOT NULL',
      '"systemQuantity" double precision NOT NULL',
      '"difference" double precision NOT NULL',
      'CREATE TABLE "production_batch_wastes"',
      '"realCost" double precision NOT NULL',
    ]) {
      expect(sql).toContain(piece);
    }
  });

  it('splits the history by fifo', async () => {
    const { queries, queryRunner } = runner();

    await new WasteCountsFifo1700000023000().up(queryRunner);

    const sql = queries.join('\n');
    // The lots are taken from the oldest to the newest.
    expect(sql).toContain('array_agg(quantity ORDER BY "purchasedAt", id)');
    expect(sql).toContain('FROM ingredient_purchases');
    expect(sql).toContain('FROM ingredient_consumptions');
    expect(sql).toContain('UPDATE ingredient_consumptions');
    expect(sql).toContain('UPDATE ingredient_purchases');
    expect(sql).toContain('SET "remainingQuantity" = lot_left[i]');
  });

  it('puts the schema back when it is reverted', async () => {
    const { queries, queryRunner } = runner();

    await new WasteCountsFifo1700000023000().down(queryRunner);

    const sql = queries.join('\n');
    for (const piece of [
      'DROP TABLE IF EXISTS "ingredient_wastes"',
      'DROP TABLE IF EXISTS "inventory_counts"',
      'DROP TABLE IF EXISTS "ingredient_adjustments"',
      'DROP TABLE IF EXISTS "production_batch_wastes"',
      'ALTER TABLE "ingredient_consumptions" DROP COLUMN IF EXISTS "unitCost"',
      'ALTER TABLE "ingredient_purchases" DROP COLUMN IF EXISTS "remainingQuantity"',
    ]) {
      expect(sql).toContain(piece);
    }
  });
});
