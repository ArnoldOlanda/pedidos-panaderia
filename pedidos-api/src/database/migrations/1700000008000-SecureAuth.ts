import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Turns the course-era user table into a small-business one:
 *
 * - `businesses` becomes the tenant, with a single default business.
 * - `users` gains email, password hash, the three business roles, a token
 *   version and an active flag. The legacy rows (DNI only, credentials
 *   published in the README) are deactivated rather than deleted: they
 *   cannot log in any more, but their order history is not destroyed.
 * - `sessions`, `password_reset_tokens` and `invitations` are the new tables
 *   that make logout real, password reset single-use, and staff onboarding
 *   invitation-only.
 *
 * The role enum keeps the name `users_role_enum`: Postgres cannot drop
 * values from an enum, so the type is renamed aside, recreated with the new
 * values, the column is cast over, and the old type is dropped.
 */
export class SecureAuth1700000008000 implements MigrationInterface {
  name = 'SecureAuth1700000008000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "businesses" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "name" varchar(120) NOT NULL,
        "slug" varchar(80) NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_businesses_id" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_businesses_slug" ON "businesses" ("slug")
    `);

    // The default business. Every legacy user is attached to it so the
    // NOT NULL constraint below can be applied without a data hole.
    await queryRunner.query(`
      INSERT INTO "businesses" ("id", "name", "slug")
      VALUES ('00000000-0000-4000-8000-000000000001', 'Mi negocio', 'default')
      ON CONFLICT ("slug") DO NOTHING
    `);

    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "role" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TYPE "users_role_enum" RENAME TO "users_role_enum_old"`,
    );
    await queryRunner.query(`
      CREATE TYPE "users_role_enum" AS ENUM ('OWNER', 'EMPLOYEE', 'BUYER')
    `);
    await queryRunner.query(`
      ALTER TABLE "users" ALTER COLUMN "role" TYPE "users_role_enum"
      USING (
        CASE "role"::text
          WHEN 'VENDEDOR' THEN 'EMPLOYEE'
          WHEN 'COMPRADOR' THEN 'BUYER'
          ELSE 'EMPLOYEE'
        END
      )::text::"users_role_enum"
    `);
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'BUYER'`,
    );
    await queryRunner.query(`DROP TYPE "users_role_enum_old"`);

    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN "businessId" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN "email" varchar(254)`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN "passwordHash" varchar(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN "tokenVersion" integer NOT NULL DEFAULT 1`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN "isActive" boolean NOT NULL DEFAULT true`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN "lastLoginAt" TIMESTAMP`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "dni" DROP NOT NULL`,
    );

    // Legacy rows have neither email nor password hash: they cannot
    // authenticate any more, so they are deactivated instead of deleted.
    await queryRunner.query(`
      UPDATE "users" SET "isActive" = false WHERE "email" IS NULL
    `);
    await queryRunner.query(`
      UPDATE "users"
      SET "businessId" = (SELECT "id" FROM "businesses" WHERE "slug" = 'default')
      WHERE "businessId" IS NULL
    `);
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "businessId" SET NOT NULL`,
    );
    await queryRunner.query(`
      ALTER TABLE "users"
      ADD CONSTRAINT "FK_users_businessId"
      FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE RESTRICT
    `);

    // DNI stays unique where it exists, but new users do not need one.
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_users_dni"`);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_users_dni" ON "users" ("dni") WHERE "dni" IS NOT NULL
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_users_business_email"
      ON "users" ("businessId", lower("email"))
    `);

    await queryRunner.query(`
      CREATE TABLE "sessions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "userId" uuid NOT NULL,
        "tokenHash" varchar(128) NOT NULL,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "revokedAt" TIMESTAMP WITH TIME ZONE,
        "lastUsedAt" TIMESTAMP WITH TIME ZONE,
        "ip" varchar(64),
        "userAgent" varchar(255),
        CONSTRAINT "PK_sessions_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_sessions_tokenHash" UNIQUE ("tokenHash")
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_sessions_userId" ON "sessions" ("userId")
    `);
    await queryRunner.query(`
      ALTER TABLE "sessions"
      ADD CONSTRAINT "FK_sessions_userId"
      FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE
    `);

    await queryRunner.query(`
      CREATE TABLE "password_reset_tokens" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "userId" uuid NOT NULL,
        "tokenHash" varchar(128) NOT NULL,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "usedAt" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_password_reset_tokens_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_password_reset_tokens_tokenHash" UNIQUE ("tokenHash")
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_password_reset_tokens_userId"
      ON "password_reset_tokens" ("userId")
    `);
    await queryRunner.query(`
      ALTER TABLE "password_reset_tokens"
      ADD CONSTRAINT "FK_password_reset_tokens_userId"
      FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE
    `);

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

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "invitations"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "password_reset_tokens"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "sessions"`);

    await queryRunner.query(
      `ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "FK_users_businessId"`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_users_business_email"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_users_dni"`);

    // The new schema allows a null DNI; the old one did not. Rows created
    // without a DNI cannot be represented by the previous schema, so the
    // rollback stops with an explicit message instead of deleting them.
    const rows = await queryRunner.query(
      `SELECT COUNT(*)::int AS count FROM "users" WHERE "dni" IS NULL`,
    );
    const withoutDni = Number(rows?.[0]?.count ?? 0);
    if (withoutDni > 0) {
      throw new Error(
        `Cannot roll back SecureAuth: ${withoutDni} user(s) have no DNI. ` +
          `Delete those rows first if the old schema is really needed.`,
      );
    }

    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN "businessId"`,
    );
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "email"`);
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN "passwordHash"`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN "tokenVersion"`,
    );
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "isActive"`);
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN "lastLoginAt"`,
    );

    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "role" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TYPE "users_role_enum" RENAME TO "users_role_enum_new"`,
    );
    await queryRunner.query(`
      CREATE TYPE "users_role_enum" AS ENUM ('VENDEDOR', 'COMPRADOR')
    `);
    await queryRunner.query(`
      ALTER TABLE "users" ALTER COLUMN "role" TYPE "users_role_enum"
      USING (
        CASE "role"::text
          WHEN 'OWNER' THEN 'VENDEDOR'
          WHEN 'EMPLOYEE' THEN 'VENDEDOR'
          WHEN 'BUYER' THEN 'COMPRADOR'
          ELSE 'VENDEDOR'
        END
      )::text::"users_role_enum"
    `);
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'COMPRADOR'`,
    );
    await queryRunner.query(`DROP TYPE "users_role_enum_new"`);

    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "dni" SET NOT NULL`,
    );
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_users_dni" ON "users" ("dni")
    `);

    await queryRunner.query(`DROP TABLE IF EXISTS "businesses"`);
  }
}
