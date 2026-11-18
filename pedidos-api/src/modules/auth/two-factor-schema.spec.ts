import 'reflect-metadata';
import { getMetadataArgsStorage } from 'typeorm';
import { TwoFactorChallenge } from './two-factor-challenge.entity';
import { User } from '../users/user.entity';
import { TwoFactorAuth1700000010000 } from '../../database/migrations/1700000010000-TwoFactorAuth';
import { TwoFactorAntiReplay1700000011000 } from '../../database/migrations/1700000011000-TwoFactorAntiReplay';

/**
 * The shape of the second factor in the database.
 *
 * A TOTP secret cannot be hashed: it has to be readable to verify a code.
 * It is stored encrypted instead, and the column is `select: false` so it
 * does not travel in the default queries of the user, the same way the
 * password hash is kept out of them.
 */
function userColumn(property: string) {
  const columns = getMetadataArgsStorage().columns.filter(
    (col) => col.target === User && col.propertyName === property,
  );
  return columns[0];
}

describe('two factor columns on the user', () => {
  it('keeps the encrypted secret out of the default queries', () => {
    const column = userColumn('twoFactorSecret');

    expect(column).toBeDefined();
    expect(column?.options.nullable).toBe(true);
    expect(column?.options.select).toBe(false);
    expect(column?.options.type).toBe('varchar');
  });

  it('records whether the second factor is active', () => {
    const column = userColumn('twoFactorEnabled');

    expect(column).toBeDefined();
    expect(column?.options.default).toBe(false);
    expect(column?.options.type).toBe('boolean');
  });

  it('remembers the last step of the TOTP that was accepted', () => {
    // It is what makes a code single-use: the step is claimed with a
    // conditional update, and the claim only wins when it is newer.
    const column = userColumn('twoFactorLastStep');

    expect(column).toBeDefined();
    expect(column?.options.nullable).toBe(true);
    expect(column?.options.type).toBe('integer');
  });
});

describe('the two factor challenge table', () => {
  const columns = getMetadataArgsStorage().columns.filter(
    (col) => col.target === TwoFactorChallenge,
  );

  it('stores the hash of the challenge, never the token itself', () => {
    const tokenHash = columns.find((col) => col.propertyName === 'tokenHash');

    expect(tokenHash).toBeDefined();
    expect(tokenHash?.options.unique).toBe(true);
    expect(tokenHash?.options.length).toBe(128);
  });

  it('carries the expiry and the moment of use', () => {
    const expiresAt = columns.find((col) => col.propertyName === 'expiresAt');
    const usedAt = columns.find((col) => col.propertyName === 'usedAt');

    expect(expiresAt?.options.nullable).toBeFalsy();
    expect(usedAt?.options.nullable).toBe(true);
  });

  it('declares the index of the user of the challenge', () => {
    // The migration creates the index: the entity has to declare it too,
    // or the next generated migration would drop it.
    const index = getMetadataArgsStorage().indices.find(
      (idx) =>
        idx.target === TwoFactorChallenge &&
        Array.isArray(idx.columns) &&
        idx.columns.includes('userId'),
    );

    expect(index).toBeDefined();
    expect(index?.name).toBe('IDX_two_factor_challenges_userId');
  });
});

describe('the two factor migration', () => {
  function run() {
    const queries: string[] = [];
    const queryRunner = {
      query: jest.fn(async (sql: string) => {
        queries.push(sql);
        return [];
      }),
    };
    const migration = new TwoFactorAuth1700000010000();
    return { queries, queryRunner, migration };
  }

  it('adds the two columns of the user', async () => {
    const { queries, queryRunner, migration } = run();

    await migration.up(queryRunner as never);

    const sql = queries.join('\n');
    expect(sql).toContain('"twoFactorSecret"');
    expect(sql).toContain('"twoFactorEnabled"');
  });

  it('creates the challenges table with its index', async () => {
    const { queries, queryRunner, migration } = run();

    await migration.up(queryRunner as never);

    const sql = queries.join('\n');
    expect(sql).toContain('CREATE TABLE "two_factor_challenges"');
    expect(sql).toContain('"tokenHash"');
    expect(sql).toContain('"usedAt"');
    expect(sql).toContain('"expiresAt"');
    expect(sql).toContain('IDX_two_factor_challenges_userId');
  });

  it('undoes what it did', async () => {
    const { queries, queryRunner, migration } = run();

    await migration.down(queryRunner as never);

    const sql = queries.join('\n');
    expect(sql).toContain('DROP TABLE IF EXISTS "two_factor_challenges"');
    expect(sql).toContain('DROP COLUMN IF EXISTS "twoFactorSecret"');
    expect(sql).toContain('DROP COLUMN IF EXISTS "twoFactorEnabled"');
  });
});

describe('the migration of the anti-replay', () => {
  function run() {
    const queries: string[] = [];
    const queryRunner = {
      query: jest.fn(async (sql: string) => {
        queries.push(sql);
        return [];
      }),
    };
    const migration = new TwoFactorAntiReplay1700000011000();
    return { queries, queryRunner, migration };
  }

  it('adds the column of the last accepted step', async () => {
    const { queries, queryRunner, migration } = run();

    await migration.up(queryRunner as never);

    const sql = queries.join('\n');
    expect(sql).toContain('ALTER TABLE "users"');
    expect(sql).toContain('"twoFactorLastStep"');
    expect(sql).toContain('integer');
  });

  it('undoes what it did', async () => {
    const { queries, queryRunner, migration } = run();

    await migration.down(queryRunner as never);

    expect(queries.join('\n')).toContain(
      'DROP COLUMN IF EXISTS "twoFactorLastStep"',
    );
  });
});
