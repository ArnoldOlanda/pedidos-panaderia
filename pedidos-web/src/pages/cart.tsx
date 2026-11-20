import { ArrowRight, ShoppingCart, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useCartLines } from '../hooks/use-cart';
import { formatPrice } from '../lib/format';
import { useCart, MAX_UNITS_PER_PRODUCT } from '../store/cart';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';

export function CartPage() {
  const { lines, total, isLoading, isError, refetch } = useCartLines();
  const setQuantity = useCart((s) => s.setQuantity);
  const removeItem = useCart((s) => s.removeItem);

  const unavailable = lines.filter((line) => !line.available);
  const isEmpty = !isLoading && !isError && lines.length === 0;

  return (
    <section className="space-y-4">
      {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
      <h1 className="font-heading text-2xl font-semibold tracking-tight">Carrito</h1>

      {/* role=status rather than aria-live on the skeleton: a live region has to
          pre-exist and announce its own content change, not the decorative bars. */}
      <span role="status" className="sr-only">
        {isLoading ? 'Cargando carrito' : ''}
      </span>

      {isLoading && (
        <Card aria-hidden="true">
          <CardContent className="space-y-3">
            <Skeleton className="h-6 w-2/3" />
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-4 w-1/2" />
          </CardContent>
        </Card>
      )}

      {!isLoading && isError && (
        <Alert variant="destructive">
          <AlertTitle>No pudimos cargar el carrito</AlertTitle>
          <AlertDescription>
            <p>El catálogo no se pudo leer, y el carrito necesita sus precios.</p>
            <Button type="button" variant="outline" className="mt-3" onClick={refetch}>
              Reintentar
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {isEmpty && (
        <Card className="text-muted-foreground">
          <CardContent className="space-y-3">
            <p>Tu carrito está vacío.</p>
            <Link
              to="/catalog"
              className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
            >
              Ver catálogo
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </Link>
          </CardContent>
        </Card>
      )}

      {!isLoading && !isError && lines.length > 0 && (
        <>
          {unavailable.length > 0 && (
            <Alert variant="destructive">
              <AlertTitle>Hay productos que ya no se pueden pedir</AlertTitle>
              <AlertDescription>
                Quítalos del carrito para poder confirmar el pedido. El
                negocio los agotó o los sacó del catálogo.
              </AlertDescription>
            </Alert>
          )}

          <div className="space-y-3">
            {lines.map((line) => (
              <article key={line.productId}>
                <Card>
                  <CardContent className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      {/* A real h2, not CardTitle: CardTitle renders a div, which would leave the card without a heading element. */}
                      <h2 className="font-heading text-lg font-semibold">
                        {line.product?.name ?? 'Producto no disponible'}
                      </h2>
                      {line.product ? (
                        <p className="text-sm text-muted-foreground">
                          {formatPrice(line.product.price)} c/u
                        </p>
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          No hay precio de referencia para este producto.
                        </p>
                      )}
                      {!line.available && line.unavailableReason && (
                        <p className="text-sm text-destructive">
                          {line.unavailableReason}. Quítalo del carrito para
                          continuar.
                        </p>
                      )}
                    </div>

                    <div className="flex items-end gap-3">
                      <div className="space-y-1">
                        <Label htmlFor={`quantity-${line.productId}`}>
                          Cantidad
                        </Label>
                        <Input
                          id={`quantity-${line.productId}`}
                          type="number"
                          className="w-24"
                          min={1}
                          max={MAX_UNITS_PER_PRODUCT}
                          value={line.quantity}
                          onChange={(e) => {
                            const raw = Number.parseInt(e.target.value, 10);
                            if (Number.isNaN(raw)) return;
                            setQuantity(line.productId, raw);
                          }}
                        />
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          removeItem(line.productId);
                        }}
                      >
                        <Trash2 aria-hidden="true" />
                        Quitar
                      </Button>
                    </div>

                    <p className="w-full text-sm font-medium">
                      Subtotal:{' '}
                      <span className="font-semibold">
                        {line.subtotal === null ? '—' : formatPrice(line.subtotal)}
                      </span>
                    </p>
                  </CardContent>
                </Card>
              </article>
            ))}
          </div>

          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm text-muted-foreground">Total</p>
                <p className="text-2xl font-semibold">{formatPrice(total)}</p>
                <p className="text-xs text-muted-foreground">
                  El precio final lo calcula el negocio al confirmar el pedido.
                </p>
              </div>
              <Button asChild>
                <Link to="/checkout">
                  <ShoppingCart aria-hidden="true" />
                  Ir al checkout
                </Link>
              </Button>
            </CardContent>
          </Card>
        </>
      )}
    </section>
  );
}
