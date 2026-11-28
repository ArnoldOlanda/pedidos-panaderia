import { useState } from 'react';
import { ArrowLeft, ShoppingCart } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { useAddToCart } from '@/hooks/use-cart';
import { useProduct } from '@/hooks/use-products';
import { formatDate, formatPrice, formatUnits } from '@/lib/format';
import { toApiError } from '@/lib/api';
import { MAX_UNITS_PER_PRODUCT } from '@/store/cart';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ProductMedia } from '@/components/public/product-media';

function DetailSkeleton() {
  return (
    <div aria-hidden="true" className="grid gap-8 lg:grid-cols-2">
      <Skeleton className="aspect-[4/3] w-full rounded-lg" />
      <div className="space-y-3">
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-9 w-40" />
      </div>
    </div>
  );
}

/**
 * The sheet of one product.
 *
 * The photograph is big, the name is the heading, and the order is one
 * button away. The exhausted product says so and cannot be ordered.
 */
export function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data, isLoading, isError, error, refetch } = useProduct(id);
  const apiError = isError ? toApiError(error) : null;
  const isNotFound = apiError?.status === 404;
  const addToCart = useAddToCart();
  const [quantity, setQuantity] = useState(1);

  const available = data?.available;
  const withoutUnits = available === 0;
  const canOrder = Boolean(data) && !data?.soldOut && !withoutUnits;

  return (
    <section className="flex flex-col gap-6">
      <Link
        to="/catalog"
        className="motion-link inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Volver al catálogo
      </Link>

      {isLoading && <DetailSkeleton />}

      {!isLoading && isNotFound && (
        <div className="flex flex-col items-start gap-3">
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            No encontramos este producto
          </h1>
          <p className="text-muted-foreground">
            Puede que ya no esté en el catálogo.
          </p>
          <Button asChild className="motion-button">
            <Link to="/catalog">Ver el catálogo</Link>
          </Button>
        </div>
      )}

      {!isLoading && isError && !isNotFound && (
        <Alert variant="destructive">
          <AlertDescription>No pudimos cargar este producto</AlertDescription>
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

      {!isLoading && !isError && data && (
        <>
          <div className="flex flex-col gap-2">
            <h1 className="font-heading text-3xl font-semibold tracking-tight">
              {data.name}
            </h1>
            {/* The category of the product is a way into the catalog: it
                opens the catalog filtered by that category. */}
            {data.category && (
              <div>
                <Badge asChild variant="secondary">
                  <Link
                    to={`/catalog?categoria=${encodeURIComponent(data.category.slug)}`}
                    className="motion-link"
                  >
                    {data.category.name}
                    <span className="sr-only">
                      {' '}
                      (ver el catálogo filtrado por esta categoría)
                    </span>
                  </Link>
                </Badge>
              </div>
            )}
            <p className="text-2xl font-medium text-primary">{formatPrice(data.price)}</p>
            {data.description && (
              <p className="max-w-prose text-muted-foreground">{data.description}</p>
            )}
          </div>

          <div className="grid gap-8 lg:grid-cols-2 lg:items-start">
            <ProductMedia
              product={data}
              priority
              className="rounded-lg border border-border"
            />

            <div className="flex flex-col gap-4">
              {/* Every product is sold from its production batches, so the
                  units are always known. */}
              {available !== undefined && available > 0 && (
                <p className="text-sm text-muted-foreground">
                  Quedan {formatUnits(available)}
                </p>
              )}
              {withoutUnits && (
                <p className="text-sm text-muted-foreground">
                  No hay unidades disponibles ahora
                </p>
              )}
              {data.nextExpiry && (
                <p className="text-sm text-muted-foreground">
                  Disponible hasta el {formatDate(data.nextExpiry)}
                </p>
              )}

              {data.soldOut ? (
                <>
                  <div>
                    <Badge variant="destructive">Agotado</Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Este producto está agotado por ahora.
                  </p>
                </>
              ) : (
                <div className="flex flex-col gap-3">
                  <Field className="w-32">
                    <FieldLabel htmlFor="quantity">Cantidad</FieldLabel>
                    <Input
                      id="quantity"
                      type="number"
                      min={1}
                      max={MAX_UNITS_PER_PRODUCT}
                      value={quantity}
                      onChange={(e) => {
                        const raw = Number.parseInt(e.target.value, 10);
                        if (Number.isNaN(raw)) {
                          setQuantity(1);
                          return;
                        }
                        setQuantity(
                          Math.min(MAX_UNITS_PER_PRODUCT, Math.max(1, raw)),
                        );
                      }}
                    />
                    <FieldDescription>máx. {MAX_UNITS_PER_PRODUCT}</FieldDescription>
                  </Field>
                  <Button
                    type="button"
                    size="lg"
                    className="motion-button w-fit"
                    disabled={!canOrder}
                    onClick={() => {
                      addToCart(data, quantity);
                    }}
                  >
                    <ShoppingCart aria-hidden="true" />
                    Agregar al carrito
                  </Button>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* role=status rather than aria-live on the skeleton: a live region has
          to pre-exist and announce its own content change, not the
          decorative bars. */}
      <span role="status" className="sr-only">
        {isLoading ? 'Cargando producto' : ''}
      </span>
    </section>
  );
}
