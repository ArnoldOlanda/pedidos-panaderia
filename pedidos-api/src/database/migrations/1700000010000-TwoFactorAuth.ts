import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds the second factor to the accounts:
 *
 * - `users.twoFactorSecret` holds the TOTP secret **encrypted**, never in
 *   clear: a TOTP secret has to be readable to verify a code, so it cannot
 *   be hashed like a password. It is null when the user has no second
 *   factor, or when the setup was started and never confirmed.
 * - `users.twoFactorEnabled` says whether the login has to ask for the code.
 * - `two_factor_challenges` holds the pending steps of the two-step login:
 *   only the hash of the token is stored, and `usedAt` makes it single-use.
 */
export class TwoFactorAuth1700000010000 implements MigrationInterface {
  name = 'TwoFactorAuth1700000010000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN "twoFactorSecret" varchar(512)`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN "twoFactorEnabled" boolean NOT NULL DEFAULT false`,
    );

    await queryRunner.query(`
      CREATE TABLE "two_factor_challenges" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "userId" uuid NOT NULL,
        "tokenHash" varchar(128) NOT NULL,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "usedAt" TIMESTAMP WITH TIME ZONE,
        "ip" varchar(64),
        "userAgent" varchar(255),
        CONSTRAINT "PK_two_factor_challenges_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_two_factor_challenges_tokenHash" UNIQUE ("tokenHash")
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_two_factor_challenges_userId"
      ON "two_factor_challenges" ("userId")
    `);
    await queryRunner.query(`
      ALTER TABLE "two_factor_challenges"
      ADD CONSTRAINT "FK_two_factor_challenges_userId"
      FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "two_factor_challenges" DROP CONSTRAINT IF EXISTS "FK_two_factor_challenges_userId"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_two_factor_challenges_userId"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "two_factor_challenges"`);

    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "twoFactorEnabled"`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "twoFactorSecret"`,
    );
  }
}
