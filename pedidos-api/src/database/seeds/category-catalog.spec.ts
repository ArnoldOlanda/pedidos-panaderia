import {
  GENERIC_CATEGORIES,
  seedGenericCategories,
  type CategoryRow,
  type CategoryStore,
} from './category-catalog';

/**
 * The generic categories the seed writes.
 *
 * The seed runs on every release: it has to be idempotent, and it has to
 * leave the categories the owner renamed alone.
 */
describe('seedGenericCategories', () => {
  const row = (name: string): CategoryRow => ({
    id: `id-${name}`,
    name,
    slug: name.toLowerCase(),
    position: 0,
  });

  const storeWith = (existing: string[]) => {
    const created: string[] = [];
    const store: CategoryStore = {
      findByName: async (name) =>
        existing
          .map((one) => one.toLowerCase())
          .includes(name.toLowerCase())
          ? row(name)
          : null,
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
});
