import { DropProductStockTracked1700000020000 } from '../../database/migrations/1700000020000-DropProductStockTracked';

/**
 * The migration that takes the stock control flag of the product away.
 *
 * The flag only said whether the product was sold from its production
 * batches. Every product is sold that way now, so the column is dropped and
 * the revert puts it back, empty of meaning.
 */
describe('DropProductStockTracked1700000020000', () => {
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

  it('drops the column of the stock control', async () => {
    const { queries, queryRunner } = runner();

    await new DropProductStockTracked1700000020000().up(queryRunner);

    expect(queries.join(' ')).toContain(
      'ALTER TABLE "products" DROP COLUMN IF EXISTS "stockTracked"',
    );
  });

  it('puts the column back when the migration is reverted', async () => {
    const { queries, queryRunner } = runner();

    await new DropProductStockTracked1700000020000().down(queryRunner);

    expect(queries.join(' ')).toContain(
      'ALTER TABLE "products" ADD COLUMN "stockTracked" boolean NOT NULL DEFAULT false',
    );
  });
});
