import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createProduct } from '../lib/products';
import { toast } from '../lib/toast';

/**
 * What adding a product to the catalog needs.
 *
 * The price is not part of it: it comes from the recipe, which already knows
 * the cost of the ingredients, the labour and the utility. The photograph
 * and the description are the listing of the product: both are optional.
 */
export interface PublishProductInput {
  recipeId: string;
  name: string;
  /** The photograph of the product, when it is added with one. */
  imageUrl?: string;
  /** What the product is, in words. */
  description?: string;
}

export function usePublishProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: PublishProductInput) => createProduct(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['products'] });
      toast.success('Producto agregado al catálogo');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos agregar el producto al catálogo' });
    },
  });
}
