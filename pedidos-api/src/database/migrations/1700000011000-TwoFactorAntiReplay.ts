import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds the memory of the last accepted step of the TOTP.
 *
 * A code of the authenticator app is valid for thirty seconds, and the
 * window of tolerance covers one step on each side to absorb the drift of
 * the clock of the phone. Without remembering the step that was accepted,
 * the same code could be used twice inside that window and open two
 * sessions.
 *
 * The column is nullable: a user who never used the second factor has no
 * step, and the first code that is accepted claims it.
 */
export class TwoFactorAntiReplay1700000011000 implements MigrationInterface {
  name = 'TwoFactorAntiReplay1700000011000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN "twoFactorLastStep" integer`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "twoFactorLastStep"`,
    );
  }
}
