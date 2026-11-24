import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The audit trail of the authentication events.
 *
 * The table has no foreign key to `users` on purpose: an event must survive
 * the deletion of the account it talks about. The row of the deleted
 * employee is exactly the one worth reading afterwards, and a foreign key
 * would either block the deletion or take the evidence with it.
 */
export class AuthAuditLog1700000009000 implements MigrationInterface {
  name = 'AuthAuditLog1700000009000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "auth_audit_log" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "userId" uuid,
        "email" varchar(254),
        "event" varchar(48) NOT NULL,
        "ip" varchar(64),
        "userAgent" varchar(255),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "metadata" jsonb,
        CONSTRAINT "PK_auth_audit_log_id" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_auth_audit_log_userId" ON "auth_audit_log" ("userId")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_auth_audit_log_event" ON "auth_audit_log" ("event")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_auth_audit_log_createdAt"
      ON "auth_audit_log" ("createdAt")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "auth_audit_log"`);
  }
}
