import { useMemo, useState } from 'react';
import { CheckCircle2, PackageCheck, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../store/auth';
import { usePermissions } from '../../hooks/use-permissions';
import {
  useBusinessOrders,
  useUpdateOrderPayment,
  useUpdateOrderStatus,
} from '../../hooks/use-orders';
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
import { DateField } from '@/components/ui/date-field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { ActionButton } from '@/components/records/action-button';
import { ResponsiveRecordList } from '@/components/records/responsive-record-list';
import type { RecordColumn } from '@/components/records/responsive-record-list';

const LOADING_LABEL = 'Cargando pedidos';
const SAVING_LABEL = 'Guardando…';

// The sentinel of the filters that mean "every one of them".
const ALL = 'ALL';

const SUCCESS_BUTTON = 'bg-success text-success-foreground hover:bg-success/90';

/**
 * The actions of an order, shared by the desktop table and the mobile card
 * so the transitions are not duplicated.
 *
 * `icon` (table) shows only the icon with a tooltip: three labelled buttons
 * would eat the width the row data needs. `label` (card) keeps the text:
 * there is no hover on a phone and the card has the width to spare.
 */
function OrderActions({
  order,
  variant,
}: {
  order: Order;
  variant: 'icon' | 'label';
}) {
  const updateStatus = useUpdateOrderStatus();
  const updatePayment = useUpdateOrderPayment();

  const isThisPending =
    updateStatus.isPending && updateStatus.variables?.orderId === order.id;
  const isThisPaymentPending =
    updatePayment.isPending && updatePayment.variables?.orderId === order.id;

  const markReady = () =>
    updateStatus.mutate({ orderId: order.id, status: 'LISTO' });
  const markDelivered = () =>
    updateStatus.mutate({ orderId: order.id, status: 'ENTREGADO' });
  const togglePayment = () =>
    updatePayment.mutate({
      orderId: order.id,
      paymentStatus: order.paymentStatus === 'PAID' ? 'PENDING' : 'PAID',
    });
  const paymentLabel =
    order.paymentStatus === 'PAID'
      ? 'Marcar pendiente de pago'
      : 'Marcar pagado';

  const isIcon = variant === 'icon';

  return (
    <div className={isIcon ? 'space-y-1' : undefined}>
      <div
        className={
          isIcon ? 'flex justify-end gap-2' : 'mt-3 flex flex-wrap gap-2'
        }
      >
        {!isThisPending && order.status === 'PENDIENTE' &&
          (isIcon ? (
            <ActionButton
              label="Marcar LISTO"
              icon={CheckCircle2}
              variant="default"
              onClick={markReady}
            />
          ) : (
            <Button type="button" onClick={markReady}>
              <CheckCircle2 aria-hidden="true" />
              Marcar LISTO
            </Button>
          ))}

        {!isThisPending && order.status === 'LISTO' &&
          (isIcon ? (
            <ActionButton
              label="Marcar ENTREGADO"
              icon={PackageCheck}
              variant="default"
              className={SUCCESS_BUTTON}
              onClick={markDelivered}
            />
          ) : (
            <Button
              type="button"
              className={SUCCESS_BUTTON}
              onClick={markDelivered}
            >
              <PackageCheck aria-hidden="true" />
              Marcar ENTREGADO
            </Button>
          ))}

        {!isThisPaymentPending &&
          (isIcon ? (
            <ActionButton
              label={paymentLabel}
              icon={Wallet}
              onClick={togglePayment}
            />
          ) : (
            <Button type="button" variant="outline" onClick={togglePayment}>
              <Wallet aria-hidden="true" />
              {paymentLabel}
            </Button>
          ))}
      </div>
      {/* role=status rather than aria-live on a conditionally mounted node:
          the live region has to pre-exist and announce its own content change. */}
      <p
        role="status"
        className={
          isThisPending || isThisPaymentPending
            ? 'text-right text-xs text-muted-foreground'
            : 'sr-only'
        }
      >
        {isThisPending || isThisPaymentPending ? SAVING_LABEL : ''}
      </p>
    </div>
  );
}

// The contact data is the snapshot of the order: the buyer may have changed
// their address later.
function orderAddress(order: Order): string {
  return order.deliveryChannel === 'PICKUP'
    ? 'Recojo en tienda'
    : order.buyerAddress || 'Sin dirección';
}

function OrderBadges({ order }: { order: Order }) {
  return (
    <div className="flex flex-col items-start gap-1">
      <Badge {...STATUS_BADGE[order.status]}>{STATUS_LABEL[order.status]}</Badge>
      <Badge {...PAYMENT_STATUS_BADGE[order.paymentStatus]}>
        {PAYMENT_STATUS_LABEL[order.paymentStatus]}
      </Badge>
    </div>
  );
}

function OrderCard({ order }: { order: Order }) {
  // The total comes from the server: it is the sum of the lines of the
  // order, with the price that was charged, not the current price of the
  // catalog.
  return (
    <article>
      <Card>
        <CardContent>
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-heading text-lg font-semibold">
                {order.buyerName}
              </h2>
              <p className="text-xs text-muted-foreground">
                {order.buyerPhone ?? 'Sin teléfono'} · {orderAddress(order)}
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
            </div>
          </div>

          <OrderActions order={order} variant="label" />
        </CardContent>
      </Card>
    </article>
  );
}

const ORDER_COLUMNS: RecordColumn<Order>[] = [
  {
    key: 'createdAt',
    header: 'Hora',
    className: 'text-muted-foreground whitespace-nowrap',
    render: (order) => TIME_FORMAT.format(new Date(order.createdAt)),
  },
  {
    key: 'buyer',
    header: 'Cliente',
    className: 'whitespace-normal',
    render: (order) => (
      <div className="space-y-0.5">
        <p className="font-medium text-foreground">{order.buyerName}</p>
        <p className="text-xs text-muted-foreground">
          {order.buyerPhone ?? 'Sin teléfono'} · {orderAddress(order)}
        </p>
        {order.buyerNote && (
          <p className="text-xs text-muted-foreground">Nota: {order.buyerNote}</p>
        )}
      </div>
    ),
  },
  {
    key: 'items',
    header: 'Pedido',
    className: 'whitespace-normal',
    render: (order) => (
      <ul className="space-y-0.5">
        {order.items.map((item) => (
          <li key={item.id} className="text-sm">
            {item.productName} × {item.quantity}
          </li>
        ))}
      </ul>
    ),
  },
  {
    key: 'delivery',
    header: 'Entrega / Pago',
    className: 'text-muted-foreground whitespace-normal',
    render: (order) => (
      <>
        {DELIVERY_CHANNEL_LABEL[order.deliveryChannel]} ·{' '}
        {PAYMENT_METHOD_LABEL[order.paymentMethod]}
      </>
    ),
  },
  {
    key: 'total',
    header: 'Total',
    className: 'font-medium text-foreground whitespace-nowrap',
    render: (order) => formatPrice(order.total),
  },
  {
    key: 'status',
    header: 'Estado',
    render: (order) => <OrderBadges order={order} />,
  },
  {
    key: 'actions',
    header: 'Acciones',
    headerClassName: 'text-right',
    render: (order) => <OrderActions order={order} variant="icon" />,
  },
];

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
            <DateField
              id="board-from"
              value={from}
              onValueChange={onFromChange}
              clearable
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="board-to">Hasta</Label>
            <DateField
              id="board-to"
              value={to}
              onValueChange={onToChange}
              clearable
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

export function AdminOrdersPage() {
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
        <ResponsiveRecordList
          records={orders}
          columns={ORDER_COLUMNS}
          getRowKey={(order) => order.id}
          caption="Pedidos del negocio"
          renderCard={(order) => <OrderCard order={order} />}
        />
      )}
    </section>
  );
}
