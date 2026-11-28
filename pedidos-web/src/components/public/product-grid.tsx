import { ShoppingCart } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAddToCart } from '@/hooks/use-cart';
import { formatDate, formatPrice, formatUnits } from '@/lib/format';
import type { Product } from '@/lib/products';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ProductMedia } from './product-media';

/**
 * One product of the catalog, in the grid.
 *
 * The card is the way to the product: the photograph and the name are the
 * link, and the order button sits apart from it. The exhausted products
 * stay in the grid, marked, with no way to order them.
 */
export function ProductCard({ product }: { product: Product }) {
  const addToCart = useAddToCart();
  // Every product is sold from its production batches, so the units are
  // always known: the number is 0 when there is nothing left.
  const available = product.available;

  return (
    <Card className="motion-card h-full gap-0 overflow-hidden rounded-lg p-0">
      <Link
        to={`/catalog/${product.id}`}
        className="motion-link flex flex-1 flex-col focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <ProductMedia product={product} />
        <div className="flex flex-1 flex-col gap-1 p-4">
          {/* The name of the product is a level under the heading of the
              section it belongs to: the grid is used in the home too, where
              the section heading is an h2. */}
          <h3 className="font-heading text-base font-semibold tracking-tight">{product.name}</h3>
          <p className="text-sm font-medium text-primary">{formatPrice(product.price)}</p>
          {available > 0 && (
            <p className="text-sm text-muted-foreground">Quedan {formatUnits(available)}</p>
          )}
          {product.nextExpiry && (
            <p className="text-sm text-muted-foreground">
              Disponible hasta el {formatDate(product.nextExpiry)}
            </p>
          )}
          {product.soldOut && (
            <div className="mt-1">
              <Badge variant="destructive">Agotado</Badge>
            </div>
          )}
        </div>
      </Link>

      {!product.soldOut && (
        <div className="border-t border-border p-4">
          <Button
            type="button"
            size="lg"
            className="motion-button w-full"
            onClick={() => {
              addToCart(product, 1);
            }}
          >
            <ShoppingCart aria-hidden="true" />
            Agregar al carrito
          </Button>
        </div>
      )}
    </Card>
  );
}

interface ProductGridProps {
  products: Product[];
  className?: string;
}

/**
 * The grid of the catalog: the same one in the home and in the catalog.
 */
export function ProductGrid({ products, className }: ProductGridProps) {
  return (
    <ul className={cn('grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3', className)}>
      {products.map((product) => (
        <li key={product.id} className="h-full">
          <ProductCard product={product} />
        </li>
      ))}
    </ul>
  );
}

/**
 * The grid while the catalog loads: the same shapes, without the content.
 */
export function ProductGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div
      aria-hidden="true"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
    >
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="overflow-hidden rounded-lg border border-border bg-card"
        >
          <Skeleton className="aspect-[4/3] w-full rounded-none" />
          <div className="space-y-2 p-4">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}
