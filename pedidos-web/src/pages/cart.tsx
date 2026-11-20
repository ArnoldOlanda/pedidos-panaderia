import { ArrowRight, RefreshCw, ShoppingCart, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useCartLines } from '../hooks/use-cart';
import { formatPrice } from '../lib/format';
import { useCart, MAX_UNITS_PER_PRODUCT } from '../store/cart';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';

export function CartPage() {
  const { lines, total, isLoading, isError, refetch } = useCartLines();
  const setQuantity = useCart((s) => s.setQuantity);
  const removeItem = useCart((s) => s.removeItem);
  const clearCart = useCart((s) => s.clear);

  const unavailable = lines.filter((line) => !line.available);
  const isEmpty = !isLoading && !isError && lines.length === 0;
  const unitCount = lines.reduce((sum, line) => sum + line.quantity, 0);

  return (
    <section className="space-y-6">
      <header className="space-y-1">
        {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Carrito
        </h1>
        <p className="text-sm text-muted-foreground">
          {isEmpty
            ? 'Todavía no agregaste productos.'
            : `${unitCount} ${unitCount === 1 ? 'unidad' : 'unidades'} · ${formatPrice(total)}`}
        </p>
      </header>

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
          <AlertDescription className="space-y-3">
            <p>El catálogo no se pudo leer, y el carrito necesita sus precios.</p>
            <Button
              type="button"
              variant="outline"
              className="motion-button"
              onClick={refetch}
            >
              <RefreshCw aria-hidden="true" />
              Reintentar la carga
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {isEmpty && (
        <Card className="motion-card">
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Tu carrito está vacío. Mira el catálogo y agrega lo que quieras
              pedir.
            </p>
            <Button asChild className="motion-button">
              <Link to="/catalog">
                Ver el catálogo
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {!isLoading && !isError && lines.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
          <div className="space-y-4">
            {unavailable.length > 0 && (
              <Alert variant="destructive">
                <AlertTitle>Hay productos que ya no se pueden pedir</AlertTitle>
                <AlertDescription>
                  Quítalos del carrito para poder confirmar el pedido. El
                  negocio los agotó o los sacó del catálogo.
                </AlertDescription>
              </Alert>
            )}

            {lines.map((line) => (
              <article key={line.productId}>
                <Card className="motion-card">
                  <CardContent className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1 space-y-1">
                      {/* A real h2, not CardTitle: CardTitle renders a div, which would leave the card without a heading element. */}
                      <h2 className="font-heading text-base font-semibold">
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
                      <Field>
                        <FieldLabel
                          htmlFor={`quantity-${line.productId}`}
                          className="text-xs text-muted-foreground"
                        >
                          Cantidad
                        </FieldLabel>
                        <Input
                          id={`quantity-${line.productId}`}
                          type="number"
                          className="w-20"
                          min={1}
                          max={MAX_UNITS_PER_PRODUCT}
                          value={line.quantity}
                          onChange={(e) => {
                            const raw = Number.parseInt(e.target.value, 10);
                            if (Number.isNaN(raw)) return;
                            setQuantity(line.productId, raw);
                          }}
                        />
                      </Field>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="motion-button"
                        onClick={() => {
                          removeItem(line.productId);
                        }}
                      >
                        <Trash2 aria-hidden="true" />
                        Quitar
                      </Button>
                    </div>

                    <p className="w-full border-t border-border pt-3 text-sm">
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

          <Card className="motion-card lg:sticky lg:top-6">
            <CardContent className="space-y-4">
              <h2 className="font-heading text-base font-semibold">
                Resumen del pedido
              </h2>
              <div className="space-y-1">
                <p className="text-sm text-muted-foreground">Total</p>
                <p className="font-heading text-2xl font-semibold">
                  {formatPrice(total)}
                </p>
                <p className="text-xs text-muted-foreground">
                  El precio final lo calcula el negocio al confirmar el pedido.
                </p>
              </div>
              <div className="space-y-2">
                <Button asChild className="motion-button w-full">
                  <Link to="/checkout">
                    <ShoppingCart aria-hidden="true" />
                    Continuar con el pedido
                  </Link>
                </Button>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className="motion-button w-full"
                    >
                      <Trash2 aria-hidden="true" />
                      Vaciar el carrito
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>¿Vaciar el carrito?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Se quitan las {unitCount} unidades que agregaste. Esta
                        acción no se puede deshacer.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel className="motion-button">
                        Cancelar
                      </AlertDialogCancel>
                      <AlertDialogAction
                        className="motion-button"
                        onClick={() => {
                          clearCart();
                        }}
                      >
                        Vaciar el carrito
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </section>
  );
}
