import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createProduct } from '../lib/products';
import { toast } from '../lib/toast';

/**
 * What the publication of a product needs.
 *
 * The price is not part of it: it comes from the recipe, which already knows
 * the cost of the ingredients, the labour and the utility.
 */
export interface PublishProductInput {
  recipeId: string;
  name: string;
}

export function usePublishProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: PublishProductInput) => createProduct(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['products'] });
      toast.success('Producto publicado');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos publicar el producto' });
    },
  });
}
