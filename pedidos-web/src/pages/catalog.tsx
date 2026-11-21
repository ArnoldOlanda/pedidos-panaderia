import { useCatalogProducts } from '@/hooks/use-catalog-products';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ProductGrid, ProductGridSkeleton } from '@/components/public/product-grid';

/**
 * The catalog: the permanent entries of the menu.
 *
 * The exhausted products stay in the grid, marked and without a way to
 * order them; the hidden ones never arrive. The grid is the one of the
 * home: the same cards, the same photographs.
 */
export function CatalogPage() {
  const { data, isLoading, isError, refetch } = useCatalogProducts();
  const products = data ?? [];
  const available = products.filter((product) => !product.soldOut).length;

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="font-heading text-3xl font-semibold tracking-tight">
          Catálogo de pastelería por encargo
        </h1>
        <p className="text-sm text-muted-foreground">
          {isLoading
            ? 'Cargando el catálogo'
            : `${products.length} ${products.length === 1 ? 'producto' : 'productos'} en el catálogo, ${available} disponibles ahora`}
        </p>
      </div>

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

      {!isLoading && !isError && products.length > 0 && (
        <ProductGrid products={products} />
      )}

      {/* role=status rather than aria-live on the skeleton: a live region has
          to pre-exist and announce its own content change, not the
          decorative bars. */}
      <span role="status" className="sr-only">
        {isLoading ? 'Cargando catálogo' : ''}
      </span>
    </section>
  );
}
