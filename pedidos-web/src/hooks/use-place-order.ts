import { useMutation, useQueryClient } from '@tanstack/react-query';
import { placeOrder, type PlaceOrderInput } from '../lib/orders';
import { toast } from '../lib/toast';

export function usePlaceOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: PlaceOrderInput) => placeOrder(input),
    onSuccess: () => {
      // The list of "Mis pedidos" is the one that changes with a new order.
      void qc.invalidateQueries({ queryKey: ['orders', 'mine'] });
      toast.success('Pedido enviado');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos enviar el pedido' });
    },
  });
}