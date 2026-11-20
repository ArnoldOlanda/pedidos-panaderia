import { ArrowRight, ShoppingCart } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAddToCart } from '../hooks/use-cart';
import { useCatalogProducts } from '../hooks/use-catalog-products';
import { formatDate, formatPrice, formatUnits } from '../lib/format';
import type { Product } from '../lib/products';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

function ProductCard({ product }: { product: Product }) {
  const addToCart = useAddToCart();
  // The stock is only shown for the products that have the control on: the
  // others are sold as before, and the catalog says nothing about units.
  const available = typeof product.available === 'number' ? product.available : 0;
  return (
    <Card>
      <CardHeader>
        {/* A real h2, not CardTitle: CardTitle renders a div, which would drop the heading. */}
        <h2 className="font-heading text-lg font-semibold tracking-tight">{product.name}</h2>
        <p className="text-primary font-medium">{formatPrice(product.price)}</p>
      </CardHeader>
      <CardContent>
        {available > 0 && (
          <p className="text-sm text-muted-foreground">
            Quedan {formatUnits(available)}
          </p>
        )}
        {product.nextExpiry && (
          <p className="text-sm text-muted-foreground">
            Disponible hasta el {formatDate(product.nextExpiry)}
          </p>
        )}
        {/* The exhausted products stay in the catalog, but nobody can order
            them: the badge says it before the detail page does. */}
        {product.soldOut && <Badge variant="destructive">Agotado</Badge>}
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {!product.soldOut && (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                addToCart(product, 1);
              }}
            >
              <ShoppingCart aria-hidden="true" />
              Agregar al carrito
            </Button>
          )}
          <Link
            to={`/catalog/${product.id}`}
            className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            Ver detalle
            <ArrowRight aria-hidden="true" className="size-3.5" />
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

function SkeletonCard() {
  return (
    <Card>
      <CardContent className="space-y-3">
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-4 w-3/4" />
      </CardContent>
    </Card>
  );
}

export function CatalogPage() {
  const { data, isLoading, isError, refetch } = useCatalogProducts();

  return (
    <section className="space-y-4">
      {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
      <h1 className="font-heading text-2xl font-semibold tracking-tight">Catálogo</h1>

      {isLoading && (
        <div aria-hidden="true" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      )}

      {!isLoading && isError && (
        <Alert variant="destructive">
          <p>No pudimos cargar el catálogo</p>
          <Button
            type="button"
            className="mt-3"
            onClick={() => {
              void refetch();
            }}
          >
            Reintentar
          </Button>
        </Alert>
      )}

      {!isLoading && !isError && data && data.length === 0 && (
        <Card>
          <CardContent>
            <p className="text-muted-foreground">Todavía no hay productos publicados</p>
          </CardContent>
        </Card>
      )}

      {!isLoading && !isError && data && data.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {data.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}

      {/* role=status rather than aria-live on the skeleton: a live region has to
          pre-exist and announce its own content change, not the decorative bars. */}
      <span role="status" className="sr-only">
        {isLoading ? 'Cargando catálogo' : ''}
      </span>
    </section>
  );
}
