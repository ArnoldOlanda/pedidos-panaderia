import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateOrderPayment, type OrderPaymentStatus } from '../lib/orders';
import { toast } from '../lib/toast';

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
      void qc.invalidateQueries({ queryKey: ['orders'] });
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
