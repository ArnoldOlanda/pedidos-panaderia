import { useMutation, useQueryClient } from '@tanstack/react-query';
import { orderErrorMessage, placeOrder, type PlaceOrderInput } from '../lib/orders';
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
      // The message of the server is the one that matters (the cart is
      // empty, the product is sold out, the email is not confirmed…): it is
      // normalized into one line before it is shown.
      const message = orderErrorMessage(err, 'No pudimos enviar el pedido');
      toast.error(message, { fallback: 'No pudimos enviar el pedido' });
    },
  });
}
