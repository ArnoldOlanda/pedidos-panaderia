import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateOrderStatus } from '../lib/orders';
import { toast } from '../lib/toast';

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
      void qc.invalidateQueries({ queryKey: ['orders'] });
      toast.success(
        variables.status === 'LISTO' ? 'Marcado como listo' : 'Marcado como entregado',
      );
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos actualizar el estado' });
    },
  });
}
