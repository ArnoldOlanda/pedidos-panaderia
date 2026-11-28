import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useCategories } from '@/hooks/use-categories';
import { useCatalogProducts } from '@/hooks/use-products';
import type { Product } from '@/lib/products';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ProductGrid, ProductGridSkeleton } from '@/components/public/product-grid';

/**
 * The reserved value of the filter for the products without a category.
 *
 * It is written the way a URL carries it: lowercase and without accents.
 */
const SIN_CATEGORIA = 'sin-categoria';

/**
 * A group of the catalog: the products of one category.
 *
 * The products without a category are a group too, and they go last.
 */
interface CatalogSection {
  /** The slug of the category, or null for the products without one. */
  slug: string | null;
  /** The name that heads the section. */
  name: string;
  /** The key of the section: it is unique even when a category takes the reserved slug. */
  key: string;
  products: Product[];
}

/**
 * The catalog: the permanent entries of the menu.
 *
 * The exhausted products stay in the grid, marked and without a way to
 * order them; the hidden ones never arrive. The grid is the one of the
 * home: the same cards, the same photographs.
 *
 * The catalog is also grouped by category: the sections are the groups of
 * the menu and the chips above them are the way of filtering them. The
 * filter lives in the URL, so a filtered catalog can be shared and the
 * back button works as it should.
 */
