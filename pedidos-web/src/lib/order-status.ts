import type { ComponentProps } from 'react';
import { Badge } from '@/components/ui/badge';
import type {
  Order,
  OrderDeliveryChannel,
  OrderPaymentMethod,
  OrderPaymentStatus,
} from './orders';

export const TIME_FORMAT = new Intl.DateTimeFormat('es-PE', {
  timeStyle: 'short',
  dateStyle: 'short',
  timeZone: 'America/Lima',
});

export const STATUS_LABEL: Record<Order['status'], string> = {
  PENDIENTE: 'Pendiente',
  LISTO: 'Listo',
  ENTREGADO: 'Entregado',
};

// Token utilities instead of literal colours: the primary/amber variant for
// pending, the success token for ready, the muted secondary variant for
// delivered. Keyed by Order['status'] so TypeScript still enforces
// exhaustiveness. Shared by the buyer and vendor order screens.
export const STATUS_BADGE: Record<Order['status'], ComponentProps<typeof Badge>> = {
  PENDIENTE: { variant: 'default' },
  LISTO: { className: 'bg-success text-success-foreground' },
  ENTREGADO: { variant: 'secondary' },
};

/** How the channel is written for the people. */
export const DELIVERY_CHANNEL_LABEL: Record<OrderDeliveryChannel, string> = {
  DELIVERY: 'Entrega a domicilio',
  PICKUP: 'Recojo en tienda',
};

/** How the way of paying is written for the people. */
export const PAYMENT_METHOD_LABEL: Record<OrderPaymentMethod, string> = {
  YAPE: 'Yape',
  CASH: 'Efectivo',
};

/** How the state of the payment is written for the people. */
export const PAYMENT_STATUS_LABEL: Record<OrderPaymentStatus, string> = {
  PENDING: 'Pendiente de pago',
  PAID: 'Pagado',
};

// The payment badge mirrors the status badge: the muted variant while the
// money is not there yet, the success token once the business confirmed it.
export const PAYMENT_STATUS_BADGE: Record<
  OrderPaymentStatus,
  ComponentProps<typeof Badge>
> = {
  PENDING: { variant: 'secondary' },
  PAID: { className: 'bg-success text-success-foreground' },
};
