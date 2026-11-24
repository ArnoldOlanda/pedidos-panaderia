import { DropInvitations1700000019000 } from '../../database/migrations/1700000019000-DropInvitations';

/**
 * The migration that takes the table of the invitations away.
 *
 * The invitations are not a table of data: they are pending invitations,
 * and the flow that created them is gone. The table is dropped and the
 * revert puts it back with the same columns, the same index and the same
 * foreign keys, so the revert is symmetrical.
 */
describe('DropInvitations1700000019000', () => {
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

  it('drops the table of the invitations', async () => {
    const { queries, queryRunner } = runner();

    await new DropInvitations1700000019000().up(queryRunner);

    expect(queries.join(' ')).toContain('DROP TABLE IF EXISTS "invitations"');
  });

  it('puts the table back with its columns, its index and its foreign keys', async () => {
    const { queries, queryRunner } = runner();

    await new DropInvitations1700000019000().down(queryRunner);

    const sql = queries.join('\n');
    for (const piece of [
      'CREATE TABLE',
      '"businessId" uuid NOT NULL',
      '"email" varchar(254) NOT NULL',
      '"role" "users_role_enum" NOT NULL DEFAULT \'EMPLOYEE\'',
      '"tokenHash" varchar(128) NOT NULL',
      '"invitedById" uuid NOT NULL',
      '"expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL',
      'CONSTRAINT "PK_invitations_id" PRIMARY KEY ("id")',
      'CONSTRAINT "UQ_invitations_tokenHash" UNIQUE ("tokenHash")',
      'CREATE INDEX "IDX_invitations_businessId"',
      'ADD CONSTRAINT "FK_invitations_businessId"',
      'ADD CONSTRAINT "FK_invitations_invitedById"',
      'ON DELETE CASCADE',
    ]) {
      expect(sql).toContain(piece);
    }
  });
});