export function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: categoryData, isLoading: categoriesLoading } = useCategories();
  const { data, isLoading, isError, refetch } = useCatalogProducts();
  const products = data ?? [];
  const available = products.filter((product) => !product.soldOut).length;

  /** The category of the URL, or null when the catalog shows everything. */
  const rawSelected = searchParams.get('categoria');
  const selected = rawSelected && rawSelected.trim() !== '' ? rawSelected : null;
  const categories = categoryData ?? [];

  /**
   * The products of every category, plus the ones without a category.
   *
   * The count of a group is the one the buyer sees: the catalog only
   * carries the products that are visible.
   */
  const { groups, names, withoutCategory } = useMemo(() => {
    const bySlug = new Map<string, Product[]>();
    const categoryNames = new Map<string, string>();
    const loose: Product[] = [];
    for (const product of products) {
      if (!product.category) {
        loose.push(product);
        continue;
      }
      categoryNames.set(product.category.slug, product.category.name);
      const current = bySlug.get(product.category.slug);
      if (current) {
        current.push(product);
      } else {
        bySlug.set(product.category.slug, [product]);
      }
    }
    return { groups: bySlug, names: categoryNames, withoutCategory: loose };
  }, [products]);

  /**
   * The categories of the catalog, in the order of the panel.
   *
   * The order is the one the categories bring (the place they have in the
   * catalog). A product whose category is not in the list of the categories
   * is not hidden: its category goes last, before the ones without a
   * category.
   *
   * The count of a category is the one the categories bring: it counts the
   * products of the public catalog, the hidden ones excluded.
   */
  const orderedCategories = useMemo(() => {
    const list: { slug: string; name: string; count: number }[] = [];
    const known = new Set<string>();
    for (const category of categories) {
      known.add(category.slug);
      list.push({
        slug: category.slug,
        name: category.name,
        count: category.productCount,
      });
    }
    for (const [slug, items] of groups) {
      if (known.has(slug)) continue;
      list.push({ slug, name: names.get(slug) ?? slug, count: items.length });
    }
    return list;
  }, [categories, groups, names]);

  /**
   * The sections of the catalog: one per category, and the products
   * without a category at the end.
   */
  const sections = useMemo<CatalogSection[]>(() => {
    const list: CatalogSection[] = [];
    for (const category of orderedCategories) {
      const items = groups.get(category.slug);
      if (!items || items.length === 0) continue;
      list.push({
        slug: category.slug,
        name: category.name,
        key: `categoria-${category.slug}`,
        products: items,
      });
    }
    if (withoutCategory.length > 0) {
      list.push({
        slug: null,
        name: 'Sin categoría',
        key: 'sin-categoria',
        products: withoutCategory,
      });
    }
    return list;
  }, [orderedCategories, groups, withoutCategory]);

  /**
   * Whether a real category carries the reserved slug.
   *
   * The reserved value belongs to the products without a category, so a
   * category that takes that slug keeps it and the products without a
   * category are only reachable from the whole catalog.
   */
  const reservedTaken = useMemo(
    () => orderedCategories.some((category) => category.slug === SIN_CATEGORIA),
    [orderedCategories],
  );

  /**
   * The chips of the filter: every category of the catalog, plus the
   * products without a category when there are some.
   *
   * The count of a chip is the number of products the buyer sees in it: the
   * categories bring it, and it only counts the visible ones. The products
   * without a category are counted here, because the API does not carry
   * them.
   */
  const chips = useMemo(() => {
    const list: {
      key: string;
      slug: string | null;
      name: string;
      count: number;
    }[] = [{ key: 'todas', slug: null, name: 'Todos', count: products.length }];
    for (const category of orderedCategories) {
      list.push({
        key: `categoria-${category.slug}`,
        slug: category.slug,
        name: category.name,
        count: category.count,
      });
    }
    if (withoutCategory.length > 0 && !reservedTaken) {
      list.push({
        key: SIN_CATEGORIA,
        slug: SIN_CATEGORIA,
        name: 'Sin categoría',
        count: withoutCategory.length,
      });
    }
    return list;
  }, [orderedCategories, reservedTaken, withoutCategory, products.length]);

  /**
   * The sections the filter leaves: all of them, or only the chosen one.
   */
  const visibleSections = useMemo(() => {
    if (selected === null) return sections;
    if (selected === SIN_CATEGORIA && !reservedTaken) {
      // The reserved value asks for the products without a category.
      return sections.filter((section) => section.slug === null);
    }
    return sections.filter((section) => section.slug === selected);
  }, [sections, selected, reservedTaken]);

  /** Moves the filter to the URL: the chips are the way of choosing it. */
  const selectCategory = (slug: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (slug === null) {
      next.delete('categoria');
    } else {
      next.set('categoria', slug);
    }
    setSearchParams(next);
  };

  const isFiltered = selected !== null;
  const showChips = !isLoading && !isError && !categoriesLoading && products.length > 0;

  /** The products the filter leaves on screen. */
  const visibleProducts = visibleSections.reduce(
    (total, section) => total + section.products.length,
    0,
  );
  const visibleAvailable = visibleSections.reduce(
    (total, section) =>
      total + section.products.filter((product) => !product.soldOut).length,
    0,
  );

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="font-heading text-3xl font-semibold tracking-tight">
          Catálogo de pastelería por encargo
        </h1>
        <p className="text-sm text-muted-foreground">
          {isLoading
            ? 'Cargando el catálogo'
            : isFiltered
              ? `${visibleProducts} ${visibleProducts === 1 ? 'producto seleccionado' : 'productos seleccionados'}, ${visibleAvailable} disponibles ahora`
              : `${products.length} ${products.length === 1 ? 'producto' : 'productos'} en el catálogo, ${available} disponibles ahora`}
        </p>
      </div>

      {showChips && chips.length > 1 && (
        <div
          role="group"
          aria-label="Filtrar el catálogo por categoría"
          className="flex flex-wrap items-center gap-2"
        >
          {chips.map((chip) => {
            const active =
              chip.slug === null ? !isFiltered : selected === chip.slug;
            return (
              <Button
                key={chip.key}
                type="button"
                variant={active ? 'default' : 'outline'}
                size="sm"
                aria-pressed={active}
                className="motion-button rounded-full"
                onClick={() => {
                  selectCategory(chip.slug);
                }}
              >
                {chip.name}
                <span className={active ? 'opacity-80' : 'text-muted-foreground'}>
                  {chip.count}
                </span>
              </Button>
            );
          })}
        </div>
      )}

      {isLoading && <ProductGridSkeleton count={6} />}

      {!isLoading && isError && (
        <Alert variant="destructive">
          <AlertDescription>No pudimos cargar el catálogo</AlertDescription>
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="motion-button mt-3"
            onClick={() => {
              void refetch();
            }}
          >
            Reintentar la carga
          </Button>
        </Alert>
      )}

      {!isLoading && !isError && products.length === 0 && (
        <p className="text-muted-foreground">
          Todavía no hay productos en el catálogo.
        </p>
      )}

      {/* The filter that leaves nothing behind says so, and offers the way
          back to the whole catalog. */}
      {!isLoading && !isError && products.length > 0 && isFiltered && visibleSections.length === 0 && (
        <div className="flex flex-col items-start gap-3 rounded-lg border border-border p-6">
          <h2 className="font-heading text-lg font-semibold tracking-tight">
            No hay productos en esta categoría
          </h2>
          <p className="text-sm text-muted-foreground">
            Elige otra categoría o vuelve a ver todos los productos del catálogo.
          </p>
          <Button asChild variant="outline" className="motion-button">
            <Link to="/catalog">Ver todos los productos</Link>
          </Button>
        </div>
      )}

      {!isLoading && !isError && visibleSections.map((section) => (
        <section key={section.key} className="flex flex-col gap-4">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <h2 className="font-heading text-xl font-semibold tracking-tight">
              {section.name}
            </h2>
            <p className="text-sm text-muted-foreground">
              {section.products.length}{' '}
              {section.products.length === 1 ? 'producto' : 'productos'}
            </p>
          </div>
          <ProductGrid products={section.products} />
        </section>
      ))}

      {/* role=status rather than aria-live on the skeleton: a live region has
          to pre-exist and announce its own content change, not the
          decorative bars. */}
      <span role="status" className="sr-only">
        {isLoading ? 'Cargando catálogo' : ''}
      </span>
    </section>
  );
}
