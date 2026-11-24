import {
  bootstrapOwner,
  type NewOwner,
  type OwnerRow,
  type OwnerStore,
} from './owner-bootstrap';

interface Store extends OwnerStore {
  rows: OwnerRow[];
  saved: NewOwner[];
}

function makeStore(existing: OwnerRow[] = []): Store {
  const rows = [...existing];
  const saved: NewOwner[] = [];
  let counter = 0;

  const store: Store = {
    rows,
    saved,
    async findByEmail(businessId: string, email: string): Promise<OwnerRow | null> {
      const found = rows.find(
        (row) =>
          row.businessId === businessId &&
          row.email?.toLowerCase() === email.toLowerCase(),
      );
      return found ?? null;
    },
    create(data: NewOwner): OwnerRow {
      counter += 1;
      return {
        id: `owner-${counter}`,
        email: data.email,
        name: data.name,
        role: data.role,
        businessId: data.businessId,
        isActive: data.isActive,
        passwordHash: data.passwordHash,
      } as OwnerRow;
    },
    async save(row: OwnerRow): Promise<OwnerRow> {
      const created = rows.find((item) => item.id === row.id);
      if (created) return created;
      rows.push(row);
      saved.push({
        name: row.name,
        email: row.email as string,
        passwordHash: row.passwordHash ?? '',
        role: 'OWNER',
        businessId: row.businessId,
        tokenVersion: 1,
        isActive: row.isActive,
      });
      return row;
    },
  };

  return store;
}

describe('the bootstrap of the owner', () => {
  it('creates the owner with the values of the environment', async () => {
    const store = makeStore();

    const result = await bootstrapOwner(store, 'business-1', {
      OWNER_EMAIL: '  Dueño@Example.com ',
      OWNER_PASSWORD: 'correct horse battery staple',
      OWNER_NAME: 'Ana Dueña',
    });

    expect(result.status).toBe('created');
    expect(result.email).toBe('dueño@example.com');
    expect(store.saved).toHaveLength(1);
    expect(store.saved[0]).toMatchObject({
      email: 'dueño@example.com',
      name: 'Ana Dueña',
      role: 'OWNER',
      businessId: 'business-1',
      isActive: true,
    });
    // The password is stored hashed, exactly the way the login verifies it.
    expect(store.saved[0].passwordHash).toMatch(/^\$argon2id\$/);
    expect(store.saved[0].passwordHash).not.toContain(
      'correct horse battery staple',
    );
  });

  it('creates nobody without the email and the password', async () => {
    const store = makeStore();

    const result = await bootstrapOwner(store, 'business-1', {});

    expect(result.status).toBe('skipped');
    expect(result.userId).toBeNull();
    expect(result.reason).toContain('OWNER_EMAIL');
    expect(result.reason).toContain('OWNER_PASSWORD');
    expect(store.saved).toHaveLength(0);
  });

  it('creates nobody when only the email is set', async () => {
    const store = makeStore();

    const result = await bootstrapOwner(store, 'business-1', {
      OWNER_EMAIL: 'ana@example.com',
    });

    expect(result.status).toBe('skipped');
    expect(result.reason).toContain('OWNER_PASSWORD');
    expect(store.saved).toHaveLength(0);
  });

  it('is idempotent: an owner that already exists is left alone', async () => {
    const store = makeStore();
    const env = {
      OWNER_EMAIL: 'ana@example.com',
      OWNER_PASSWORD: 'correct horse battery staple',
    };

    const first = await bootstrapOwner(store, 'business-1', env);
    const second = await bootstrapOwner(store, 'business-1', {
      ...env,
      OWNER_PASSWORD: 'another password',
    });

    expect(first.status).toBe('created');
    expect(second.status).toBe('existing');
    expect(second.userId).toBe(first.userId);
    // The password of an existing owner is never replaced.
    expect(store.saved).toHaveLength(1);
    expect(store.saved[0].passwordHash).not.toContain('another password');
  });

  it('finds the owner whatever the case of the email', async () => {
    const store = makeStore([
      {
        id: 'owner-1',
        email: 'ana@example.com',
        name: 'Ana',
        role: 'OWNER',
        businessId: 'business-1',
        isActive: true,
      } as OwnerRow,
    ]);

    const result = await bootstrapOwner(store, 'business-1', {
      OWNER_EMAIL: 'ANA@example.com',
      OWNER_PASSWORD: 'correct horse battery staple',
    });

    expect(result.status).toBe('existing');
    expect(result.userId).toBe('owner-1');
    expect(store.saved).toHaveLength(0);
  });

  it('warns when the email belongs to an account that is not the owner', async () => {
    // The email may be one that was invited earlier as an employee. The
    // seed must say so instead of leaving the business without an owner,
    // and it must not promote the account on its own.
    const store = makeStore([
      {
        id: 'employee-1',
        email: 'ana@example.com',
        name: 'Ana',
        role: 'EMPLOYEE',
        businessId: 'business-1',
        isActive: true,
      } as OwnerRow,
    ]);

    const result = await bootstrapOwner(store, 'business-1', {
      OWNER_EMAIL: 'ana@example.com',
      OWNER_PASSWORD: 'correct horse battery staple',
    });

    expect(result.status).toBe('conflict');
    expect(result.userId).toBeNull();
    expect(result.reason).toContain('non-owner');
    expect(result.reason).toContain('OWNER_EMAIL');
    expect(result.reason).toContain('OWNER');
    expect(store.saved).toHaveLength(0);
  });
});
