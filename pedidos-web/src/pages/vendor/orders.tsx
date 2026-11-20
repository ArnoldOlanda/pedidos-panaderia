import { useMemo, useState } from 'react';
import { CheckCircle2, PackageCheck, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../store/auth';
import { usePermissions } from '../../hooks/use-permissions';
import { useBusinessOrders } from '../../hooks/use-business-orders';
import { useUpdateOrderPayment } from '../../hooks/use-update-order-payment';
import { useUpdateOrderStatus } from '../../hooks/use-update-order-status';
import { formatPrice } from '../../lib/format';
import type {
  BusinessOrderFilters,
  Order,
  OrderDeliveryChannel,
  OrderPaymentStatus,
} from '../../lib/orders';
import {
  DELIVERY_CHANNEL_LABEL,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_BADGE,
  PAYMENT_STATUS_LABEL,
  STATUS_BADGE,
  STATUS_LABEL,
  TIME_FORMAT,
} from '../../lib/order-status';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';

const LOADING_LABEL = 'Cargando pedidos';
const SAVING_LABEL = 'Guardando…';

// The sentinel of the filters that mean "every one of them".
const ALL = 'ALL';

function OrderRow({ order }: { order: Order }) {
  const updateStatus = useUpdateOrderStatus();
  const updatePayment = useUpdateOrderPayment();

  const isThisPending =
    updateStatus.isPending && updateStatus.variables?.orderId === order.id;
  const isThisPaymentPending =
    updatePayment.isPending && updatePayment.variables?.orderId === order.id;

  // The total comes from the server: it is the sum of the lines of the
  // order, with the price that was charged, not the current price of the
  // catalog.
  const address =
    order.deliveryChannel === 'PICKUP'
      ? 'Recojo en tienda'
      : order.buyerAddress || 'Sin dirección';

  return (
    <article>
      <Card>
        <CardContent>
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-heading text-lg font-semibold">
                {order.buyerName}
              </h2>
              {/* The contact data is the snapshot of the order: the buyer may have
                  changed their address later. */}
              <p className="text-xs text-muted-foreground">
                {order.buyerPhone ?? 'Sin teléfono'} · {address}
              </p>
              {order.buyerNote && (
                <p className="text-xs text-muted-foreground">Nota: {order.buyerNote}</p>
              )}
              <ul className="space-y-1">
                {order.items.map((item) => (
                  <li key={item.id} className="text-sm">
                    {item.productName} × {item.quantity}{' '}
                    {item.quantity === 1 ? 'unidad' : 'unidades'}{' '}
                    <span className="text-muted-foreground">
                      ({formatPrice(item.unitPrice)} c/u)
                    </span>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">
                {TIME_FORMAT.format(new Date(order.createdAt))}
              </p>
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
              {/* role=status rather than aria-live on a conditionally mounted node:
                  the live region has to pre-exist and announce its own content change. */}
              <p
                role="status"
                className={
                  isThisPending || isThisPaymentPending
                    ? 'mt-2 text-xs text-muted-foreground'
                    : 'sr-only'
                }
              >
                {isThisPending || isThisPaymentPending ? SAVING_LABEL : ''}
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {!isThisPending && order.status === 'PENDIENTE' && (
              <Button
                type="button"
                onClick={() =>
                  updateStatus.mutate({ orderId: order.id, status: 'LISTO' })
                }
              >
                <CheckCircle2 aria-hidden="true" />
                Marcar LISTO
              </Button>
            )}

            {!isThisPending && order.status === 'LISTO' && (
              <Button
                type="button"
                className="bg-success text-success-foreground hover:bg-success/90"
                onClick={() =>
                  updateStatus.mutate({ orderId: order.id, status: 'ENTREGADO' })
                }
              >
                <PackageCheck aria-hidden="true" />
                Marcar ENTREGADO
              </Button>
            )}

            {!isThisPaymentPending && (
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  updatePayment.mutate({
                    orderId: order.id,
                    paymentStatus:
                      order.paymentStatus === 'PAID' ? 'PENDING' : 'PAID',
                  })
                }
              >
                <Wallet aria-hidden="true" />
                {order.paymentStatus === 'PAID'
                  ? 'Marcar pendiente de pago'
                  : 'Marcar pagado'}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </article>
  );
}

function OrderSkeleton() {
  return (
    <Card>
      <CardContent className="space-y-3">
        <Skeleton className="h-5 w-1/3" />
        <Skeleton className="h-4 w-1/4" />
        <Skeleton className="h-4 w-1/5" />
      </CardContent>
    </Card>
  );
}

function Filters({
  status,
  paymentStatus,
  deliveryChannel,
  from,
  to,
  onStatusChange,
  onPaymentStatusChange,
  onDeliveryChannelChange,
  onFromChange,
  onToChange,
  onClear,
}: {
  status: string;
  paymentStatus: string;
  deliveryChannel: string;
  from: string;
  to: string;
  onStatusChange: (value: string) => void;
  onPaymentStatusChange: (value: string) => void;
  onDeliveryChannelChange: (value: string) => void;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
  onClear: () => void;
}) {
  const hasFilters =
    status !== ALL ||
    paymentStatus !== ALL ||
    deliveryChannel !== ALL ||
    from !== '' ||
    to !== '';

  return (
    <Card>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="board-status">Estado</Label>
            <Select value={status} onValueChange={onStatusChange}>
              <SelectTrigger id="board-status" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todos</SelectItem>
                <SelectItem value="PENDIENTE">Pendiente</SelectItem>
                <SelectItem value="LISTO">Listo</SelectItem>
                <SelectItem value="ENTREGADO">Entregado</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="board-payment-status">Pago</Label>
            <Select value={paymentStatus} onValueChange={onPaymentStatusChange}>
              <SelectTrigger id="board-payment-status" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todos</SelectItem>
                <SelectItem value="PENDING">Pendiente de pago</SelectItem>
                <SelectItem value="PAID">Pagado</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="board-delivery-channel">Canal</Label>
            <Select
              value={deliveryChannel}
              onValueChange={onDeliveryChannelChange}
            >
              <SelectTrigger id="board-delivery-channel" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todos</SelectItem>
                <SelectItem value="DELIVERY">Entrega a domicilio</SelectItem>
                <SelectItem value="PICKUP">Recojo en tienda</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="board-from">Desde</Label>
            <Input
              id="board-from"
              type="date"
              value={from}
              onChange={(e) => onFromChange(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="board-to">Hasta</Label>
            <Input
              id="board-to"
              type="date"
              value={to}
              onChange={(e) => onToChange(e.target.value)}
            />
          </div>
        </div>

        {hasFilters && (
          <Button type="button" variant="outline" onClick={onClear}>
            Limpiar filtros
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

export function VendorOrdersPage() {
  const user = useAuth((s) => s.user);
  const canManageOrders = usePermissions().canManageOrders;

  // Every filter is optional: without them the board shows everything.
  const [status, setStatus] = useState<string>(ALL);
  const [paymentStatus, setPaymentStatus] = useState<string>(ALL);
  const [deliveryChannel, setDeliveryChannel] = useState<string>(ALL);
  const [from, setFrom] = useState<string>('');
  const [to, setTo] = useState<string>('');

  const filters = useMemo<BusinessOrderFilters>(() => {
    const next: BusinessOrderFilters = {};
    if (status !== ALL) next.status = status as Order['status'];
    if (paymentStatus !== ALL) {
      next.paymentStatus = paymentStatus as OrderPaymentStatus;
    }
    if (deliveryChannel !== ALL) {
      next.deliveryChannel = deliveryChannel as OrderDeliveryChannel;
    }
    if (from) next.from = from;
    if (to) next.to = to;
    return next;
  }, [status, paymentStatus, deliveryChannel, from, to]);

  const ordersQuery = useBusinessOrders(filters);
  const isLoading = ordersQuery.isLoading;
  const orders = ordersQuery.data ?? [];

  const clearFilters = () => {
    setStatus(ALL);
    setPaymentStatus(ALL);
    setDeliveryChannel(ALL);
    setFrom('');
    setTo('');
  };

  if (user && !canManageOrders) {
    return (
      <Card className="text-muted-foreground">
        <CardContent className="space-y-3">
          {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
          <h1 className="font-heading text-2xl font-semibold text-foreground">Pedidos del negocio</h1>
          <p className="text-sm">Esta sección es solo para el equipo del negocio.</p>
          <Link
            to="/orders"
            className="inline-block text-sm font-medium text-primary hover:underline"
          >
            Ir a Mis pedidos →
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <section className="space-y-6">
      <header className="space-y-1">
        {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
        <h1 className="font-heading text-2xl font-semibold">Pedidos del negocio</h1>
        <p className="text-sm text-muted-foreground">
          Todos los pedidos del negocio, del más reciente al más antiguo.
        </p>
      </header>

      <Filters
        status={status}
        paymentStatus={paymentStatus}
        deliveryChannel={deliveryChannel}
        from={from}
        to={to}
        onStatusChange={setStatus}
        onPaymentStatusChange={setPaymentStatus}
        onDeliveryChannelChange={setDeliveryChannel}
        onFromChange={setFrom}
        onToChange={setTo}
        onClear={clearFilters}
      />

      {/* role=status rather than aria-live on the skeleton: a live region has to
          pre-exist and announce its own content change, not the decorative bars. */}
      <span role="status" className="sr-only">
        {isLoading ? LOADING_LABEL : ''}
      </span>

      {isLoading && (
        <div aria-hidden="true" className="space-y-3">
          <OrderSkeleton />
          <OrderSkeleton />
          <OrderSkeleton />
        </div>
      )}

      {!isLoading && ordersQuery.isError && (
        <Alert variant="destructive">
          <AlertTitle>No pudimos cargar los pedidos</AlertTitle>
          <AlertDescription>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                void ordersQuery.refetch();
              }}
            >
              Reintentar
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {!isLoading && !ordersQuery.isError && orders.length === 0 && (
        <Card className="text-muted-foreground">
          <CardContent>
            <p>No hay pedidos que coincidan con los filtros.</p>
          </CardContent>
        </Card>
      )}

      {!isLoading && !ordersQuery.isError && orders.length > 0 && (
        <div className="space-y-3">
          {orders.map((order) => (
            <OrderRow key={order.id} order={order} />
          ))}
        </div>
      )}
    </section>
  );
}
