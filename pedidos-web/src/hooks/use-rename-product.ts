import { useMutation, useQueryClient } from '@tanstack/react-query';
import { renameProduct } from '../lib/products';
import { toast } from '../lib/toast';

export interface RenameProductInput {
  id: string;
  name: string;
}

/**
 * Renames a product.
 *
 * Only the name moves: the price comes from the recipe and the visibility
 * has its own route.
 */
export function useRenameProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RenameProductInput) => renameProduct(input.id, input.name),
    onSuccess: () => {
      // The product appears in the panel and in the public catalog.
      void qc.invalidateQueries({ queryKey: ['products'] });
      toast.success('Producto renombrado');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos renombrar el producto' });
    },
  });
}
