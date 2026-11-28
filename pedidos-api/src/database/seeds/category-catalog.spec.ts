import {
  GENERIC_CATEGORIES,
  seedGenericCategories,
  type CategoryRow,
  type CategoryStore,
} from './category-catalog';

/**
 * The generic categories the seed writes.
 *
 * The seed runs on every release: it has to be idempotent, it has to leave
 * the categories the owner renamed alone, and it must never break the
 * release.
 */
describe('seedGenericCategories', () => {
  const row = (name: string, slug = name.toLowerCase()): CategoryRow => ({
    id: `id-${name}`,
    name,
    slug,
    position: 0,
  });

  const storeWith = (existing: string[], slugs: string[] = []) => {
    const created: string[] = [];
    const store: CategoryStore = {
      findByName: async (name) =>
        existing
          .map((one) => one.toLowerCase())
          .includes(name.toLowerCase())
          ? row(name)
          : null,
      findBySlug: async (slug) =>
        slugs.includes(slug) ? row('Otra', slug) : null,
      maxPosition: async () => 3,
      create: (data) => ({ id: `id-${data.name}`, ...data }),
      save: async (data) => {
        created.push(data.name);
        return data;
      },
    };
    return { store, created };
  };

  it('creates the four generic categories with their slug and their order', async () => {
    const { store, created } = storeWith([]);

    const result = await seedGenericCategories(store);

    expect(created).toEqual([...GENERIC_CATEGORIES]);
    expect(result.created).toEqual([...GENERIC_CATEGORIES]);
    expect(result.existing).toEqual([]);
    expect(result.failed).toEqual([]);
  });

  it('derives the slug from the name', async () => {
    const { store, created } = storeWith([]);
    const slugs: string[] = [];

    const spyStore: CategoryStore = {
      ...store,
      create: (data) => {
        slugs.push(data.slug);
        return store.create(data);
      },
    };

    await seedGenericCategories(spyStore);

    expect(slugs).toEqual(['panaderia', 'tortas', 'postres', 'bebidas']);
    expect(created).toHaveLength(4);
  });

  it('puts the new categories after the ones that already exist', async () => {
    const { store } = storeWith([]);
    const positions: number[] = [];

    const spyStore: CategoryStore = {
      ...store,
      create: (data) => {
        positions.push(data.position);
        return store.create(data);
      },
    };

    await seedGenericCategories(spyStore);

    // The store says that the last place used is 3: the new ones start at 4.
    expect(positions).toEqual([4, 5, 6, 7]);
  });

  it('leaves the categories that already exist alone', async () => {
    const { store, created } = storeWith(['Tortas']);

    const result = await seedGenericCategories(store);

    expect(created).not.toContain('Tortas');
    expect(result.existing).toContain('Tortas');
    expect(result.created).toHaveLength(3);
  });

  it('finds a category by its name without case mattering', async () => {
    const { store, created } = storeWith(['panadería']);

    const result = await seedGenericCategories(store);

    expect(created).not.toContain('Panadería');
    expect(result.existing).toContain('Panadería');
  });

  it('does not take the slug of a category the owner renamed', async () => {
    // The owner renamed "Panadería" to "Panaderia": the row keeps the slug
    // "panaderia" and the name no longer matches. Inserting the generic one
    // again would break the unique index of the slug and take the release
    // down.
    const { store, created } = storeWith(['Panaderia'], ['panaderia']);

    const result = await seedGenericCategories(store);

    expect(created).not.toContain('Panadería');
    expect(result.existing).toContain('Panadería');
    expect(result.failed).toEqual([]);
  });

  it('does not stop the release when a category cannot be created', async () => {
    const { store } = storeWith([]);
    const failingStore: CategoryStore = {
      ...store,
      save: async () => {
        throw new Error('duplicate key value violates unique constraint');
      },
    };

    const result = await seedGenericCategories(failingStore);

    expect(result.created).toEqual([]);
    expect(result.failed).toHaveLength(GENERIC_CATEGORIES.length);
    expect(result.failed[0].name).toBe('Panadería');
    expect(result.failed[0].reason).toContain('duplicate key');
  });
});
