import { Inventory1700000022000 } from '../../database/migrations/1700000022000-Inventory';

/**
 * The migration that makes every ingredient counted.
 *
 * The interrupt of the stock goes away and the minimum of the owner comes
 * in its place.
 */
describe('Inventory1700000022000', () => {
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

  it('gives every ingredient a minimum', async () => {
    const { queries, queryRunner } = runner();

    await new Inventory1700000022000().up(queryRunner);

    const sql = queries.join('\n');
    expect(sql).toContain(
      'ALTER TABLE "ingredients" ADD COLUMN "minStock" double precision NOT NULL DEFAULT 0',
    );
  });

  it('takes the interrupt of the stock away', async () => {
    const { queries, queryRunner } = runner();

    await new Inventory1700000022000().up(queryRunner);

    const sql = queries.join('\n');
    expect(sql).toContain(
      'ALTER TABLE "ingredients" DROP COLUMN IF EXISTS "stockTracked"',
    );
  });

  it('puts the schema back when it is reverted', async () => {
    const { queries, queryRunner } = runner();

    await new Inventory1700000022000().down(queryRunner);

    const sql = queries.join('\n');
    // The interrupt comes back off: what was not counted before is not
    // counted again.
    expect(sql).toContain(
      'ALTER TABLE "ingredients" ADD COLUMN IF NOT EXISTS "stockTracked" boolean NOT NULL DEFAULT false',
    );
    expect(sql).toContain(
      'ALTER TABLE "ingredients" DROP COLUMN IF EXISTS "minStock"',
    );
  });
});
