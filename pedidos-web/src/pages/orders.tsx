import { ArrowRight, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useMyOrders } from '../hooks/use-my-orders';
import { usePermissions } from '../hooks/use-permissions';
import { formatPrice } from '../lib/format';
import type { Order } from '../lib/orders';
import {
  DELIVERY_CHANNEL_LABEL,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_BADGE,
  PAYMENT_STATUS_LABEL,
  STATUS_BADGE,
  STATUS_LABEL,
  TIME_FORMAT,
} from '../lib/order-status';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

function OrderCard({ order }: { order: Order }) {
  return (
    <article>
      <Card>
        <CardContent className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            {/* A real h2, not CardTitle: CardTitle renders a div, which would leave the card without a heading element. */}
            <h2 className="font-heading text-lg font-semibold">
              Pedido de {order.items.length}{' '}
              {order.items.length === 1 ? 'producto' : 'productos'}
            </h2>
            <ul className="space-y-1">
              {order.items.map((item) => (
                <li key={item.id} className="text-sm">
                  {item.productName} × {item.quantity}{' '}
                  <span className="text-muted-foreground">
                    ({formatPrice(item.unitPrice)} c/u)
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">
              {TIME_FORMAT.format(new Date(order.createdAt))}
            </p>
            {/* The snapshot of the order: what the buyer wrote on that day. */}
            {order.deliveryChannel === 'PICKUP' ? (
              <p className="text-xs text-muted-foreground">
                Recojo en tienda
              </p>
            ) : (
              order.buyerAddress && (
                <p className="text-xs text-muted-foreground">
                  Entrega en: {order.buyerAddress}
                </p>
              )
            )}
            {order.buyerPhone && (
              <p className="text-xs text-muted-foreground">
                Teléfono: {order.buyerPhone}
              </p>
            )}
            {order.buyerNote && (
              <p className="text-xs text-muted-foreground">
                Nota: {order.buyerNote}
              </p>
            )}
          </div>
          <div className="text-right space-y-1">
            <Badge {...STATUS_BADGE[order.status]}>{STATUS_LABEL[order.status]}</Badge>
            <Badge {...PAYMENT_STATUS_BADGE[order.paymentStatus]}>
              {PAYMENT_STATUS_LABEL[order.paymentStatus]}
            </Badge>
            <p className="text-xs text-muted-foreground">
              {DELIVERY_CHANNEL_LABEL[order.deliveryChannel]} ·{' '}
              {PAYMENT_METHOD_LABEL[order.paymentMethod]}
            </p>
            <p className="text-sm font-medium text-foreground">
              {formatPrice(order.total)}
            </p>
          </div>
        </CardContent>
      </Card>
    </article>
  );
}

function SkeletonCard() {
  return (
    <Card>
      <CardContent className="space-y-3">
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-4 w-1/4" />
      </CardContent>
    </Card>
  );
}

export function OrdersPage() {
  const canManageOrders = usePermissions().canManageOrders;
  const { data, isLoading, isError, refetch } = useMyOrders();

  return (
    <section className="space-y-4">
      {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
      <h1 className="font-heading text-2xl font-semibold">Mis pedidos</h1>

      {canManageOrders && (
        <p className="text-xs text-muted-foreground">
          Equipo del negocio: ver pedidos recibidos{' '}
          <Link to="/vendor/orders" className="text-primary hover:underline">
            aquí
          </Link>
          .
        </p>
      )}

      {/* role=status rather than aria-live: a live region must pre-exist and announce
          its own content change, not the name of the control the user just activated. */}
      <span role="status" className="sr-only">
        {isLoading ? 'Cargando pedidos' : ''}
      </span>

      {isLoading && (
        <div aria-hidden="true" className="space-y-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      )}

      {!isLoading && isError && (
        <Alert variant="destructive">
          <AlertTitle>No pudimos cargar tus pedidos</AlertTitle>
          <AlertDescription>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                void refetch();
              }}
            >
              <RefreshCw aria-hidden="true" />
              Reintentar
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {!isLoading && !isError && data && data.length === 0 && (
        <Card className="text-muted-foreground">
          <CardContent className="space-y-3">
            <p>Todavía no hiciste ningún pedido.</p>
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

      {!isLoading && !isError && data && data.length > 0 && (
        <div className="space-y-3">
          {data.map((order) => (
            <OrderCard key={order.id} order={order} />
          ))}
        </div>
      )}
    </section>
  );
}
