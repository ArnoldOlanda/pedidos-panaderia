import { slugifyCategory } from '../../modules/categories/category-slug';

/**
 * The generic categories of the catalog.
 *
 * They are the groups a bakery always has: the bread, the cakes, the
 * sweets and the drinks. They are a starting point, not a rule: the owner
 * renames them, adds others or removes them from the panel, and the seed
 * never comes back to impose them.
 */
export const GENERIC_CATEGORIES = [
  'Panadería',
  'Tortas',
  'Postres',
  'Bebidas',
] as const;

/** The fields the category row is created with. */
export interface NewCategory {
  name: string;
  slug: string;
  position: number;
}

/** The part of the category row the seeding cares about. */
export interface CategoryRow {
  id: string;
  name: string;
  slug: string;
  position: number;
}

/**
 * The storage the seeding needs. It is a small interface of its own so the
 * seeding can be tested without a database, and so the seed can decide how
 * the lookup is done (the unique index of the name is on `lower(name)`).
 */
export interface CategoryStore {
  /** The category with that name, whatever its case. */
  findByName(name: string): Promise<CategoryRow | null>;
  create(data: NewCategory): CategoryRow;
  save(row: CategoryRow): Promise<CategoryRow>;
}

export interface CategorySeedResult {
  /** The names of the categories the seed created. */
  created: string[];
  /** The names of the categories that were already there. */
  existing: string[];
}

/**
 * Creates the generic categories that are missing.
 *
 * The deploy runs the seed on every release, so it has to be idempotent: a
 * category that already exists is left exactly as it is, with its name, its
 * slug and its place in the catalog. Only the ones that are missing are
 * created.
 */
export async function seedGenericCategories(
  store: CategoryStore,
): Promise<CategorySeedResult> {
  const created: string[] = [];
  const existing: string[] = [];

  for (const [index, name] of GENERIC_CATEGORIES.entries()) {
    const found = await store.findByName(name);
    if (found) {
      existing.push(name);
      continue;
    }
    const saved = await store.save(
      store.create({
        name,
        slug: slugifyCategory(name),
        position: index,
      }),
    );
    created.push(saved.name);
  }

  return { created, existing };
}
