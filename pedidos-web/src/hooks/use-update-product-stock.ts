import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateProductStock } from '../lib/products';
import { toast } from '../lib/toast';

export interface UpdateProductStockInput {
  id: string;
  /** Whether the product is sold from its production batches. */
  stockTracked: boolean;
}

/**
 * Turns the stock control of a product on or off.
 *
 * With the control on, the product is sold from its production batches and
 * the catalog says what is available; with it off, it keeps being sold as
 * before, without stock.
 */
export function useUpdateProductStock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateProductStockInput) =>
      updateProductStock(input.id, input.stockTracked),
    onSuccess: (_data, variables) => {
      // The product is in the panel and in the public catalog.
      void qc.invalidateQueries({ queryKey: ['products'] });
      toast.success(
        variables.stockTracked
          ? 'Control de stock activado'
          : 'Control de stock desactivado',
      );
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos cambiar el control de stock' });
    },
  });
}
