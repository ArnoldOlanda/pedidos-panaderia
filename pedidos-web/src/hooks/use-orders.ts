import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  listBusinessOrdersRequest,
  listMyOrdersRequest,
  listRecentBusinessOrdersRequest,
  orderErrorMessage,
  placeOrder,
  updateOrderPayment,
  updateOrderStatus,
  type BusinessOrderFilters,
  type OrderPaymentStatus,
  type PlaceOrderInput,
} from '../lib/orders';
import { toast } from '../lib/toast';

export const orderKeys = {
  all: ['orders'] as const,
  mine: ['orders', 'mine'] as const,
  business: (filters: BusinessOrderFilters) =>
    ['orders', 'business', filters] as const,
  recent: (since: string) => ['orders', 'recent', since] as const,
};

/**
 * The orders of the signed-in buyer.
 *
 * The list refreshes on its own: the status of an order changes on the side
 * of the business, without the buyer doing anything.
 */
export function useMyOrders() {
  return useQuery({
    queryKey: orderKeys.mine,
    queryFn: listMyOrdersRequest,
    staleTime: 15_000,
    refetchInterval: 30_000,
  });
}

/**
 * The board of the business: every order of the business, newest first.
 *
 * The board does not hang from a product: the staff of the business see all
 * the orders, and the filters narrow it (state, payment, channel and dates).
 */
export function useBusinessOrders(filters: BusinessOrderFilters) {
  return useQuery({
    queryKey: orderKeys.business(filters),
    queryFn: () => listBusinessOrdersRequest(filters),
    staleTime: 10_000,
    // The board refreshes on its own: the payment is confirmed by the staff
    // and the buyer watches the state of the order.
    refetchInterval: 30_000,
  });
}

/**
 * The orders of the business that appeared after a moment.
 *
 * It is the read the alert of a new order uses: it has no filters, so a new
 * order is found even when the board is narrowed by state, payment,
 * channel or dates.
 *
 * It polls on its own, faster than the board: the board shows the orders,
 * the alert tells about the ones that just arrived.
 */
export function useRecentBusinessOrders(since: string | null) {
  return useQuery({
    queryKey: orderKeys.recent(since ?? ''),
    queryFn: () => listRecentBusinessOrdersRequest(since as string),
    // Without a moment there is nothing to ask for: the caller decides
    // when the panel starts listening.
    enabled: Boolean(since),
    staleTime: 0,
    refetchInterval: 15_000,
  });
}

export function usePlaceOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: PlaceOrderInput) => placeOrder(input),
    onSuccess: () => {
      // The list of "Mis pedidos" is the one that changes with a new order.
      void qc.invalidateQueries({ queryKey: orderKeys.mine });
      toast.success('Pedido enviado');
    },
    onError: (err) => {
      // The message of the server is the one that matters (the cart is
      // empty, the product is sold out, the email is not confirmed…): it is
      // normalized into one line before it is shown.
      const message = orderErrorMessage(err, 'No pudimos enviar el pedido');
      toast.error(message, { fallback: 'No pudimos enviar el pedido' });
    },
  });
}

/**
 * Moves an order along its states: `PENDIENTE` → `LISTO` → `ENTREGADO`.
 *
 * The mutation invalidates every list of orders, because the state is shown
 * in the board of the business and in "Mis pedidos" of the buyer.
 */
export function useUpdateOrderStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, status }: { orderId: string; status: 'LISTO' | 'ENTREGADO' }) =>
      updateOrderStatus(orderId, status),
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({ queryKey: orderKeys.all });
      toast.success(
        variables.status === 'LISTO' ? 'Marcado como listo' : 'Marcado como entregado',
      );
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos actualizar el estado' });
    },
  });
}

/**
 * Confirms (or unconfirms) the payment of an order.
 *
 * There is no integration with a payment provider: the person who saw the
 * money arrive is the one who marks the order as paid.
 */
export function useUpdateOrderPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      paymentStatus,
    }: {
      orderId: string;
      paymentStatus: OrderPaymentStatus;
    }) => updateOrderPayment(orderId, paymentStatus),
    onSuccess: (_data, variables) => {
      // Every list of orders shows the payment: the board and "Mis pedidos".
      void qc.invalidateQueries({ queryKey: orderKeys.all });
      toast.success(
        variables.paymentStatus === 'PAID'
          ? 'Marcado como pagado'
          : 'Marcado como pendiente de pago',
      );
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos actualizar el pago' });
    },
  });
}
