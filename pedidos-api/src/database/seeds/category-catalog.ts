import { slugifyCategory } from '../../modules/categories/category-slug';

/**
 * The generic categories of the catalog.
 *
 * They are the groups a bakery always has: the bread, the cakes, the
 * sweets and the drinks. They are a starting point, not a rule: the owner
 * renames them, adds others or removes them from the panel, and the seed
 * never rewrites a category that already exists.
 *
 * A category that the owner **removed** comes back on the next release: the
 * seed is the starting point of the catalog, and it is the same rule the
 * seed follows with the business itself, which it also creates when it is
 * missing.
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
  /**
   * The category with that slug, whatever its name is.
   *
   * It is what keeps the seed from colliding with a category the owner
   * renamed: the renamed category keeps its slug, and the seed must not
   * take it.
   */
  findBySlug(slug: string): Promise<CategoryRow | null>;
  /** The last place used in the catalog, or -1 when it is empty. */
  maxPosition(): Promise<number>;
  create(data: NewCategory): CategoryRow;
  save(row: CategoryRow): Promise<CategoryRow>;
}

export interface CategorySeedResult {
  /** The names of the categories the seed created. */
  created: string[];
  /** The names of the categories that were already there. */
  existing: string[];
  /** The categories that could not be created, and why. */
  failed: { name: string; reason: string }[];
}

/**
 * Creates the generic categories that are missing.
 *
 * The deploy runs the seed on every release, so it has to be idempotent: a
 * category that already exists is left exactly as it is, with its name, its
 * slug and its place in the catalog. Only the ones that are missing are
 * created.
 *
 * A category is considered to exist when its **name** is taken **or** when
 * its **slug** is taken: the owner may have renamed "Panadería" to
 * "Panaderia", which keeps the slug "panaderia", and inserting the generic
 * one again would break the unique index of the slug.
 *
 * A category that cannot be created does not stop the seed: the seed is
 * part of the Pre-deploy Command, and a catalog that stays as it is is
 * better than a release that does not go out.
 */
export async function seedGenericCategories(
  store: CategoryStore,
): Promise<CategorySeedResult> {
  const created: string[] = [];
  const existing: string[] = [];
  const failed: { name: string; reason: string }[] = [];

  let lastPosition = await store.maxPosition();

  for (const name of GENERIC_CATEGORIES) {
    const slug = slugifyCategory(name);

    const byName = await store.findByName(name);
    if (byName) {
      existing.push(name);
      continue;
    }

    const bySlug = await store.findBySlug(slug);
    if (bySlug) {
      // The slug is taken: the owner renamed a category into it (or into
      // something that writes the same way). The generic one is not
      // created, because the slug is what identifies the category in the
      // URL of the public catalog.
      existing.push(name);
      continue;
    }

    try {
      const saved = await store.save(
        store.create({ name, slug, position: lastPosition + 1 }),
      );
      lastPosition = saved.position;
      created.push(saved.name);
    } catch (err) {
      failed.push({
        name,
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return { created, existing, failed };
}
