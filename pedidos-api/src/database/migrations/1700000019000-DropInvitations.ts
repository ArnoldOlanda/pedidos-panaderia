import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Drops the table of the invitations.
 *
 * The team of the business does not join by invitation any more: the owner
 * creates the accounts from the panel and hands the credentials over. The
 * table only carried the invitations that were pending, so there is nothing
 * to keep.
 */
export class DropInvitations1700000019000 implements MigrationInterface {
  name = 'DropInvitations1700000019000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "invitations"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "invitations" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "businessId" uuid NOT NULL,
        "email" varchar(254) NOT NULL,
        "role" "users_role_enum" NOT NULL DEFAULT 'EMPLOYEE',
        "tokenHash" varchar(128) NOT NULL,
        "invitedById" uuid NOT NULL,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "acceptedAt" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_invitations_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_invitations_tokenHash" UNIQUE ("tokenHash")
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_invitations_businessId" ON "invitations" ("businessId")
    `);
    await queryRunner.query(`
      ALTER TABLE "invitations"
      ADD CONSTRAINT "FK_invitations_businessId"
      FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE
    `);
    await queryRunner.query(`
      ALTER TABLE "invitations"
      ADD CONSTRAINT "FK_invitations_invitedById"
      FOREIGN KEY ("invitedById") REFERENCES "users"("id") ON DELETE CASCADE
    `);
  }
}
